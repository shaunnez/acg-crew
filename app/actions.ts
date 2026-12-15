"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deviceLabel, officeStore, officeToken, origin, signInDevice } from "@/lib/auth";
import { isIsoDate, longLabel, mondayOf, OTHER_WORK, todayIso, weekMessage, workDays } from "@/lib/roster";
import { PersonError, type SiteInput, type Store } from "@/lib/store";
import { weekPicture } from "./week-picture";

// Server actions are public endpoints. Each one gets the data from `officeStore`, which checks the office cookie. Each one checks its inputs.

function id(value: unknown): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error("That item does not exist. Reload the page.");
  return n;
}
function day(value: unknown): string {
  if (!isIsoDate(value)) throw new Error("That date is not valid. Reload the page.");
  return value;
}
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
/** A date field of a form. It gives "" for an empty field and for text that is not a date. */
const dateOf = (form: FormData, key: string) => (isIsoDate(text(form, key)) ? text(form, key) : "");
const refresh = () => revalidatePath("/", "layout");
/** Call this after a change to who is on which site. People who already have a job message for that day get a change message. */
function rosterChanged(s: Store) {
  s.syncNotices(todayIso());
  refresh();
}
/** A list of dates from the browser. One planner bar has 7 days or fewer. */
function days(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 14) throw new Error("Those days are not valid. Reload the page.");
  return value.map(day);
}

// ----- the week -----
/** The desktop board: takes one person off one site on one day. */
export async function takeOff(siteId: number, personId: number, date: string) {
  const s = await officeStore();
  s.unassign(id(siteId), id(personId), day(date));
  rosterChanged(s);
}
/** The desktop board: moves one person from one site and day to a different site and day. */
export async function movePerson(personId: number, fromSiteId: number, fromDate: string, toSiteId: number, toDate: string) {
  const s = await officeStore();
  s.movePerson(id(personId), { siteId: id(fromSiteId), date: day(fromDate) }, { siteId: id(toSiteId), date: day(toDate) });
  rosterChanged(s);
}
/** The desktop board: puts one person on one site for one day or more. The other sites of the person on those days stay. */
export async function addPersonDays(personId: number, siteId: number, dates: string[]) {
  const s = await officeStore();
  s.addPersonDays(id(personId), id(siteId), days(dates));
  rosterChanged(s);
}
/** The planner: puts one person on a site for these days. Site 0 takes the person off all sites on these days. */
export async function setPersonDays(personId: number, siteId: number, dates: string[]) {
  const s = await officeStore();
  s.setPersonDays(id(personId), siteId === 0 ? 0 : id(siteId), days(dates));
  rosterChanged(s);
}
/** The planner: 2 people swap their jobs on these days. */
export async function swapDays(personA: number, personB: number, dates: string[]) {
  const s = await officeStore();
  s.swapDays(id(personA), id(personB), days(dates));
  rosterChanged(s);
}
/** The planner form "Add job". */
export async function addJob(form: FormData) {
  const s = await officeStore();
  const first = day(form.get("firstDay"));
  const count = Number(form.get("days"));
  if (!Number.isInteger(count) || count < 1 || count > 14) throw new Error("Type a number of days from 1 to 14.");
  s.setPersonDays(id(form.get("person")), id(form.get("site")), workDays(first, count, s.workDays()));
  rosterChanged(s);
  // "replace": the Back button of the browser does not open the form again.
  redirect(`/planner?week=${day(form.get("week"))}`, "replace");
}
/** The planner form "Add leave". An empty date ends the leave. */
export async function setLeave(form: FormData) {
  const s = await officeStore();
  const from = dateOf(form, "leaveFrom");
  const until = dateOf(form, "leaveUntil");
  // The planner shows this error in the form, with the values that the user chose.
  if (from && until && until < from) {
    redirect(`/planner?week=${day(form.get("week"))}&add=leave&error=dates&person=${id(form.get("person"))}&from=${from}&until=${until}`, "replace");
  }
  s.setLeave(id(form.get("person")), from, until);
  refresh();
  redirect(`/planner?week=${day(form.get("week"))}`, "replace");
}
/** The board shows the number of new places one time: `copied` in the address. */
export async function copyLastWeek(form: FormData) {
  const s = await officeStore();
  const week = day(form.get("week"));
  const copied = s.copyLastWeek(week);
  rosterChanged(s);
  redirect(`/?week=${week}&copied=${copied}`, "replace");
}
/**
 * The phone screen: changes the crew for one site and day. It gives the message for the group, which the phone opens in WhatsApp.
 * `before` is the crew that the phone showed. `after` is the crew with the ticks of the user. Only the difference is applied,
 * because the office can change the same site and day on a computer. `note` is null if the user did not change the note.
 */
export async function saveSiteDay(siteId: number, date: string, before: number[], after: number[], note: string | null) {
  const s = await officeStore();
  const site = s.sites().find((x) => x.id === id(siteId));
  // A different device can archive the site while the phone shows it.
  if (!site) return { error: "That site does not exist now. Reload the page." };
  s.setSiteDay(site.id, day(date), before.map(id), after.map(id));
  const newNote = note === null ? site.note : String(note).trim();
  if (newNote !== site.note) s.updateSite(site.id, { name: site.name, note: newNote });
  const onSite = s.assignments(mondayOf(date)).filter((a) => a.siteId === site.id && a.date === date).map((a) => a.personId);
  const names = s.people().filter((p) => onSite.includes(p.id)).map((p) => p.name).join(", ") || "nobody";
  rosterChanged(s);
  return { message: `${site.name}, ${longLabel(date)}, ${site.startTime} start: ${names}.${newNote ? ` Note: ${newNote}` : ""}` };
}

// ----- sites -----
/** The week board, on the week that the user came from. */
const boardOf = (form: FormData) => (dateOf(form, "week") ? `/?week=${dateOf(form, "week")}` : "/");
/** An error that the site form shows, with the values that the user typed. */
export type SiteFormState = { error: string; values: SiteInput } | undefined;
export async function saveSite(_before: SiteFormState, form: FormData): Promise<SiteFormState> {
  const s = await officeStore();
  const firstDay = text(form, "firstDay");
  const days = Number(text(form, "days"));
  const work = text(form, "work");
  // "Other": the type of work is the text that the user typed.
  const other = work === OTHER_WORK ? text(form, "otherWork") : "";
  const input: SiteInput = {
    name: text(form, "name"),
    address: text(form, "address"),
    work: (work === OTHER_WORK ? other : work).replace(/\s+/g, " ").slice(0, 40),
    firstDay: dateOf(form, "firstDay"),
    days: Number.isInteger(days) && days > 0 ? days : 1,
    startTime: text(form, "startTime"),
    shift: text(form, "shift") === "night" ? "night" : "day",
    note: text(form, "note"),
  };
  // A form with no such field changes nothing in that field.
  if (form.has("bring")) input.bring = text(form, "bring");
  if (form.has("contact")) input.contact = text(form, "contact");
  if (!input.name) return { error: "Type a site name.", values: input };
  // A date field gives a date or no text. An old browser can give other text.
  if (firstDay && !input.firstDay) return { error: "Choose the first day from the calendar.", values: input };
  // The site form shows a new type as a button from now on.
  if (other) s.setWorkTypes([...s.workTypes(), other]);
  const editId = text(form, "id");
  if (editId) s.updateSite(id(editId), input);
  else s.addSite(input);
  refresh();
  redirect(boardOf(form), "replace");
}
export async function archiveSite(form: FormData) {
  const s = await officeStore();
  s.archiveSite(id(form.get("id")));
  rosterChanged(s);
  redirect(boardOf(form), "replace");
}
/** The desktop board: saves the order of the sites after the user drags a site up or down. */
export async function orderSites(ids: number[]) {
  const s = await officeStore();
  if (!Array.isArray(ids) || ids.length > 500) throw new Error("That order is not valid. Reload the page.");
  s.setSiteOrder(ids.map(id));
  refresh();
}
/** Puts an archived site back on the weeks. The page stays open. */
export async function restoreSite(form: FormData) {
  const s = await officeStore();
  s.restoreSite(id(form.get("id")));
  rosterChanged(s);
}

// ----- people -----
/** What a people form shows after its action: a line that the action did its work, or an error that the user can fix. */
export type PersonResult = { ok?: string; error?: string };
/** Does a change to a person. If the user must change the name or the PIN, it gives the reason as `error`. */
function withName(change: () => void): PersonResult {
  try {
    change();
    return {};
  } catch (error) {
    if (error instanceof PersonError) return { error: error.message };
    throw error;
  }
}
export async function addPerson(form: FormData): Promise<PersonResult> {
  const s = await officeStore();
  const name = text(form, "name");
  const result = withName(() => s.addPerson(name, text(form, "mobile")));
  if (result.error) return result;
  refresh();
  return { ok: `Added ${name}.` };
}
/** One name on each line. It adds the names that are new. It reports the names that the team has already. */
export async function addPeopleList(form: FormData): Promise<PersonResult> {
  const s = await officeStore();
  const added: string[] = [];
  const skipped: string[] = [];
  for (const name of text(form, "names").split("\n").map((n) => n.trim()).filter(Boolean)) {
    (withName(() => s.addPerson(name)).error ? skipped : added).push(name);
  }
  if (added.length + skipped.length === 0) return { error: "Type one name on each line." };
  refresh();
  return {
    ok: added.length === 0 ? undefined : added.length === 1 ? `Added ${added[0]}.` : `Added ${added.length} people.`,
    error: skipped.length === 0 ? undefined : `Not added, because the team has these names already: ${skipped.join(", ")}. Add a letter, for example "${skipped[0]} T".`,
  };
}
export async function savePerson(form: FormData): Promise<PersonResult> {
  const s = await officeStore();
  const result = withName(() => s.updatePerson(id(form.get("id")), { name: text(form, "name"), mobile: text(form, "mobile"), pin: form.has("pin") ? text(form, "pin") : undefined }));
  if (result.error) return result;
  s.setLeave(id(form.get("id")), dateOf(form, "leaveFrom"), dateOf(form, "leaveUntil"));
  refresh();
  return {};
}
export async function archivePerson(form: FormData) {
  const s = await officeStore();
  s.archivePerson(id(form.get("id")));
  rosterChanged(s);
}
/** Puts a removed person back on the team. */
export async function restorePerson(form: FormData): Promise<PersonResult> {
  const s = await officeStore();
  const result = withName(() => s.restorePerson(id(form.get("id"))));
  if (!result.error) rosterChanged(s);
  return result;
}

// ----- settings -----
/** The form "Work days". With no day ticked, the page shows an error. */
export async function saveWorkDays(form: FormData) {
  const s = await officeStore();
  const ticked = form.getAll("day").map(Number);
  if (ticked.length === 0) redirect("/settings?error=days", "replace");
  s.setWorkDays(ticked);
  // A person can have a job message for a day that is not a work day now. That person gets a change message.
  rosterChanged(s);
  redirect("/settings?saved=1", "replace");
}

/** The form "Types of work": one type on each line. */
export async function saveWorkTypes(form: FormData) {
  (await officeStore()).setWorkTypes(String(form.get("types") ?? "").split("\n"));
  refresh();
  redirect("/settings?saved=types", "replace");
}

/**
 * The page "Settings": the public holidays that the office works. `shown` holds the holidays on the form. `work` holds the ticked ones.
 * A holiday that is not on the form keeps its choice.
 */
export async function saveHolidays(form: FormData) {
  const s = await officeStore();
  const shown = form.getAll("shown").map(String);
  const ticked = form.getAll("work").map(String).filter((d) => shown.includes(d));
  s.setHolidaysWorked([...s.holidaysWorked().filter((d) => !shown.includes(d)), ...ticked]);
  rosterChanged(s);
  redirect("/settings?saved=holidays", "replace");
}

// ----- sending (mock) and access -----
/**
 * Records the message that the user sends to the group: the text, the picture, and the week as it is now.
 * The button "Open WhatsApp" calls this and opens WhatsApp. `onlyDay` is set if the group gets only that day.
 */
export async function sendWeek(weekOf: string, onlyDay?: string) {
  const s = await officeStore();
  const week = mondayOf(day(weekOf));
  const oneDay = onlyDay === undefined ? undefined : day(onlyDay);
  // The message keeps the picture as it is now. A later change to the roster does not change a sent picture.
  const picture = new Uint8Array(await weekPicture(s.crewWeek(week), oneDay).arrayBuffer());
  s.send("whatsapp", `${weekMessage(week, oneDay)}${await origin()}/c/${s.tokens().crew}?week=${week}`, { picture, week, day: oneDay });
  refresh();
}
/** Mock: sends the job for one day to each person, or sends it again to the people with no reply. The real app does this at 5:00 pm. */
export async function sendJobs(form: FormData) {
  (await officeStore()).sendJobs(day(form.get("date")));
  refresh();
}
/** Mock: a reply that is typed in the fake chat of one person. The real app gets the reply from WhatsApp. */
export async function replyAs(form: FormData) {
  const s = await officeStore();
  const reply = text(form, "text");
  if (!reply) throw new Error("Type a message.");
  s.reply(id(form.get("person")), reply.slice(0, 500), todayIso());
  refresh();
}
export async function removeDevice(form: FormData) {
  (await officeStore()).removeDevice(id(form.get("id")));
  refresh();
  // This takes "New links are ready" off the page, if it is there.
  redirect("/access");
}
/** Puts the words that the office typed at the end of the crew link. The old crew link stops. The address gives the result to the page. */
export async function saveCrewWords(form: FormData) {
  const ok = (await officeStore()).setCrewWords(text(form, "words"));
  refresh();
  redirect(ok ? "/access?done=words" : "/access?error=words", "replace");
}
/** Stops the old links and signs out every other device. This device stays signed in. */
export async function makeNewLinks() {
  const s = await officeStore();
  // This device keeps its name in the list of devices.
  const token = await officeToken();
  const label = s.devices().find((d) => d.token === token)?.label ?? deviceLabel((await headers()).get("user-agent") ?? "");
  s.rotateTokens();
  await signInDevice(label);
  refresh();
  // The page looks almost the same after this. The address tells the page to say that the links are new.
  redirect("/access?done=links");
}

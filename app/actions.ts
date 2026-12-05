"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { origin, requireOffice, signInDevice } from "@/lib/auth";
import { isIsoDate, longLabel, mondayOf, todayIso, workDays, WORK_TYPES } from "@/lib/roster";
import { NameError, store, type SiteInput } from "@/lib/store";
import { weekPicture } from "./week-picture";

// Server actions are public endpoints. Each one checks the office cookie and its inputs.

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
const refresh = () => revalidatePath("/", "layout");
/** Call this after a change to who is on which site. People who already have a job message for that day get a change message. */
function rosterChanged() {
  store().syncNotices(todayIso());
  refresh();
}
/** A list of dates from the browser. One planner bar has 6 days or fewer. */
function days(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 12) throw new Error("Those days are not valid. Reload the page.");
  return value.map(day);
}

// ----- the week -----
export async function placeCrew(crewId: number, siteId: number, date: string) {
  await requireOffice();
  store().placeCrew(id(crewId), id(siteId), day(date));
  rosterChanged();
}
/** The desktop board: takes one person off one site on one day. */
export async function takeOff(siteId: number, personId: number, date: string) {
  await requireOffice();
  store().unassign(id(siteId), id(personId), day(date));
  rosterChanged();
}
/** The planner: puts one person on a site for these days. Site 0 takes the person off all sites on these days. */
export async function setPersonDays(personId: number, siteId: number, dates: string[]) {
  await requireOffice();
  store().setPersonDays(id(personId), siteId === 0 ? 0 : id(siteId), days(dates));
  rosterChanged();
}
/** The planner: 2 people swap their jobs on these days. */
export async function swapDays(personA: number, personB: number, dates: string[]) {
  await requireOffice();
  store().swapDays(id(personA), id(personB), days(dates));
  rosterChanged();
}
/** The planner form "Add job". */
export async function addJob(form: FormData) {
  await requireOffice();
  const first = day(form.get("firstDay"));
  const count = Number(form.get("days"));
  if (!Number.isInteger(count) || count < 1 || count > 12) throw new Error("Type a number of days from 1 to 12.");
  store().setPersonDays(id(form.get("person")), id(form.get("site")), workDays(first, count));
  rosterChanged();
  // "replace": the Back button of the browser does not open the form again.
  redirect(`/planner?week=${day(form.get("week"))}`, "replace");
}
/** The planner form "Add leave". An empty date ends the leave. */
export async function setLeave(form: FormData) {
  await requireOffice();
  const from = text(form, "leaveFrom");
  const until = text(form, "leaveUntil");
  // The planner shows this error in the form, with the values that the user chose.
  if (isIsoDate(from) && isIsoDate(until) && until < from) {
    redirect(`/planner?week=${day(form.get("week"))}&add=leave&error=dates&person=${id(form.get("person"))}&from=${from}&until=${until}`, "replace");
  }
  store().setLeave(id(form.get("person")), isIsoDate(from) ? from : "", isIsoDate(until) ? until : "");
  refresh();
  redirect(`/planner?week=${day(form.get("week"))}`, "replace");
}
export async function addCrew(memberIds: number[]) {
  await requireOffice();
  store().addCrew(memberIds.map(id));
  refresh();
}
/** The board shows the number of new places one time: `copied` in the address. */
export async function copyLastWeek(form: FormData) {
  await requireOffice();
  const week = day(form.get("week"));
  const copied = store().copyLastWeek(week);
  rosterChanged();
  redirect(`/?week=${week}&copied=${copied}`, "replace");
}
/**
 * The phone screen: changes the crew for one site and day, and posts a mock notice.
 * `before` is the crew that the phone showed. `after` is the crew with the ticks of the user. Only the difference is applied,
 * because the office can change the same site and day on a computer. `note` is null if the user did not change the note.
 */
export async function saveSiteDay(siteId: number, date: string, before: number[], after: number[], note: string | null) {
  await requireOffice();
  const s = store();
  const site = s.sites().find((x) => x.id === id(siteId));
  // A different device can archive the site while the phone shows it.
  if (!site) return { error: "That site does not exist now. Reload the page." };
  s.setSiteDay(site.id, day(date), before.map(id), after.map(id));
  const newNote = note === null ? site.note : String(note).trim();
  if (newNote !== site.note) s.updateSite(site.id, { name: site.name, note: newNote });
  const onSite = s.assignments(mondayOf(date)).filter((a) => a.siteId === site.id && a.date === date).map((a) => a.personId);
  const names = s.people().filter((p) => onSite.includes(p.id)).map((p) => p.name).join(", ") || "nobody";
  s.send("whatsapp", `${site.name}, ${longLabel(date)}, ${site.startTime} start: ${names}.${newNote ? ` Note: ${newNote}` : ""}`);
  rosterChanged();
}

// ----- sites -----
/** The week board, on the week that the user came from. */
const boardOf = (form: FormData) => (isIsoDate(text(form, "week")) ? `/?week=${text(form, "week")}` : "/");
/** An error that the site form shows, with the values that the user typed. */
export type SiteFormState = { error: string; values: SiteInput } | undefined;
export async function saveSite(_before: SiteFormState, form: FormData): Promise<SiteFormState> {
  await requireOffice();
  const firstDay = text(form, "firstDay");
  const days = Number(text(form, "days"));
  const work = text(form, "work");
  const input: SiteInput = {
    name: text(form, "name"),
    address: text(form, "address"),
    work: WORK_TYPES.includes(work) ? work : "",
    firstDay: isIsoDate(firstDay) ? firstDay : "",
    days: Number.isInteger(days) && days > 0 ? days : 1,
    startTime: text(form, "startTime"),
    shift: text(form, "shift") === "night" ? "night" : "day",
    note: text(form, "note"),
  };
  // The form to change a site has these 2 fields. The form to add a site does not.
  if (form.has("bring")) input.bring = text(form, "bring");
  if (form.has("contact")) input.contact = text(form, "contact");
  if (!input.name) return { error: "Type a site name.", values: input };
  // A date field gives a date or no text. An old browser can give other text.
  if (firstDay && !input.firstDay) return { error: "Choose the first day from the calendar.", values: input };
  const editId = text(form, "id");
  if (editId) store().updateSite(id(editId), input);
  else store().addSite(input);
  refresh();
  redirect(boardOf(form), "replace");
}
export async function archiveSite(form: FormData) {
  await requireOffice();
  store().archiveSite(id(form.get("id")));
  rosterChanged();
  redirect(boardOf(form), "replace");
}
/** Puts an archived site back on the weeks. The page stays open. */
export async function restoreSite(form: FormData) {
  await requireOffice();
  store().restoreSite(id(form.get("id")));
  rosterChanged();
}

// ----- people -----
/** What a people form shows after its action: a line that the action did its work, or an error that the user can fix. */
export type PersonResult = { ok?: string; error?: string };
/** Does a change to a person. If the user must change the name, it gives the reason as `error`. */
function withName(change: () => void): PersonResult {
  try {
    change();
    return {};
  } catch (error) {
    if (error instanceof NameError) return { error: error.message };
    throw error;
  }
}
export async function addPerson(form: FormData): Promise<PersonResult> {
  await requireOffice();
  const name = text(form, "name");
  const result = withName(() => store().addPerson(name, text(form, "mobile")));
  if (result.error) return result;
  refresh();
  return { ok: `Added ${name}.` };
}
/** One name on each line. It adds the names that are new. It reports the names that the team has already. */
export async function addPeopleList(form: FormData): Promise<PersonResult> {
  await requireOffice();
  const added: string[] = [];
  const skipped: string[] = [];
  for (const name of text(form, "names").split("\n").map((n) => n.trim()).filter(Boolean)) {
    (withName(() => store().addPerson(name)).error ? skipped : added).push(name);
  }
  if (added.length + skipped.length === 0) return { error: "Type one name on each line." };
  refresh();
  return {
    ok: added.length === 0 ? undefined : added.length === 1 ? `Added ${added[0]}.` : `Added ${added.length} people.`,
    error: skipped.length === 0 ? undefined : `Not added, because the team has these names already: ${skipped.join(", ")}. Add a letter, for example "${skipped[0]} T".`,
  };
}
export async function savePerson(form: FormData): Promise<PersonResult> {
  await requireOffice();
  const from = text(form, "leaveFrom");
  const until = text(form, "leaveUntil");
  const s = store();
  const result = withName(() => s.updatePerson(id(form.get("id")), { name: text(form, "name"), mobile: text(form, "mobile") }));
  if (result.error) return result;
  s.setLeave(id(form.get("id")), isIsoDate(from) ? from : "", isIsoDate(until) ? until : "");
  refresh();
  return {};
}
export async function archivePerson(form: FormData) {
  await requireOffice();
  store().archivePerson(id(form.get("id")));
  rosterChanged();
}
/** Puts a removed person back on the team. */
export async function restorePerson(form: FormData): Promise<PersonResult> {
  await requireOffice();
  const result = withName(() => store().restorePerson(id(form.get("id"))));
  if (!result.error) rosterChanged();
  return result;
}

// ----- sending (mock) and access -----
/** Mock: records the message in the fake group chat. The real app opens WhatsApp here. */
export async function sendWeek(form: FormData) {
  await requireOffice();
  const week = mondayOf(day(form.get("week")));
  const oneDay = text(form, "day");
  const s = store();
  const what = isIsoDate(oneDay) ? longLabel(oneDay) : `the week of ${longLabel(week)}`;
  // The message keeps the picture as it is now. A later change to the roster does not change a sent picture.
  const picture = new Uint8Array(await weekPicture(s.crewWeek(week), oneDay).arrayBuffer());
  s.send("whatsapp", `Roster for ${what}.\nTap for the latest version: ${await origin()}/c/${s.tokens().crew}?week=${week}`, { picture, week, day: isIsoDate(oneDay) ? oneDay : undefined });
  redirect("/mock-whatsapp");
}
/** Mock: records a text message. The real app sends an SMS here. */
export async function textOfficeLink(form: FormData) {
  await requireOffice();
  const mobile = text(form, "mobile");
  if (!mobile) throw new Error("Type a mobile number.");
  store().send("sms", `To ${mobile}: Open this link one time to change the ACG roster: ${await origin()}/o/${store().tokens().office}`);
  redirect("/mock-whatsapp");
}
/** Mock: sends the job for one day to each person, or sends it again to the people with no reply. The real app does this at 5:00 pm. */
export async function sendJobs(form: FormData) {
  await requireOffice();
  store().sendJobs(day(form.get("date")));
  refresh();
}
/** Mock: a reply that is typed in the fake chat of one person. The real app gets the reply from WhatsApp. */
export async function replyAs(form: FormData) {
  await requireOffice();
  const reply = text(form, "text");
  if (!reply) throw new Error("Type a message.");
  store().reply(id(form.get("person")), reply.slice(0, 500), todayIso());
  refresh();
}
export async function removeDevice(form: FormData) {
  await requireOffice();
  store().removeDevice(id(form.get("id")));
  refresh();
  // This takes "New links are ready" off the page, if it is there.
  redirect("/access");
}
/** Stops the old links and signs out every other device. This device stays signed in. */
export async function makeNewLinks() {
  await requireOffice();
  store().rotateTokens();
  await signInDevice((await headers()).get("user-agent") ?? "");
  refresh();
  // The page looks almost the same after this. The address tells the page to say that the links are new.
  redirect("/access?done=links");
}

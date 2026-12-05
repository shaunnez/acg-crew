"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { origin, requireOffice, signInDevice } from "@/lib/auth";
import { isIsoDate, longLabel, mondayOf, parseDay, todayIso, workDays, WORK_TYPES } from "@/lib/roster";
import { store, type SiteInput } from "@/lib/store";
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
  redirect(`/planner?week=${day(form.get("week"))}`);
}
/** The planner form "Add leave". An empty date ends the leave. */
export async function setLeave(form: FormData) {
  await requireOffice();
  const from = text(form, "leaveFrom");
  const until = text(form, "leaveUntil");
  if (isIsoDate(from) && isIsoDate(until) && until < from) throw new Error("The last day of the leave is before the first day. Change one of the dates.");
  store().setLeave(id(form.get("person")), isIsoDate(from) ? from : "", isIsoDate(until) ? until : "");
  refresh();
  redirect(`/planner?week=${day(form.get("week"))}`);
}
export async function addCrew(memberIds: number[]) {
  await requireOffice();
  store().addCrew(memberIds.map(id));
  refresh();
}
export async function copyLastWeek(form: FormData) {
  await requireOffice();
  store().copyLastWeek(day(form.get("week")));
  rosterChanged();
}
/** The phone screen: sets the crew for one site and day, saves the note, and posts a mock notice. */
export async function saveSiteDay(siteId: number, date: string, personIds: number[], note: string) {
  await requireOffice();
  const s = store();
  const site = s.sites().find((x) => x.id === id(siteId));
  if (!site) throw new Error("That site does not exist. Reload the page.");
  const ids = personIds.map(id);
  s.setSiteDay(site.id, day(date), ids);
  s.updateSite(site.id, { name: site.name, note: note.trim() });
  const names = s.people().filter((p) => ids.includes(p.id)).map((p) => p.name).join(", ") || "nobody";
  s.send("whatsapp", `${site.name}, ${longLabel(date)}, ${site.startTime} start: ${names}.${note.trim() ? ` Note: ${note.trim()}` : ""}`);
  rosterChanged();
}

// ----- sites -----
export async function saveSite(form: FormData) {
  await requireOffice();
  const firstDay = parseDay(text(form, "firstDay"));
  if (text(form, "firstDay") && !firstDay) throw new Error("Type the first day like this: Mon 7 Dec.");
  const days = Number(text(form, "days"));
  const work = text(form, "work");
  const input: SiteInput = {
    name: text(form, "name"),
    address: text(form, "address"),
    work: WORK_TYPES.includes(work) ? work : "",
    firstDay,
    days: Number.isInteger(days) && days > 0 ? days : 1,
    startTime: text(form, "startTime"),
    shift: text(form, "shift") === "night" ? "night" : "day",
    note: text(form, "note"),
  };
  // The form to change a site has these 2 fields. The form to add a site does not.
  if (form.has("bring")) input.bring = text(form, "bring");
  if (form.has("contact")) input.contact = text(form, "contact");
  const editId = text(form, "id");
  if (editId) store().updateSite(id(editId), input);
  else store().addSite(input);
  refresh();
  redirect("/");
}
export async function archiveSite(form: FormData) {
  await requireOffice();
  store().archiveSite(id(form.get("id")));
  rosterChanged();
  redirect("/");
}

// ----- people -----
export async function addPerson(form: FormData) {
  await requireOffice();
  store().addPerson(text(form, "name"), text(form, "mobile"));
  refresh();
}
/** One name on each line. */
export async function addPeopleList(form: FormData) {
  await requireOffice();
  for (const name of text(form, "names").split("\n").map((n) => n.trim()).filter(Boolean)) store().addPerson(name);
  refresh();
}
export async function savePerson(form: FormData) {
  await requireOffice();
  const from = text(form, "leaveFrom");
  const until = text(form, "leaveUntil");
  const s = store();
  s.updatePerson(id(form.get("id")), { name: text(form, "name"), mobile: text(form, "mobile") });
  s.setLeave(id(form.get("id")), isIsoDate(from) ? from : "", isIsoDate(until) ? until : "");
  refresh();
}
export async function archivePerson(form: FormData) {
  await requireOffice();
  store().archivePerson(id(form.get("id")));
  rosterChanged();
}

// ----- sending (mock) and access -----
/** Mock: records the message in the fake group chat. The real app opens WhatsApp here. */
export async function sendWeek(form: FormData) {
  await requireOffice();
  const week = day(form.get("week"));
  const oneDay = text(form, "day");
  const s = store();
  const what = isIsoDate(oneDay) ? longLabel(oneDay) : `the week of ${longLabel(week)}`;
  // The message keeps the picture as it is now. A later change to the roster does not change a sent picture.
  const picture = new Uint8Array(await weekPicture(s.crewWeek(mondayOf(week)), oneDay).arrayBuffer());
  s.send("whatsapp", `Roster for ${what}.\nTap for the latest version: ${await origin()}/c/${s.tokens().crew}?week=${week}`, { picture, week });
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
}
/** Stops the old links and signs out every other device. This device stays signed in. */
export async function makeNewLinks() {
  await requireOffice();
  store().rotateTokens();
  await signInDevice((await headers()).get("user-agent") ?? "");
  refresh();
}

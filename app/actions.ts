"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { origin, requireOffice, signInDevice } from "@/lib/auth";
import { isIsoDate, longLabel, parseDay, WORK_TYPES } from "@/lib/roster";
import { store, type SiteInput } from "@/lib/store";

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

// ----- the week -----
export async function placeCrew(crewId: number, siteId: number, date: string) {
  await requireOffice();
  store().placeCrew(id(crewId), id(siteId), day(date));
  refresh();
}
export async function addCrew(memberIds: number[]) {
  await requireOffice();
  store().addCrew(memberIds.map(id));
  refresh();
}
export async function copyLastWeek(form: FormData) {
  await requireOffice();
  store().copyLastWeek(day(form.get("week")));
  refresh();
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
  refresh();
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
  refresh();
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
  const leaveUntil = text(form, "leaveUntil");
  store().updatePerson(id(form.get("id")), { name: text(form, "name"), mobile: text(form, "mobile"), leaveUntil: isIsoDate(leaveUntil) ? leaveUntil : "" });
  refresh();
}
export async function archivePerson(form: FormData) {
  await requireOffice();
  store().archivePerson(id(form.get("id")));
  refresh();
}

// ----- sending (mock) and access -----
/** Mock: records the message in the fake group chat. The real app opens WhatsApp here. */
export async function sendWeek(form: FormData) {
  await requireOffice();
  const week = day(form.get("week"));
  const oneDay = text(form, "day");
  const crew = store().tokens().crew;
  const what = isIsoDate(oneDay) ? longLabel(oneDay) : `the week of ${longLabel(week)}`;
  // Only the query of the picture address. The chat page adds the crew link that works at that time.
  const image = `?week=${week}${isIsoDate(oneDay) ? `&day=${oneDay}` : ""}`;
  store().send("whatsapp", `Roster for ${what}.\nTap for the latest version: ${await origin()}/c/${crew}?week=${week}`, image, week);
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

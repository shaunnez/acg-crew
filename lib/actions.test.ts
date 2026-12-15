import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The actions read the office cookie from Next.js. The test gives them a cookie jar that it controls.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined), set: (name: string, value: string) => jar.set(name, value) }),
  headers: async () => new Headers({ host: "localhost:3000" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
// The real picture code needs the Next.js server.
vi.mock("@/app/week-picture", () => ({ weekPicture: () => new Response(new Uint8Array([1])) }));

process.env.ROSTER_DB = ":memory:";
const actions = await import("@/app/actions");
const { personOfPin } = await import("@/app/c/[token]/pin");
const { getDb } = await import("./db");
const { store } = await import("./store");

const MON = "2026-12-07";
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
/** One call for each action, with inputs that are valid for the seed data. */
const CALLS: Record<keyof typeof actions, () => Promise<unknown>> = {
  takeOff: () => actions.takeOff(1, 1, MON),
  movePerson: () => actions.movePerson(1, 1, MON, 2, MON),
  setPersonDays: () => actions.setPersonDays(1, 2, [MON]),
  addPersonDays: () => actions.addPersonDays(1, 2, [MON]),
  swapDays: () => actions.swapDays(1, 4, [MON]),
  addJob: () => actions.addJob(form({ person: "1", site: "2", firstDay: MON, days: "2", week: MON })),
  setLeave: () => actions.setLeave(form({ person: "1", leaveUntil: "2026-12-20", week: MON })),
  copyLastWeek: () => actions.copyLastWeek(form({ week: "2026-12-21" })),
  saveSiteDay: () => actions.saveSiteDay(1, MON, [1], [9], "New note"),
  saveSite: () => actions.saveSite(undefined, form({ name: "New site" })),
  archiveSite: () => actions.archiveSite(form({ id: "1" })),
  restoreSite: () => actions.restoreSite(form({ id: "1" })),
  orderSites: () => actions.orderSites([2, 1]),
  addPerson: () => actions.addPerson(form({ name: "New person" })),
  addPeopleList: () => actions.addPeopleList(form({ names: "A\nB" })),
  savePerson: () => actions.savePerson(form({ id: "1", name: "Changed", mobile: "", leaveUntil: "" })),
  archivePerson: () => actions.archivePerson(form({ id: "1" })),
  restorePerson: () => actions.restorePerson(form({ id: "1" })),
  sendWeek: () => actions.sendWeek(MON),
  sendJobs: () => actions.sendJobs(form({ date: MON })),
  replyAs: () => actions.replyAs(form({ person: "1", text: "1" })),
  removeDevice: () => actions.removeDevice(form({ id: "1" })),
  makeNewLinks: () => actions.makeNewLinks(),
  saveCrewWords: () => actions.saveCrewWords(form({ words: "acg-crew" })),
  saveWorkDays: () => actions.saveWorkDays(form({ day: "0" })),
  saveWorkTypes: () => actions.saveWorkTypes(form({ types: "Coating" })),
  saveHolidays: () => actions.saveHolidays(form({ shown: "2026-12-25", work: "2026-12-25" })),
};
/** All data that an action can change, as one text. */
const dump = () =>
  JSON.stringify(["sites", "people", "assignments", "settings", "devices", "messages", "notices"].map((table) => getDb().prepare(`SELECT * FROM ${table}`).all()));

beforeEach(() => jar.clear());

describe("actions with no office cookie", () => {
  it("gets the data only from officeStore, which checks the office cookie", () => {
    expect(readFileSync("app/actions.ts", "utf8")).not.toMatch(/\bstore\(|getDb|node:sqlite/);
  });
  it("has a call in this test for each action", () => {
    expect(Object.keys(CALLS).sort()).toEqual(Object.keys(actions).sort());
  });
  it.each(Object.keys(CALLS) as (keyof typeof actions)[])("%s refuses and changes no data", async (name) => {
    const before = dump();
    await expect(CALLS[name]()).rejects.toThrow("Open the office link on this device");
    jar.set("acg_office", store().tokens().crew);
    await expect(CALLS[name]()).rejects.toThrow("Open the office link on this device");
    expect(dump()).toBe(before);
  });
});

describe("the PIN on the crew link", () => {
  it("gives the person of a PIN only with the crew link", async () => {
    const { id, pin } = store().people()[0];
    const { crew } = store().tokens();
    expect(await personOfPin(crew, pin)).toBe(id);
    expect(await personOfPin("wrong-link", pin)).toBe(0);
    expect(await personOfPin(crew, "12")).toBe(0);
    expect(await personOfPin(crew, undefined)).toBe(0);
    expect(await personOfPin(crew, store().people().some((p) => p.pin === "0000") ? "x" : "0000")).toBe(0);
  });
});

describe("actions with the office cookie", () => {
  it("keeps the name of this device when it makes new links", async () => {
    jar.set("acg_office", store().addDevice("Sam · Mac · Chrome"));
    store().addDevice("Other phone");
    await expect(actions.makeNewLinks()).rejects.toThrow("REDIRECT /access?done=links");
    expect(store().devices().map((d) => d.label)).toEqual(["Sam · Mac · Chrome"]);
    expect(store().canWrite(jar.get("acg_office"))).toBe(true);
  });
  it("changes the crew link to the words of the office, and refuses words that are not valid", async () => {
    jar.set("acg_office", store().tokens().office);
    const old = store().tokens().crew;
    await expect(actions.saveCrewWords(form({ words: "a b" }))).rejects.toThrow("REDIRECT /access?error=words");
    expect(store().tokens().crew).toBe(old);
    await expect(actions.saveCrewWords(form({ words: " ACG-Crew " }))).rejects.toThrow("REDIRECT /access?done=words");
    expect(store().tokens().crew).toBe("acg-crew");
  });
  it("saves the types of work, and adds the type that a site form has as \"Other\"", async () => {
    jar.set("acg_office", store().tokens().office);
    await expect(actions.saveWorkTypes(form({ types: " Grinding \n\ngrinding\nSealing" }))).rejects.toThrow("REDIRECT /settings?saved=types");
    expect(store().workTypes()).toEqual(["Grinding", "Sealing"]);
    await expect(actions.saveSite(undefined, form({ name: "Other work site", work: "__other", otherWork: " Epoxy  coating " }))).rejects.toThrow("REDIRECT /");
    expect(store().workTypes()).toEqual(["Grinding", "Sealing", "Epoxy coating"]);
    expect(store().sites().find((s) => s.name === "Other work site")).toMatchObject({ work: "Epoxy coating" });
    // "Other" with no text gives a site with no type.
    await expect(actions.saveSite(undefined, form({ name: "No type site", work: "__other", bring: "Knee pads", contact: "Ask for Pat" }))).rejects.toThrow("REDIRECT /");
    expect(store().sites().find((s) => s.name === "No type site")).toMatchObject({ work: "", bring: "Knee pads", contact: "Ask for Pat" });
    expect(store().workTypes()).toHaveLength(3);
  });
  it("saves the public holidays that the office works, and keeps the choice of a holiday that is not on the form", async () => {
    jar.set("acg_office", store().tokens().office);
    store().setHolidaysWorked(["2025-12-25"]);
    const holidays = new FormData();
    for (const d of ["2026-12-25", "2026-12-26"]) holidays.append("shown", d);
    holidays.append("work", "2026-12-26");
    await expect(actions.saveHolidays(holidays)).rejects.toThrow("REDIRECT /settings?saved=holidays");
    expect(store().holidaysWorked()).toEqual(["2025-12-25", "2026-12-26"]);
    store().setHolidaysWorked([]);
  });
  it("saves the work days, and refuses a form with no day", async () => {
    jar.set("acg_office", store().tokens().office);
    const days = new FormData();
    for (const day of ["1", "2", "0"]) days.append("day", day);
    await expect(actions.saveWorkDays(days)).rejects.toThrow("REDIRECT /settings?saved=1");
    expect(store().workDays()).toEqual([0, 1, 2]);
    await expect(actions.saveWorkDays(new FormData())).rejects.toThrow("REDIRECT /settings?error=days");
    expect(store().workDays()).toEqual([0, 1, 2]);
    store().setWorkDays([1, 2, 3, 4, 5, 6]);
  });
  it("copies last week one time, and gives the number of new places to the board", async () => {
    jar.set("acg_office", store().tokens().office);
    // A Tuesday. The Monday after it is a public holiday, which the copy skips.
    store().assign(1, 1, "2027-06-01");
    await expect(actions.copyLastWeek(form({ week: "2027-06-07" }))).rejects.toThrow("REDIRECT /?week=2027-06-07&copied=1");
    await expect(actions.copyLastWeek(form({ week: "2027-06-07" }))).rejects.toThrow("REDIRECT /?week=2027-06-07&copied=0");
  });
  it("gives the people forms an error for a name that the team has, and adds only the new names of a list", async () => {
    jar.set("acg_office", store().tokens().office);
    const before = dump();
    expect(await actions.addPerson(form({ name: "sam" }))).toEqual({ error: 'There is a "Sam" already. Add a letter, for example "Sam T".' });
    expect(await actions.addPerson(form({ name: " " }))).toEqual({ error: "Type a name for the person." });
    expect(await actions.savePerson(form({ id: "1", name: "Sam", mobile: "", leaveUntil: "2026-12-20" }))).toEqual({ error: 'There is a "Sam" already. Add a letter, for example "Sam T".' });
    expect(await actions.addPeopleList(form({ names: " \n " }))).toEqual({ error: "Type one name on each line." });
    expect(dump()).toBe(before);
    expect(await actions.addPeopleList(form({ names: "Zed\nSam\nzed\nYan" }))).toEqual({
      ok: "Added 2 people.",
      error: 'Not added, because the team has these names already: Sam, zed. Add a letter, for example "Sam T".',
    });
    expect(await actions.addPerson(form({ name: "Xan" }))).toEqual({ ok: "Added Xan." });
    expect(store().people().slice(-3).map((p) => p.name)).toEqual(["Zed", "Yan", "Xan"]);
  });
  it("puts a removed person back, and refuses while a different person has the name", async () => {
    jar.set("acg_office", store().tokens().office);
    const ben = store().people().find((p) => p.name === "Ben")!;
    await actions.archivePerson(form({ id: String(ben.id) }));
    await actions.addPerson(form({ name: "Ben" }));
    expect(await actions.restorePerson(form({ id: String(ben.id) }))).toEqual({ error: 'There is a "Ben" on the team now. Change that name first, for example to "Ben T".' });
    expect(await actions.savePerson(form({ id: String(store().people().at(-1)!.id), name: "Ben T", mobile: "" }))).toEqual({});
    expect(await actions.restorePerson(form({ id: String(ben.id) }))).toEqual({});
    expect(store().archivedPeople()).toEqual([]);
  });
  it("makes new links, keeps this device signed in, and tells the page to say that the links are new", async () => {
    const old = store().tokens();
    jar.set("acg_office", old.office);
    await expect(actions.makeNewLinks()).rejects.toThrow("REDIRECT /access?done=links");
    expect(store().canRead(old.crew)).toBe(false);
    expect(store().devices().map((d) => d.token)).toEqual([jar.get("acg_office")]);
  });
  it("changes the roster", async () => {
    jar.set("acg_office", store().tokens().office);
    await actions.setPersonDays(1, 2, [MON]);
    expect(store().assignments(MON).filter((a) => a.personId === 1 && a.date === MON).map((a) => a.siteId)).toEqual([2]);
  });
  it("gives the site form an error and the typed values, and saves no site", async () => {
    jar.set("acg_office", store().tokens().office);
    const before = dump();
    expect(await actions.saveSite(undefined, form({ name: "  ", address: "1 Test Road" }))).toMatchObject({ error: "Type a site name.", values: { address: "1 Test Road" } });
    expect(await actions.saveSite(undefined, form({ name: "Test site", firstDay: "Monday" }))).toMatchObject({ error: "Choose the first day from the calendar.", values: { name: "Test site" } });
    expect(dump()).toBe(before);
  });
  it("saves a site with its first day as typed, and goes back to the same week", async () => {
    jar.set("acg_office", store().tokens().office);
    await expect(actions.saveSite(undefined, form({ name: "Test site", firstDay: "2025-03-03", week: MON }))).rejects.toThrow(`REDIRECT /?week=${MON}`);
    const site = store().sites().at(-1)!;
    expect(site).toMatchObject({ name: "Test site", firstDay: "2025-03-03" });
    // A second save does not move an old first day to a different year.
    await expect(actions.saveSite(undefined, form({ id: String(site.id), name: "Test site", firstDay: "2025-03-03", week: "soon" }))).rejects.toThrow(/REDIRECT \/$/);
    expect(store().sites().at(-1)).toMatchObject({ firstDay: "2025-03-03" });
    await expect(actions.archiveSite(form({ id: String(site.id), week: MON }))).rejects.toThrow(`REDIRECT /?week=${MON}`);
    await actions.restoreSite(form({ id: String(site.id) }));
    expect(store().sites().at(-1)).toMatchObject({ id: site.id });
  });
  it("saves the crew from the phone as a difference, and changes the note only if the phone changed it", async () => {
    jar.set("acg_office", store().tokens().office);
    const DAY = "2027-03-01";
    const crew = () => store().assignments(DAY).filter((a) => a.siteId === 2 && a.date === DAY).map((a) => a.personId);
    const note = () => store().sites().find((x) => x.id === 2)!.note;
    const before = note();
    // The phone showed nobody on the site. Then the office put person 3 on the site.
    store().assign(2, 3, DAY);
    const saved = await actions.saveSiteDay(2, DAY, [], [1, 2], null);
    expect(crew()).toEqual([1, 2, 3]);
    expect(note()).toBe(before);
    // The message for the group has the crew as the server has it now.
    expect(saved).toEqual({ message: expect.stringContaining(`${store().people().filter((p) => p.id <= 3).map((p) => p.name).join(", ")}.`) });
    const second = await actions.saveSiteDay(2, DAY, [1, 2, 3], [1, 3], " Wet floor ");
    expect(crew()).toEqual([1, 3]);
    expect(note()).toBe("Wet floor");
    expect(second).toEqual({ message: expect.stringContaining("Note: Wet floor") });
    expect(await actions.saveSiteDay(999, DAY, [], [1], null)).toEqual({ error: "That site does not exist now. Reload the page." });
  });
});

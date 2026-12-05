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
  placeCrew: () => actions.placeCrew(1, 3, MON),
  takeOff: () => actions.takeOff(1, 1, MON),
  setPersonDays: () => actions.setPersonDays(1, 2, [MON]),
  swapDays: () => actions.swapDays(1, 4, [MON]),
  addJob: () => actions.addJob(form({ person: "1", site: "2", firstDay: MON, days: "2", week: MON })),
  setLeave: () => actions.setLeave(form({ person: "1", leaveUntil: "2026-12-20", week: MON })),
  addCrew: () => actions.addCrew([1, 2]),
  copyLastWeek: () => actions.copyLastWeek(form({ week: "2026-12-21" })),
  saveSiteDay: () => actions.saveSiteDay(1, MON, [9], "New note"),
  saveSite: () => actions.saveSite(form({ name: "New site" })),
  archiveSite: () => actions.archiveSite(form({ id: "1" })),
  addPerson: () => actions.addPerson(form({ name: "New person" })),
  addPeopleList: () => actions.addPeopleList(form({ names: "A\nB" })),
  savePerson: () => actions.savePerson(form({ id: "1", name: "Changed", mobile: "", leaveUntil: "" })),
  archivePerson: () => actions.archivePerson(form({ id: "1" })),
  sendWeek: () => actions.sendWeek(form({ week: MON })),
  textOfficeLink: () => actions.textOfficeLink(form({ mobile: "021 555 0199" })),
  sendJobs: () => actions.sendJobs(form({ date: MON })),
  replyAs: () => actions.replyAs(form({ person: "1", text: "1" })),
  removeDevice: () => actions.removeDevice(form({ id: "1" })),
  makeNewLinks: () => actions.makeNewLinks(),
};
/** All data that an action can change, as one text. */
const dump = () =>
  JSON.stringify(["sites", "people", "crews", "crew_members", "assignments", "settings", "devices", "messages", "notices"].map((table) => getDb().prepare(`SELECT * FROM ${table}`).all()));

beforeEach(() => jar.clear());

describe("actions with no office cookie", () => {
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

describe("actions with the office cookie", () => {
  it("changes the roster", async () => {
    jar.set("acg_office", store().tokens().office);
    await actions.setPersonDays(1, 2, [MON]);
    expect(store().assignments(MON).filter((a) => a.personId === 1 && a.date === MON).map((a) => a.siteId)).toEqual([2]);
  });
});

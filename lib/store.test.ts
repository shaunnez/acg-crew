import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "./db";
import { makeStore, type Store } from "./store";

const MON = "2026-12-07";
const TUE = "2026-12-08";
let s: Store;
let siteA: number, siteB: number, p1: number, p2: number, p3: number;

beforeEach(() => {
  s = makeStore(openDb(":memory:", { seed: false }));
  siteA = s.addSite({ name: "Site A" });
  siteB = s.addSite({ name: "Site B" });
  p1 = s.addPerson("Mike", "021 555 0101");
  p2 = s.addPerson("Tane", "021 555 0102");
  p3 = s.addPerson("Josh", "021 555 0103");
});

const on = (siteId: number, date: string) =>
  s.assignments(MON).filter((a) => a.siteId === siteId && a.date === date).map((a) => a.personId).sort();

describe("crew move", () => {
  it("moves every crew member to the new site for that day only", () => {
    for (const p of [p1, p2, p3]) { s.assign(siteA, p, MON); s.assign(siteA, p, TUE); }
    const crew = s.addCrew([p1, p2]);
    s.placeCrew(crew, siteB, MON);
    expect(on(siteA, MON)).toEqual([p3]);
    expect(on(siteB, MON)).toEqual([p1, p2]);
    expect(on(siteA, TUE)).toEqual([p1, p2, p3]);
  });
  it("needs two or more people in a crew", () => {
    expect(() => s.addCrew([p1])).toThrow(/2 or more/);
  });
});

describe("assign", () => {
  it("is safe to repeat", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p1, MON);
    expect(on(siteA, MON)).toEqual([p1]);
  });
  it("can be removed", () => {
    s.assign(siteA, p1, MON);
    s.unassign(siteA, p1, MON);
    expect(on(siteA, MON)).toEqual([]);
  });
  it("hides archived sites and people from the week", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteB, p2, MON);
    s.archiveSite(siteA);
    s.archivePerson(p2);
    expect(s.assignments(MON)).toEqual([]);
    expect(s.sites().map((x) => x.id)).toEqual([siteB]);
    expect(s.people().map((x) => x.id)).toEqual([p1, p3]);
  });
});

describe("link access", () => {
  it("lets only the office token write", () => {
    const t = s.tokens();
    expect(s.canWrite(t.office)).toBe(true);
    expect(s.canWrite(t.crew)).toBe(false);
    expect(s.canWrite(undefined)).toBe(false);
    expect(s.canRead(t.crew)).toBe(true);
    expect(s.canRead("wrong")).toBe(false);
  });
  it("stops the old links when new links are made", () => {
    const old = s.tokens();
    const fresh = s.rotateTokens();
    expect(s.canWrite(old.office)).toBe(false);
    expect(s.canRead(old.crew)).toBe(false);
    expect(s.canWrite(fresh.office)).toBe(true);
    expect(s.canRead(fresh.crew)).toBe(true);
  });
});

describe("devices", () => {
  it("lets a device that opened the office link write, until it is removed", () => {
    const token = s.addDevice("Office computer");
    expect(s.canWrite(token)).toBe(true);
    s.removeDevice(s.devices()[0].id);
    expect(s.canWrite(token)).toBe(false);
  });
  it("signs out every device when new links are made", () => {
    const token = s.addDevice("Phone");
    s.rotateTokens();
    expect(s.canWrite(token)).toBe(false);
  });
});

describe("week tools", () => {
  it("copies last week and keeps what is there", () => {
    s.assign(siteA, p1, "2026-11-30");
    s.assign(siteB, p2, MON);
    s.copyLastWeek(MON);
    expect(on(siteA, MON)).toEqual([p1]);
    expect(on(siteB, MON)).toEqual([p2]);
  });
  it("replaces the people on one site and day", () => {
    s.assign(siteA, p1, MON);
    s.setSiteDay(siteA, MON, [p2, p3]);
    expect(on(siteA, MON)).toEqual([p2, p3]);
  });
  it("remembers the week as it was last sent", () => {
    expect(s.lastSent(MON)).toBeNull();
    s.assign(siteA, p1, MON);
    s.send("whatsapp", "Roster", "", MON);
    s.assign(siteA, p2, MON);
    expect(s.lastSent(MON)).toEqual([`${siteA}|${p1}|${MON}`]);
  });
});

describe("crew view", () => {
  it("never holds a mobile number", () => {
    s.assign(siteA, p1, MON);
    const json = JSON.stringify(s.crewWeek(MON));
    expect(json).not.toContain("mobile");
    expect(json).not.toContain("021");
    expect(json).toContain("Mike");
  });
});

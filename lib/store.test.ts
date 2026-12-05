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
    s.send("whatsapp", "Roster", { week: MON });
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

describe("planner", () => {
  it("puts a person on one site for some days, and takes the person off the other sites", () => {
    s.assign(siteA, p1, MON);
    s.setPersonDays(p1, siteB, [MON, TUE]);
    expect(on(siteA, MON)).toEqual([]);
    expect(on(siteB, MON)).toEqual([p1]);
    expect(on(siteB, TUE)).toEqual([p1]);
    s.setPersonDays(p1, 0, [MON]);
    expect(on(siteB, MON)).toEqual([]);
    expect(on(siteB, TUE)).toEqual([p1]);
  });
  it("swaps the jobs of 2 people on the given days only", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p1, TUE);
    s.assign(siteB, p2, MON);
    s.swapDays(p1, p2, [MON]);
    expect(on(siteA, MON)).toEqual([p2]);
    expect(on(siteB, MON)).toEqual([p1]);
    expect(on(siteA, TUE)).toEqual([p1]);
  });
  it("reads 2 weeks of assignments", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p1, "2026-12-19");
    expect(s.assignments(MON).length).toBe(1);
    expect(s.assignments(MON, 2).length).toBe(2);
  });
});

describe("automatic messages", () => {
  const bodies = (personId: number) => s.chat(personId).map((m) => m.body);
  const status = (personId: number) => s.notices(MON).find((n) => n.personId === personId)?.status;

  it("sends the job to each person on a site who has a mobile number", () => {
    const noMobile = s.addPerson("Sam");
    s.assign(siteA, p1, MON);
    s.assign(siteA, noMobile, MON);
    expect(s.sendJobs(MON)).toBe(1);
    expect(bodies(p1)[0]).toContain("*Mike, your job for Mon 7 Dec:*");
    expect(bodies(p1)[0]).toContain("With: Sam");
    expect(bodies(noMobile)).toEqual([]);
    expect(bodies(p2)).toEqual([]);
    expect(s.messages()).toEqual([]);
  });
  it("records a reply, and sends again only to people with no reply", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p2, MON);
    s.sendJobs(MON);
    s.reply(p1, "1", MON);
    expect(status(p1)).toBe("confirmed");
    expect(bodies(p1).at(-1)).toBe("Thanks Mike. You are confirmed for Site A.");
    expect(s.chat(p1)[1].fromCrew).toBe(1);
    expect(s.sendJobs(MON)).toBe(1);
    expect(bodies(p1).length).toBe(3);
    expect(bodies(p2).length).toBe(2);
    s.reply(p2, "2", MON);
    expect(status(p2)).toBe("problem");
    s.reply(p3, "hello", MON);
    expect(bodies(p3).at(-1)).toContain("Reply *1* to confirm.");
  });
  it("tells only the people whose job changed after the send", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p2, MON);
    s.sendJobs(MON);
    s.reply(p1, "1", MON);
    s.syncNotices(MON);
    expect(bodies(p1).length).toBe(3);

    s.setPersonDays(p1, siteB, [MON]);
    s.assign(siteB, p3, MON);
    s.syncNotices(MON);
    expect(bodies(p1).at(-1)).toContain("You are now on *Site B*, not Site A.");
    expect(status(p1)).toBe("sent");
    expect(bodies(p3)[0]).toContain("*Josh, your job for Mon 7 Dec:*");
    expect(bodies(p2).length).toBe(1);

    s.setPersonDays(p3, 0, [MON]);
    s.syncNotices(MON);
    expect(bodies(p3).at(-1)).toContain("You are not on a site now.");
    expect(s.lastNoticeDay()).toBe(MON);
  });
  it("sends no change message for a day that is over", () => {
    s.assign(siteA, p1, MON);
    s.sendJobs(MON);
    s.setPersonDays(p1, siteB, [MON]);
    s.syncNotices(TUE);
    expect(bodies(p1).length).toBe(1);
  });
});

describe("fake chat", () => {
  it("keeps the picture of a message as it was sent", () => {
    s.send("whatsapp", "Roster", { picture: new Uint8Array([1, 2, 3]), week: MON });
    const message = s.messages()[0];
    expect(message.hasPicture).toBe(1);
    expect([...s.picture(message.id)!]).toEqual([1, 2, 3]);
    expect(s.picture(999)).toBeNull();
  });
});

describe("review fixes", () => {
  it("makes a new office link when a device is removed, and keeps the other devices", () => {
    const old = s.tokens().office;
    const gone = s.addDevice("Phone of a person who left");
    const stays = s.addDevice("Office computer");
    s.removeDevice(s.devices()[0].id);
    expect(s.canWrite(gone)).toBe(false);
    expect(s.canWrite(old)).toBe(false);
    expect(s.canWrite(stays)).toBe(true);
  });
  it("refuses to put a crew on a site that is archived, and the crew stays on its site", () => {
    const crew = s.addCrew([p1, p2]);
    s.placeCrew(crew, siteA, MON);
    s.archiveSite(siteB);
    expect(() => s.placeCrew(crew, siteB, MON)).toThrow(/does not exist now/);
    expect(on(siteA, MON)).toEqual([p1, p2]);
  });
  it("keeps leave with a first day and a last day, and gives no mobile numbers to the boards", () => {
    s.setLeave(p1, "2027-01-04", "2027-01-15");
    expect(s.who()[0]).toEqual({ id: p1, name: "Mike", leaveFrom: "2027-01-04", leaveUntil: "2027-01-15" });
    s.setLeave(p1, "2027-01-04", "");
    expect(s.who()[0].leaveFrom).toBe("");
  });
});

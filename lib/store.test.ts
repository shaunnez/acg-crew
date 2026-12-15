import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "./db";
import { addDays } from "./roster";
import { makeStore, PersonError, type Store } from "./store";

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

describe("move a person", () => {
  it("moves the person from one site and day to a different site and day", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p2, MON);
    s.movePerson(p1, { siteId: siteA, date: MON }, { siteId: siteB, date: TUE });
    expect(on(siteA, MON)).toEqual([p2]);
    expect(on(siteB, TUE)).toEqual([p1]);
  });
  it("keeps the other site of the person on the new day: the person splits that day", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteB, p1, TUE);
    s.movePerson(p1, { siteId: siteA, date: MON }, { siteId: siteA, date: TUE });
    expect(on(siteA, TUE)).toEqual([p1]);
    expect(on(siteB, TUE)).toEqual([p1]);
  });
  it("puts a person on a site for many days, and keeps the other sites", () => {
    s.assign(siteB, p1, MON);
    s.addPersonDays(p1, siteA, [MON, TUE]);
    expect(on(siteA, MON)).toEqual([p1]);
    expect(on(siteA, TUE)).toEqual([p1]);
    expect(on(siteB, MON)).toEqual([p1]);
    s.archiveSite(siteB);
    expect(() => s.addPersonDays(p2, siteB, [MON])).toThrow(/does not exist now/);
  });
  it("changes nothing if the new site is archived", () => {
    s.assign(siteA, p1, MON);
    s.archiveSite(siteB);
    expect(() => s.movePerson(p1, { siteId: siteA, date: MON }, { siteId: siteB, date: TUE })).toThrow(/does not exist now/);
    expect(on(siteA, MON)).toEqual([p1]);
  });
});

describe("PIN", () => {
  it("gives each new person a PIN of 4 digits that no other person has", () => {
    const pins = s.people().map((p) => p.pin);
    expect(pins.every((pin) => /^\d{4}$/.test(pin))).toBe(true);
    expect(new Set(pins).size).toBe(3);
  });
  it("lets the office set a PIN, and refuses a PIN of a different person or a PIN that is not 4 digits", () => {
    s.updatePerson(p1, { name: "Mike", mobile: "", pin: "0042" });
    expect(s.people()[0].pin).toBe("0042");
    expect(() => s.updatePerson(p2, { name: "Tane", mobile: "", pin: "0042" })).toThrow("A different person has the PIN 0042. Type a different PIN.");
    expect(() => s.updatePerson(p2, { name: "Tane", mobile: "", pin: "42" })).toThrow(PersonError);
    // The same PIN for the same person is not an error. With no PIN, the person keeps the PIN.
    s.updatePerson(p1, { name: "Mike", mobile: "", pin: "0042" });
    s.updatePerson(p1, { name: "Mike", mobile: "" });
    expect(s.people()[0].pin).toBe("0042");
  });
  it("finds the person of a PIN, and finds no removed person", () => {
    s.updatePerson(p1, { name: "Mike", mobile: "", pin: "0042" });
    expect(s.personOfPin("0042")).toBe(p1);
    expect(s.personOfPin("9999")).toBe(s.people().find((p) => p.pin === "9999")?.id ?? 0);
    s.archivePerson(p1);
    expect(s.personOfPin("0042")).toBe(0);
  });
  it("keeps the PIN of a removed person in use, and gives no PIN to the boards", () => {
    s.updatePerson(p1, { name: "Mike", mobile: "", pin: "0042" });
    s.archivePerson(p1);
    expect(() => s.updatePerson(p2, { name: "Tane", mobile: "", pin: "0042" })).toThrow(PersonError);
    expect(s.who().some((p) => "pin" in p)).toBe(false);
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

describe("sites", () => {
  it("refuses a site name of only spaces", () => {
    expect(() => s.addSite({ name: "  " })).toThrow("Type a site name.");
    expect(() => s.updateSite(siteA, { name: " " })).toThrow("Type a site name.");
  });
  it("lists the archived sites, and puts a site back with its people", () => {
    s.assign(siteA, p1, MON);
    expect(s.archivedSites()).toEqual([]);
    s.archiveSite(siteA);
    expect(s.archivedSites().map((x) => x.id)).toEqual([siteA]);
    s.restoreSite(siteA);
    expect(s.archivedSites()).toEqual([]);
    expect(s.sites().map((x) => x.id)).toEqual([siteA, siteB]);
    expect(on(siteA, MON)).toEqual([p1]);
  });
  it("keeps the order that the office chose, and puts a new site last", () => {
    const siteC = s.addSite({ name: "Site C" });
    s.setSiteOrder([siteC, siteA, siteB]);
    expect(s.sites().map((x) => x.id)).toEqual([siteC, siteA, siteB]);
    expect(s.crewWeek(MON).sites.map((x) => x.id)).toEqual([siteC, siteA, siteB]);
    const siteD = s.addSite({ name: "Site D" });
    expect(s.sites().map((x) => x.id)).toEqual([siteC, siteA, siteB, siteD]);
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
  it("puts words of the office in the crew link, and the old crew link stops", () => {
    const old = s.tokens();
    expect(s.setCrewWords(" ACG-Crew-2027 ")).toBe(true);
    expect(s.tokens()).toEqual({ crew: "acg-crew-2027", office: old.office });
    expect(s.canRead(old.crew)).toBe(false);
    expect(s.canRead("acg-crew-2027")).toBe(true);
    expect(s.canWrite("acg-crew-2027")).toBe(false);
  });
  it.each(["", "abc", "two words", "acg--crew", "-acg", "acg/crew", "a".repeat(41)])("refuses the crew link words %j", (words) => {
    const old = s.tokens().crew;
    expect(s.setCrewWords(words)).toBe(false);
    expect(s.tokens().crew).toBe(old);
  });
  it("refuses crew link words that are the office link", () => {
    expect(s.setCrewWords(s.tokens().office)).toBe(false);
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

describe("people names", () => {
  it("refuses an empty name, and a name that an active person has: capital letters and outer spaces make no difference", () => {
    expect(() => s.addPerson(" mike ")).toThrow('There is a "Mike" already. Add a letter, for example "Mike T".');
    expect(() => s.updatePerson(p2, { name: "MIKE", mobile: "" })).toThrow(PersonError);
    expect(() => s.addPerson("  ")).toThrow(PersonError);
    expect(s.people().map((p) => p.name)).toEqual(["Mike", "Tane", "Josh"]);
  });
  it("lets a person keep the name, and lets a new person have the name of a removed person", () => {
    s.updatePerson(p1, { name: "mike", mobile: "021 555 0109" });
    expect(s.people()[0]).toMatchObject({ name: "mike", mobile: "021 555 0109" });
    s.archivePerson(p1);
    expect(s.addPerson("Mike")).toBeGreaterThan(p3);
  });
  it("puts a removed person back on the sites of before", () => {
    s.assign(siteA, p2, MON);
    s.archivePerson(p2);
    expect(s.archivedPeople()).toEqual([{ id: p2, name: "Tane" }]);
    s.restorePerson(p2);
    expect(s.archivedPeople()).toEqual([]);
    expect(on(siteA, MON)).toEqual([p2]);
  });
  it("refuses to put a person back while an active person has the same name", () => {
    s.archivePerson(p2);
    const other = s.addPerson("tane");
    expect(() => s.restorePerson(p2)).toThrow('There is a "tane" on the team now. Change that name first, for example to "tane T".');
    expect(s.archivedPeople().map((p) => p.id)).toEqual([p2]);
    s.updatePerson(other, { name: "Tane T", mobile: "" });
    s.restorePerson(p2);
    expect(s.people().map((p) => p.name)).toEqual(["Mike", "Tane", "Josh", "Tane T"]);
  });
});

describe("public holidays", () => {
  const XMAS_WEEK = "2026-12-21";
  it("makes each public holiday a day off, until the office chooses to work it", () => {
    expect(s.holidays([XMAS_WEEK, "2026-12-25", "2026-12-26"]).map((h) => h.name)).toEqual(["Christmas Day", "Boxing Day"]);
    s.setHolidaysWorked(["2026-12-26", "not a date"]);
    expect(s.holidaysWorked()).toEqual(["2026-12-26"]);
    expect(s.holidays(["2026-12-25", "2026-12-26"]).map((h) => h.name)).toEqual(["Christmas Day"]);
    expect(s.crewWeek(XMAS_WEEK).holidays.map((h) => h.date)).toEqual(["2026-12-25"]);
  });
  it("does not copy people to a public holiday", () => {
    s.assign(siteA, p1, "2026-12-17");
    s.assign(siteA, p1, "2026-12-18");
    expect(s.copyLastWeek(XMAS_WEEK)).toBe(1);
    expect(s.assignments(XMAS_WEEK).map((a) => a.date)).toEqual(["2026-12-24"]);
  });
});

describe("week tools", () => {
  it("copies last week and keeps what is there", () => {
    s.assign(siteA, p1, "2026-11-30");
    s.assign(siteB, p2, MON);
    expect(s.copyLastWeek(MON)).toBe(1);
    expect(on(siteA, MON)).toEqual([p1]);
    expect(on(siteB, MON)).toEqual([p2]);
  });
  it("gives the number of new places, and does not count a place that is there or an archived person", () => {
    expect(s.copyLastWeek(MON)).toBe(0);
    s.assign(siteA, p1, "2026-11-30");
    s.assign(siteA, p2, "2026-11-30");
    s.assign(siteA, p3, "2026-12-01");
    s.assign(siteA, p1, MON);
    s.archivePerson(p3);
    expect(s.copyLastWeek(MON)).toBe(1);
    expect(on(siteA, MON)).toEqual([p1, p2]);
  });
  it("replaces the people on one site and day", () => {
    s.assign(siteA, p1, MON);
    s.setSiteDay(siteA, MON, [p1], [p2, p3]);
    expect(on(siteA, MON)).toEqual([p2, p3]);
  });
  it("applies only the difference to one site and day, so a change from a different device stays", () => {
    // The phone showed Mike and Tane. Then the office added Josh and took Mike off.
    s.assign(siteA, p2, MON);
    s.assign(siteA, p3, MON);
    // On the phone, the user unticks Tane and makes no other change.
    s.setSiteDay(siteA, MON, [p1, p2], [p1]);
    expect(on(siteA, MON)).toEqual([p3]);
    // A second save with no change on the phone changes nothing.
    s.setSiteDay(siteA, MON, [p1], [p1]);
    expect(on(siteA, MON)).toEqual([p3]);
  });
  it("remembers the week as it was last sent", () => {
    expect(s.lastSent(MON)).toBeNull();
    s.assign(siteA, p1, MON);
    s.send("whatsapp", "Roster", { week: MON });
    s.assign(siteA, p2, MON);
    expect(s.lastSent(MON)).toEqual([`${siteA}|${p1}|${MON}`]);
  });
  it("drops an archived person and an archived site from the week as it was last sent", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p2, MON);
    s.assign(siteB, p3, MON);
    s.send("whatsapp", "Roster", { week: MON });
    s.archivePerson(p2);
    s.archiveSite(siteB);
    expect(s.lastSent(MON)).toEqual([`${siteA}|${p1}|${MON}`]);
  });
  it("records only that day for a send of one day", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p1, TUE);
    s.send("whatsapp", "Roster", { week: MON });
    s.setPersonDays(p1, siteB, [MON, TUE]);
    s.send("whatsapp", "Roster for Tue", { week: MON, day: TUE });
    // The group did not get the change on Monday, so Monday stays as it was sent.
    expect(s.lastSent(MON)).toEqual([`${siteA}|${p1}|${MON}`, `${siteB}|${p1}|${TUE}`]);
  });
  it("records no week for a send of one day, if the week was not sent before", () => {
    s.assign(siteA, p1, TUE);
    s.send("whatsapp", "Roster for Tue", { week: MON, day: TUE });
    expect(s.lastSent(MON)).toBeNull();
    expect(s.messages().length).toBe(1);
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
    s.assign(siteA, p1, "2026-12-18");
    expect(s.assignments(MON).length).toBe(1);
    expect(s.assignments(MON, 2).length).toBe(2);
  });
});

describe("days on site", () => {
  it("counts the days with people to today and after it, and each person on each day", () => {
    s.assign(siteA, p1, MON);
    s.assign(siteA, p2, MON);
    s.assign(siteA, p1, TUE);
    s.assign(siteA, p1, "2026-12-14");
    s.assign(siteB, p3, TUE);
    s.archivePerson(p3);
    expect(s.siteDays(MON)).toEqual([{ siteId: siteA, done: 1, ahead: 2, personDays: 4 }]);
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
  it("refuses to put a person on a site that is archived, and the person stays on the first site", () => {
    s.setPersonDays(p1, siteA, [MON]);
    s.archiveSite(siteB);
    expect(() => s.setPersonDays(p1, siteB, [MON])).toThrow(/does not exist now/);
    expect(on(siteA, MON)).toEqual([p1]);
  });
  it("keeps leave with a first day and a last day, and gives no mobile numbers to the boards", () => {
    s.setLeave(p1, "2027-01-04", "2027-01-15");
    expect(s.who()[0]).toEqual({ id: p1, name: "Mike", leaveFrom: "2027-01-04", leaveUntil: "2027-01-15" });
    s.setLeave(p1, "2027-01-04", "");
    expect(s.who()[0].leaveFrom).toBe("");
  });
});

describe("work days", () => {
  const SAT = "2026-12-12";
  const SUN = "2026-12-13";

  it("starts with Monday to Friday", () => {
    expect(s.workDays()).toEqual([1, 2, 3, 4, 5]);
    expect(s.crewWeek(MON).days).toHaveLength(5);
  });
  it("takes Saturday off a database from before one time, and then keeps the choice of the office", () => {
    const path = join(mkdtempSync(join(tmpdir(), "roster-")), "roster.db");
    const old = openDb(path, { seed: false });
    // A database from before had Monday to Saturday and no record of the change.
    old.exec("UPDATE settings SET value = '123456' WHERE key = 'work_days'; DELETE FROM settings WHERE key = 'weekends_off';");
    old.close();
    const first = openDb(path, { seed: false });
    expect(makeStore(first).workDays()).toEqual([1, 2, 3, 4, 5]);
    makeStore(first).setWorkDays([1, 2, 3, 4, 5, 6]);
    first.close();
    expect(makeStore(openDb(path, { seed: false })).workDays()).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("shows Sunday in the week when Sunday is a work day", () => {
    s.assign(siteA, p1, SUN);
    expect(on(siteA, SUN)).toEqual([]);
    s.setWorkDays([0, 1, 2, 3, 4, 5, 6]);
    expect(on(siteA, SUN)).toEqual([p1]);
    expect(s.crewWeek(MON).days[6]).toBe(SUN);
  });
  it("hides the people on a day that is not a work day now, and shows them again when the day comes back", () => {
    s.assign(siteA, p1, SAT);
    s.setWorkDays([1, 2, 3, 4, 5]);
    expect(on(siteA, SAT)).toEqual([]);
    expect(s.sendJobs(SAT)).toBe(0);
    expect(s.siteDays(MON)).toEqual([]);
    s.setWorkDays([6, 1, 2, 3, 4, 5]);
    expect(s.workDays()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(on(siteA, SAT)).toEqual([p1]);
  });
  it("copies Sunday of last week only when Sunday is a work day", () => {
    s.assign(siteA, p1, addDays(SUN, -7));
    expect(s.copyLastWeek(MON)).toBe(0);
    s.setWorkDays([0, 1]);
    expect(s.copyLastWeek(MON)).toBe(1);
    expect(on(siteA, SUN)).toEqual([p1]);
  });
  it("refuses a list with no work day, and ignores a number that is not a day", () => {
    expect(() => s.setWorkDays([])).toThrow(/one work day or more/);
    expect(() => s.setWorkDays([7, -1])).toThrow(/one work day or more/);
    s.setWorkDays([3, 9]);
    expect(s.workDays()).toEqual([3]);
  });
  it("shows the next week first when this week has no work day left", () => {
    s.setWorkDays([1, 2, 3, 4, 5]);
    expect(s.currentWeek("2026-12-12")).toBe("2026-12-14"); // Saturday
    s.setWorkDays([0, 1, 2, 3, 4, 5, 6]);
    expect(s.currentWeek("2026-12-13")).toBe(MON); // Sunday
  });
});

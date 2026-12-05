import { describe, expect, it } from "vitest";
import { addDays, currentWeek, hourOf, todayIso, changesSince, clashText, findClashes, findLeaveClashes,isIsoDate, mondayOf, nextWorkDay, weekDays, changeMessage, jobMessage, personBars, shortName, workDays } from "./roster";

describe("dates", () => {
  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-05")).toBe("2026-11-30"); // Saturday
    expect(mondayOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // Sunday
  });
  it("uses the date and the hour in Auckland, not in the time zone of the server", () => {
    // 18:00 UTC on Monday is 7:00 am on Tuesday in Auckland.
    expect(todayIso(new Date("2026-12-07T18:00:00Z"))).toBe("2026-12-08");
    expect(hourOf(new Date("2026-12-07T18:00:00Z"))).toBe(7);
  });
  it("shows the next week on Sunday", () => {
    expect(currentWeek("2026-12-05")).toBe("2026-11-30"); // Saturday
    expect(currentWeek("2026-12-06")).toBe("2026-12-07"); // Sunday
  });
  it("refuses a date that does not exist", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-02-28")).toBe(true);
  });
  it("gives Monday to Saturday", () => {
    expect(weekDays("2026-12-07")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
  });
  it("adds days across a month end", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });
  it("accepts only real ISO dates", () => {
    expect(isIsoDate("2026-12-07")).toBe(true);
    expect(isIsoDate("7 Dec")).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });
});

describe("findClashes", () => {
  it("reports a person on two sites on the same day", () => {
    const clashes = findClashes([
      { siteId: 1, personId: 7, date: "2026-12-11" },
      { siteId: 2, personId: 7, date: "2026-12-11" },
      { siteId: 1, personId: 8, date: "2026-12-11" },
    ]);
    expect(clashes).toEqual([{ personId: 7, date: "2026-12-11", siteIds: [1, 2] }]);
  });
  it("does not report the same person on different days", () => {
    expect(findClashes([
      { siteId: 1, personId: 7, date: "2026-12-10" },
      { siteId: 2, personId: 7, date: "2026-12-11" },
    ])).toEqual([]);
  });
});

describe("the warning strip", () => {
  const people = [
    { id: 7, name: "Mike", leaveFrom: "", leaveUntil: "" },
    { id: 8, name: "Tane", leaveFrom: "2026-12-09", leaveUntil: "2026-12-10" },
  ];
  const sites = [{ id: 1, name: "Dock St warehouse" }, { id: 2, name: "Marina apartments" }];

  it("reports a person who is on a site on a day of leave", () => {
    const week = [{ siteId: 1, personId: 8, date: "2026-12-08" }, { siteId: 1, personId: 8, date: "2026-12-09" }, { siteId: 1, personId: 7, date: "2026-12-09" }];
    expect(findLeaveClashes(week, people)).toEqual([{ personId: 8, date: "2026-12-09", siteIds: [1] }]);
    expect(clashText(week, people, sites)).toBe("Tane is on leave on Wed 9, but is on Dock St warehouse.");
  });
  it("gives the first sentences and the number of the other clashes", () => {
    const week = [
      { siteId: 1, personId: 7, date: "2026-12-11" }, { siteId: 2, personId: 7, date: "2026-12-11" },
      { siteId: 1, personId: 8, date: "2026-12-09" }, { siteId: 1, personId: 8, date: "2026-12-10" },
    ];
    expect(clashText(week, people, sites)).toBe("Mike is on Dock St warehouse and Marina apartments on Fri 11. Tane is on leave on Wed 9, but is on Dock St warehouse. And 1 more.");
  });
  it("gives no text for a roster with no clash", () => {
    expect(clashText([{ siteId: 1, personId: 7, date: "2026-12-11" }], people, sites)).toBe("");
  });
});

describe("changes since the last send", () => {
  it("lists only the people and days that differ", () => {
    const sent = ["1|1|2026-12-07", "1|2|2026-12-07"];
    const now = [{ siteId: 1, personId: 1, date: "2026-12-07" }, { siteId: 2, personId: 2, date: "2026-12-07" }];
    expect(changesSince(sent, now)).toEqual([{ personId: 2, date: "2026-12-07", from: [1], to: [2] }]);
  });
  it("skips Sunday for the next work day", () => {
    expect(nextWorkDay("2026-12-05")).toBe("2026-12-07"); // Saturday
    expect(nextWorkDay("2026-12-07")).toBe("2026-12-08");
  });
});

describe("planner", () => {
  const days = [...weekDays("2026-12-07"), ...weekDays("2026-12-14")];
  const job = (siteId: number, date: string) => ({ siteId, personId: 1, date });

  it("joins the days on one site into one bar, and stops a bar at the end of the week", () => {
    const mine = [job(1, "2026-12-11"), job(1, "2026-12-12"), job(1, "2026-12-14"), job(2, "2026-12-15")];
    expect(personBars(days, mine, { leaveFrom: "", leaveUntil: "" })).toEqual([
      { start: 0, span: 4, kind: "free", siteId: 0 },
      { start: 4, span: 2, kind: "site", siteId: 1 },
      { start: 6, span: 1, kind: "site", siteId: 1 },
      { start: 7, span: 1, kind: "site", siteId: 2 },
      { start: 8, span: 4, kind: "free", siteId: 0 },
    ]);
  });
  it("shows leave, and a day with 2 sites", () => {
    const bars = personBars(days.slice(0, 4), [job(1, "2026-12-10"), job(2, "2026-12-10")], { leaveFrom: "2026-12-08", leaveUntil: "2026-12-09" });
    expect(bars.map((b) => b.kind)).toEqual(["free", "leave", "clash"]);
  });
  it("makes a short site name", () => {
    expect(shortName("Dock St warehouse")).toBe("Dock St");
    expect(shortName("Marina apartments")).toBe("Marina");
    expect(shortName("Depot")).toBe("Depot");
    expect(shortName("Site A")).toBe("Site A");
  });
  it("counts work days and skips Sunday", () => {
    expect(workDays("2026-12-11", 3)).toEqual(["2026-12-11", "2026-12-12", "2026-12-14"]);
    expect(workDays("2026-12-13", 1)).toEqual(["2026-12-14"]);
  });
});

describe("automatic messages", () => {
  const site = { name: "Dock St warehouse", address: "12 Dock St", startTime: "7:00 am", work: "Grinding", note: "Park at the rear gate.", withNames: ["Mike", "Tane"] };

  it("tells a person the job for a day", () => {
    const text = jobMessage("Josh", "2026-12-07", [site]);
    expect(text).toContain("*Josh, your job for Mon 7 Dec:*");
    expect(text).toContain("Start: *7:00 am*");
    expect(text).toContain("With: Mike, Tane");
    expect(text).toContain("Reply *1* to confirm. Reply *2* if you have a problem.");
  });
  it("tells a person the new site and the site that is not correct now", () => {
    const marina = { ...site, name: "Marina apartments", startTime: "7:30 am", withNames: ["Aroha"] };
    expect(changeMessage("2026-12-09", [marina], ["Dock St warehouse"])).toBe(
      "*Change for Wed 9 Dec:*\nYou are now on *Marina apartments*, not Dock St.\nStart: *7:30 am*\nWith: Aroha\nReply *1* to confirm.",
    );
    expect(changeMessage("2026-12-09", [], ["Dock St warehouse"])).toContain("You are not on a site now.");
  });
});

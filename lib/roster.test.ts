import { describe, expect, it } from "vitest";
import { activeDays, holidaysOn, nzHolidays, addDays, currentWeek, hourOf, todayIso, changesSince, clashText, findClashes, findLeaveClashes,isIsoDate, mondayOf, nextWorkDay, placeProblems, previousWorkDay, weekDays, changeMessage, jobMessage, personBars, shortName, workDays, DEFAULT_WORK_DAYS, contrast, personColor, waLink, waNumber } from "./roster";

/** Monday to Saturday. */
const SIX = DEFAULT_WORK_DAYS;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const MON_TO_FRI = [1, 2, 3, 4, 5];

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
  it("shows the next week when this week has no work day left", () => {
    expect(currentWeek("2026-12-05", SIX)).toBe("2026-11-30"); // Saturday
    expect(currentWeek("2026-12-06", SIX)).toBe("2026-12-07"); // Sunday
    expect(currentWeek("2026-12-06", ALL)).toBe("2026-11-30"); // Sunday is a work day
    expect(currentWeek("2026-12-05", MON_TO_FRI)).toBe("2026-12-07"); // Saturday is not a work day
  });
  it("refuses a date that does not exist", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-02-28")).toBe(true);
  });
  it("gives the work days of a week", () => {
    expect(weekDays("2026-12-07", SIX)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(weekDays("2026-12-07", ALL)).toHaveLength(7);
    expect(weekDays("2026-12-07", ALL)[6]).toBe("2026-12-13"); // Sunday is the last day of the week
    expect(weekDays("2026-12-07", [0, 3])).toEqual(["2026-12-09", "2026-12-13"]);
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
  it("reports a person on three sites on the same day", () => {
    const clashes = findClashes([
      { siteId: 1, personId: 7, date: "2026-12-11" },
      { siteId: 2, personId: 7, date: "2026-12-11" },
      { siteId: 3, personId: 7, date: "2026-12-11" },
      { siteId: 1, personId: 8, date: "2026-12-11" },
    ]);
    expect(clashes).toEqual([{ personId: 7, date: "2026-12-11", siteIds: [1, 2, 3] }]);
  });
  it("does not report a person who splits a day between two sites", () => {
    expect(findClashes([
      { siteId: 1, personId: 7, date: "2026-12-11" },
      { siteId: 2, personId: 7, date: "2026-12-11" },
    ])).toEqual([]);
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
  const sites = [{ id: 1, name: "Dock St warehouse" }, { id: 2, name: "Marina apartments" }, { id: 3, name: "Hill Rd" }];

  it("reports a person who is on a site on a day of leave", () => {
    const week = [{ siteId: 1, personId: 8, date: "2026-12-08" }, { siteId: 1, personId: 8, date: "2026-12-09" }, { siteId: 1, personId: 7, date: "2026-12-09" }];
    expect(findLeaveClashes(week, people)).toEqual([{ personId: 8, date: "2026-12-09", siteIds: [1] }]);
    expect(clashText(week, people, sites)).toBe("Tane is on leave on Wed 9, but is on Dock St warehouse.");
  });
  it("gives the first sentences and the number of the other clashes", () => {
    const week = [
      { siteId: 1, personId: 7, date: "2026-12-11" }, { siteId: 2, personId: 7, date: "2026-12-11" }, { siteId: 3, personId: 7, date: "2026-12-11" },
      { siteId: 1, personId: 8, date: "2026-12-09" }, { siteId: 1, personId: 8, date: "2026-12-10" },
    ];
    expect(clashText(week, people, sites)).toBe("Mike is on Dock St warehouse and Marina apartments and Hill Rd on Fri 11. Tane is on leave on Wed 9, but is on Dock St warehouse. And 1 more.");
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
  it("skips the days that are not work days", () => {
    expect(nextWorkDay("2026-12-05", SIX)).toBe("2026-12-07"); // Saturday
    expect(nextWorkDay("2026-12-07", SIX)).toBe("2026-12-08");
    expect(nextWorkDay("2026-12-05", ALL)).toBe("2026-12-06"); // Sunday is a work day
    expect(nextWorkDay("2026-12-04", MON_TO_FRI)).toBe("2026-12-07"); // Friday
    expect(previousWorkDay("2026-12-07", SIX)).toBe("2026-12-05");
    expect(previousWorkDay("2026-12-07", MON_TO_FRI)).toBe("2026-12-04");
    expect(previousWorkDay("2026-12-07", [3])).toBe("2026-12-02"); // one work day in the week
  });
});

describe("week board: put people on a site and day", () => {
  const people = [
    { id: 1, name: "Mike", leaveFrom: "", leaveUntil: "" },
    { id: 2, name: "Tane", leaveFrom: "2026-12-08", leaveUntil: "2026-12-09" },
    { id: 3, name: "Josh", leaveFrom: "", leaveUntil: "" },
  ];
  const sites = [{ id: 1, name: "Dock St" }, { id: 2, name: "Marina" }, { id: 3, name: "Hill Rd" }];
  const now = [{ siteId: 1, personId: 1, date: "2026-12-07" }, { siteId: 2, personId: 3, date: "2026-12-07" }];

  it("gives no problem for a person who is free", () => {
    expect(placeProblems([2], 1, "2026-12-07", now, people, sites)).toEqual([]);
    expect(placeProblems([1, 3], 1, "2026-12-10", now, people, sites)).toEqual([]);
  });
  it("lets a person split a day between two sites, but not three", () => {
    expect(placeProblems([3], 1, "2026-12-07", now, people, sites)).toEqual([]);
    const split = [...now, { siteId: 1, personId: 3, date: "2026-12-07" }];
    expect(placeProblems([3], 3, "2026-12-07", split, people, sites)).toEqual([{ text: "Josh is already on Marina and Dock St on Mon 7. A person can be on 2 sites in a day.", here: false }]);
    expect(placeProblems([1], 1, "2026-12-07", now, people, sites)).toEqual([{ text: "Mike is already on this site on Mon 7.", here: true }]);
  });
  it("gives one problem for a public holiday", () => {
    const holidays = [{ date: "2026-12-07", name: "Test Day" }];
    expect(placeProblems([1, 2], 2, "2026-12-07", now, people, sites, holidays)).toEqual([{ text: 'Mon 7 is a public holiday: Test Day. To work on it, open "Settings".', here: false }]);
  });
  it("gives a problem for a person on leave, and one sentence for each person", () => {
    expect(placeProblems([2], 1, "2026-12-08", now, people, sites)).toEqual([{ text: "Tane is on leave on Tue 8.", here: false }]);
    expect(placeProblems([1, 2, 3], 2, "2026-12-07", now, people, sites).map((p) => p.text)).toEqual(["Josh is already on this site on Mon 7."]);
  });
});

describe("planner", () => {
  const days = [...weekDays("2026-12-07", SIX), ...weekDays("2026-12-14", SIX)];
  const job = (siteId: number, date: string) => ({ siteId, personId: 1, date });

  it("joins the days on one site into one bar, and stops a bar at the end of the week", () => {
    const mine = [job(1, "2026-12-11"), job(1, "2026-12-12"), job(1, "2026-12-14"), job(2, "2026-12-15")];
    expect(personBars(days, mine, { leaveFrom: "", leaveUntil: "" })).toEqual([
      { start: 0, span: 4, kind: "free", siteId: 0, onLeave: false },
      { start: 4, span: 2, kind: "site", siteId: 1, onLeave: false },
      { start: 6, span: 1, kind: "site", siteId: 1, onLeave: false },
      { start: 7, span: 1, kind: "site", siteId: 2, onLeave: false },
      { start: 8, span: 4, kind: "free", siteId: 0, onLeave: false },
    ]);
  });
  it("stops a bar at the end of a week of 7 days", () => {
    const week = [...weekDays("2026-12-07", ALL), ...weekDays("2026-12-14", ALL)];
    const bars = personBars(week, [job(1, "2026-12-12"), job(1, "2026-12-13"), job(1, "2026-12-14")], { leaveFrom: "", leaveUntil: "" });
    expect(bars.map((b) => [b.start, b.span, b.kind])).toEqual([[0, 5, "free"], [5, 2, "site"], [7, 1, "site"], [8, 6, "free"]]);
  });
  it("marks a job on a day of leave", () => {
    const mine = [job(1, "2026-12-07"), job(1, "2026-12-08"), job(1, "2026-12-09")];
    const bars = personBars(days.slice(0, 4), mine, { leaveFrom: "2026-12-08", leaveUntil: "2026-12-10" });
    expect(bars.map((b) => [b.span, b.kind, b.onLeave])).toEqual([[1, "site", false], [2, "site", true], [1, "leave", false]]);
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
  it("counts only work days", () => {
    expect(workDays("2026-12-11", 3, SIX)).toEqual(["2026-12-11", "2026-12-12", "2026-12-14"]);
    expect(workDays("2026-12-13", 1, SIX)).toEqual(["2026-12-14"]);
    expect(workDays("2026-12-11", 3, ALL)).toEqual(["2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(workDays("2026-12-11", 2, MON_TO_FRI)).toEqual(["2026-12-11", "2026-12-14"]);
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

describe("the colour of a person", () => {
  const ids = Array.from({ length: 200 }, (_, i) => i + 1);
  it("gives text that is easy to read on each colour", () => {
    for (const id of ids) {
      const { bg, ink } = personColor(id);
      expect(contrast(bg, ink), `person ${id}: ${ink} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("gives a different colour to each of 40 people, and the same colour to one person each time", () => {
    expect(new Set(ids.slice(0, 40).map((id) => personColor(id).bg)).size).toBe(40);
    expect(personColor(7)).toEqual(personColor(7));
  });
  it("knows the contrast of black and white", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  });
});

describe("the WhatsApp link", () => {
  it("makes a New Zealand number international", () => {
    expect(waNumber("021 555 0101")).toBe("64215550101");
    expect(waNumber("+64 21 555 0101")).toBe("64215550101");
    expect(waNumber("(021) 555-0101")).toBe("64215550101");
    expect(waNumber("+61 400 000 000")).toBe("61400000000");
  });
  it("refuses text that is not a mobile number", () => {
    expect(waNumber("")).toBe("");
    expect(waNumber("021 555")).toBe("");
    expect(waNumber("call Sam")).toBe("");
  });
  it("puts the number and the message in the address", () => {
    expect(waLink("Hi there", "64215550101")).toBe("https://wa.me/64215550101?text=Hi%20there");
    expect(waLink("Hi")).toBe("https://wa.me/?text=Hi");
  });
});

describe("public holidays", () => {
  const dates = (year: number) => nzHolidays(year).map((h) => `${h.date} ${h.name}`);
  it("gives the holidays of 2026 as Employment New Zealand lists them", () => {
    expect(dates(2026)).toEqual([
      "2026-01-01 New Year's Day", "2026-01-02 Day after New Year's Day", "2026-01-26 Auckland Anniversary Day", "2026-02-06 Waitangi Day",
      "2026-04-03 Good Friday", "2026-04-06 Easter Monday", "2026-04-25 Anzac Day", "2026-04-27 Anzac Day (moved)", "2026-06-01 King's Birthday",
      "2026-07-10 Matariki", "2026-10-26 Labour Day", "2026-12-25 Christmas Day", "2026-12-26 Boxing Day", "2026-12-28 Boxing Day (moved)",
    ]);
  });
  it("moves 2 holidays on a weekend to the Monday and the Tuesday", () => {
    // In 2027, Christmas Day is a Saturday and Boxing Day is a Sunday.
    expect(dates(2027).filter((d) => d.startsWith("2027-12"))).toEqual([
      "2027-12-25 Christmas Day", "2027-12-26 Boxing Day", "2027-12-27 Christmas Day (moved)", "2027-12-28 Boxing Day (moved)",
    ]);
    expect(dates(2027)).toContain("2027-02-01 Auckland Anniversary Day");
    expect(dates(2027)).toContain("2027-01-04 Day after New Year's Day (moved)");
    expect(dates(2027)).toContain("2027-03-26 Good Friday");
    expect(dates(2027)).toContain("2027-06-25 Matariki");
  });
  it("leaves out the holidays that the office works", () => {
    const week = weekDays("2026-12-21", SIX);
    expect(holidaysOn(week, []).map((h) => h.date)).toEqual(["2026-12-25", "2026-12-26"]);
    expect(holidaysOn(week, ["2026-12-26"]).map((h) => h.date)).toEqual(["2026-12-25"]);
  });
});

describe("the days that a site needs a crew", () => {
  it("counts the work days from the first day, and skips public holidays", () => {
    expect(activeDays({ firstDay: "2026-12-23", days: 4 }, SIX, [])).toEqual(["2026-12-23", "2026-12-24", "2026-12-29", "2026-12-30"]);
    expect(activeDays({ firstDay: "2026-12-23", days: 4 }, SIX, ["2026-12-26"])).toEqual(["2026-12-23", "2026-12-24", "2026-12-26", "2026-12-29"]);
  });
  it("gives no days for a site with no first day", () => {
    expect(activeDays({ firstDay: "", days: 5 }, SIX, [])).toEqual([]);
  });
});

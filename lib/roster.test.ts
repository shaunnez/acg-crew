import { describe, expect, it } from "vitest";
import { addDays, changesSince, findClashes, isIsoDate, mondayOf, nextWorkDay, parseDay, weekDays } from "./roster";

describe("dates", () => {
  it("finds the Monday of a week", () => {
    expect(mondayOf("2026-12-05")).toBe("2026-11-30"); // Saturday
    expect(mondayOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(mondayOf("2026-12-06")).toBe("2026-11-30"); // Sunday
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

describe("a day typed as text", () => {
  it("reads the format that the form shows", () => {
    expect(parseDay("Mon 7 Dec", "2026-12-05")).toBe("2026-12-07");
    expect(parseDay("14 jan", "2026-12-05")).toBe("2027-01-14");
    expect(parseDay("2026-12-09", "2026-12-05")).toBe("2026-12-09");
    expect(parseDay("soon", "2026-12-05")).toBe("");
  });
});

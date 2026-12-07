// Pure roster rules and date helpers. No database and no React here.

export type Assignment = { siteId: number; personId: number; date: string };
export type Clash = { personId: number; date: string; siteIds: number[] };
/** A person with no mobile number. It is safe to send this to a browser. An empty `leaveFrom` means that the leave started before now. */
export type Who = { id: number; name: string; leaveFrom: string; leaveUntil: string };

/** The name for each id, of people or of sites. */
export const namesById = (items: { id: number; name: string }[]) => new Map(items.map((x) => [x.id, x.name]));

/** True if the person is on leave on this date. */
export const isOnLeave = (p: Pick<Who, "leaveFrom" | "leaveUntil">, date: string) => date >= p.leaveFrom && date <= p.leaveUntil;

export const SITE_COLORS = [
  { dot: "#C2410C", tint: "#FFE4CC" },
  { dot: "#1D4ED8", tint: "#D3E5FF" },
  { dot: "#2F7D32", tint: "#DDF1D2" },
  { dot: "#6D28D9", tint: "#E9DDF7" },
  { dot: "#0F766E", tint: "#CFEDEA" },
  { dot: "#9D174D", tint: "#F9DCE8" },
];

/** The types of work that a new database starts with. The office changes the list on the page "Settings". */
export const WORK_TYPES = ["Grinding", "Polishing", "Bush hammering", "Floor prep", "Sealing", "Repairs"];
/** The value of the choice "Other" in the site form. Then the type of work is the text that the user typed. */
export const OTHER_WORK = "__other";

const INK = "#1a1c1e";
/** The brightness of a colour, from 0 (black) to 1 (white), as the contrast rule of WCAG defines it. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The contrast of 2 colours, from 1 to 21. Text is easy to read from 4.5. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
/**
 * The colour of a person on the week board: a background, and black or white for the text.
 * The colour comes from the id, so a person keeps the colour. People with ids that are near get colours that are far apart.
 */
export function personColor(id: number): { bg: string; ink: string } {
  const hue = (id * 137.508) % 360;
  // A light colour, then a dark colour. A colour in the middle is hard to read with black and with white.
  const [s, l] = id % 2 ? [0.7, 0.82] : [0.6, 0.3];
  const part = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  const bg = `#${part(0)}${part(8)}${part(4)}`;
  return { bg, ink: contrast(bg, INK) >= contrast(bg, "#ffffff") ? INK : "#ffffff" };
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const utc = (iso: string) => new Date(iso + "T00:00:00Z");

export function isIsoDate(value: unknown): value is string {
  // The second check refuses a date that does not exist, for example 2026-02-31.
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utc(value).getTime()) && utc(value).toISOString().slice(0, 10) === value;
}

export function addDays(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function mondayOf(iso: string): string {
  return addDays(iso, -((utc(iso).getUTCDay() + 6) % 7));
}

/**
 * The days of the week that have a roster. The office sets them on the page "Settings".
 * Each number is a day of `Date.getUTCDay`: 0 is Sunday and 6 is Saturday.
 */
export type WorkDays = number[];
/** Monday to Saturday. A new database starts with these days. */
export const DEFAULT_WORK_DAYS: WorkDays = [1, 2, 3, 4, 5, 6];
/** The 7 days in the order of a week, with the names: Monday first, Sunday last. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0].map((day) => ({ day, name: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day] }));

export const isWorkDay = (iso: string, work: WorkDays) => work.includes(utc(iso).getUTCDay());

/** The work days of the week that starts on the Monday `weekStart`. */
export function weekDays(weekStart: string, work: WorkDays): string[] {
  return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(weekStart, n)).filter((date) => isWorkDay(date, work));
}

/** The company is in Auckland. The server can be in a different time zone. */
export const TIME_ZONE = "Pacific/Auckland";

/** The calendar date in Auckland, as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The hour in Auckland, 0 to 23. */
export function hourOf(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-NZ", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(now));
}

/** "5:00 pm" in Auckland. */
export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-NZ", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });
}

/** The Monday of the week to show first. If this week has no work day from today, it is the next week. */
export function currentWeek(today: string, work: WorkDays): string {
  return mondayOf(nextWorkDay(addDays(today, -1), work));
}

/** "Mon 7" */
export function dayLabel(iso: string): string {
  const d = utc(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

/** "7 Dec" */
export function dateLabel(iso: string): string {
  return `${utc(iso).getUTCDate()} ${MONTHS[utc(iso).getUTCMonth()]}`;
}

/** "Mon 7 Dec" */
export function longLabel(iso: string): string {
  return `${dayName(iso)} ${dateLabel(iso)}`;
}

/** "Mon" */
export function dayName(iso: string): string {
  return DAYS[utc(iso).getUTCDay()];
}

/** The sites of each person on each day. */
function personDays(assignments: Assignment[]): Clash[] {
  const byKey = new Map<string, Clash>();
  for (const a of assignments) {
    const key = `${a.date}|${a.personId}`;
    const clash = byKey.get(key) ?? { personId: a.personId, date: a.date, siteIds: [] };
    clash.siteIds.push(a.siteId);
    byKey.set(key, clash);
  }
  return [...byKey.values()];
}

/** A person can split a day between 2 sites. More than that is too many. */
export const MAX_SITES_A_DAY = 2;

/** A person on more sites on the same day than `MAX_SITES_A_DAY`. */
export function findClashes(assignments: Assignment[]): Clash[] {
  return personDays(assignments).filter((c) => c.siteIds.length > MAX_SITES_A_DAY);
}

/** A person who is on a site on a day of leave. */
export function findLeaveClashes(assignments: Assignment[], people: Who[]): Clash[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  return personDays(assignments).filter((c) => {
    const person = byId.get(c.personId);
    return !!person && isOnLeave(person, c.date);
  });
}

/** The sentences for the warning strip: the first `max` clashes, then the number of the others. It gives "" if the roster has no clash. */
export function clashText(assignments: Assignment[], people: Who[], sites: { id: number; name: string }[], max = 2): string {
  const nameOf = namesById(people);
  const siteOf = namesById(sites);
  const where = (c: Clash) => c.siteIds.map((id) => siteOf.get(id)).join(" and ");
  const lines = [
    ...findClashes(assignments).map((c) => `${nameOf.get(c.personId)} is on ${where(c)} on ${dayLabel(c.date)}.`),
    ...findLeaveClashes(assignments, people).map((c) => `${nameOf.get(c.personId)} is on leave on ${dayLabel(c.date)}, but is on ${where(c)}.`),
  ];
  return lines.slice(0, max).join(" ") + (lines.length > max ? ` And ${lines.length - max} more.` : "");
}

/** A reason that a person cannot go on a site on a day. `here` is true if the person is on that site already. */
export type PlaceProblem = { text: string; here: boolean };

/**
 * The week board uses this before it puts people on a site and day. A day that is a public holiday gives one sentence.
 * Then it gives one sentence for each person who is on leave, is on this site already, or is on 2 sites already on that day.
 * A person on one other site can go: the person splits the day. It gives [] if all the people can go.
 */
export function placeProblems(
  personIds: number[], siteId: number, date: string, assignments: Assignment[], people: Who[], sites: { id: number; name: string }[], holidays: Holiday[] = [],
): PlaceProblem[] {
  const holiday = holidays.find((h) => h.date === date);
  if (holiday) return [{ text: `${dayLabel(date)} is a public holiday: ${holiday.name}. To work on it, open "Settings".`, here: false }];
  const siteOf = namesById(sites);
  return personIds.flatMap((id): PlaceProblem[] => {
    const person = people.find((p) => p.id === id);
    if (!person) return [];
    if (isOnLeave(person, date)) return [{ text: `${person.name} is on leave on ${dayLabel(date)}.`, here: false }];
    const on = assignments.filter((a) => a.personId === id && a.date === date).map((a) => a.siteId);
    if (on.includes(siteId)) return [{ text: `${person.name} is already on this site on ${dayLabel(date)}.`, here: true }];
    if (on.length < MAX_SITES_A_DAY) return [];
    return [{ text: `${person.name} is already on ${on.map((s) => siteOf.get(s)).join(" and ")} on ${dayLabel(date)}. A person can be on ${MAX_SITES_A_DAY} sites in a day.`, here: false }];
  });
}

/** The key used to compare a week with the week that was last sent. */
export const assignmentKey = (a: Assignment) => `${a.siteId}|${a.personId}|${a.date}`;

/** The first work day after `iso`. `work` must have one day or more. */
export function nextWorkDay(iso: string, work: WorkDays): string {
  const next = addDays(iso, 1);
  return isWorkDay(next, work) ? next : nextWorkDay(next, work);
}

/** The last work day before `iso`. */
export function previousWorkDay(iso: string, work: WorkDays): string {
  const before = addDays(iso, -1);
  return isWorkDay(before, work) ? before : previousWorkDay(before, work);
}

export type Change = { personId: number; date: string; from: number[]; to: number[] };

/** The people and days that differ from the week as it was last sent. `sent` holds assignment keys. */
export function changesSince(sent: string[], now: Assignment[]): Change[] {
  const byKey = new Map<string, Change>();
  const entry = (personId: number, date: string) => {
    const key = `${date}|${personId}`;
    if (!byKey.has(key)) byKey.set(key, { personId, date, from: [], to: [] });
    return byKey.get(key)!;
  };
  for (const key of sent) {
    const [siteId, personId, date] = key.split("|");
    entry(Number(personId), date).from.push(Number(siteId));
  }
  for (const a of now) entry(a.personId, a.date).to.push(a.siteId);
  return [...byKey.values()].filter((c) => [...c.from].sort().join() !== [...c.to].sort().join());
}

/** A short site name: the first 2 words. If that is longer than 12 letters, the first word. "Marina apartments" becomes "Marina". */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  const two = words.slice(0, 2).join(" ");
  return two.length > 12 ? words[0] : two;
}

export const mapLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
/**
 * A mobile number as a WhatsApp link needs it: only digits, with the country code first.
 * A number that starts with 0 is a New Zealand number. It gives "" if the text is not a mobile number.
 */
export function waNumber(mobile: string): string {
  const digits = mobile.replace(/[\s()-]/g, "");
  if (!/^\+?\d{8,15}$/.test(digits)) return "";
  return digits.startsWith("+") ? digits.slice(1) : digits.startsWith("0") ? `64${digits.slice(1)}` : digits;
}
/** The address that opens WhatsApp with the message already typed. With no number, the user picks the chat in WhatsApp. */
export const waLink = (text: string, number = "") => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** `onLeave` is true for a bar of kind "site" on days that the person is on leave. The office must take the person off or change the leave. */
export type Bar = { start: number; span: number; kind: "site" | "clash" | "leave" | "free"; siteId: number; onLeave: boolean };

/** One row of the planner: runs of days with the same status. A run stops at the end of a week. */
export function personBars(days: string[], mine: Assignment[], person: Pick<Who, "leaveFrom" | "leaveUntil">): Bar[] {
  const bars: Bar[] = [];
  days.forEach((date, i) => {
    const sites = mine.filter((a) => a.date === date).map((a) => a.siteId);
    const kind = sites.length > 1 ? "clash" : sites.length === 1 ? "site" : isOnLeave(person, date) ? "leave" : "free";
    const siteId = kind === "site" ? sites[0] : 0;
    const onLeave = kind === "site" && isOnLeave(person, date);
    const last = bars[bars.length - 1];
    const sameWeek = i > 0 && mondayOf(days[i - 1]) === mondayOf(date);
    if (last && sameWeek && last.kind === kind && last.siteId === siteId && last.onLeave === onLeave) last.span += 1;
    else bars.push({ start: i, span: 1, kind, siteId, onLeave });
  });
  return bars;
}

/** `count` work days, from `first`. If `first` is not a work day, the list starts on the next work day. */
export function workDays(first: string, count: number, work: WorkDays): string[] {
  const days = [isWorkDay(first, work) ? first : nextWorkDay(first, work)];
  while (days.length < count) days.push(nextWorkDay(days[days.length - 1], work));
  return days;
}

// ----- public holidays of New Zealand, with Auckland Anniversary Day -----
export type Holiday = { date: string; name: string };

/**
 * The date of Matariki is set by law for each year (Te Kāhui o Matariki Public Holiday Act 2022, Schedule 1).
 * Employment New Zealand confirms the dates for 2026 and 2027. Make sure that the other dates agree with the Act.
 */
const MATARIKI: Record<number, string> = {
  2022: "06-24", 2023: "07-14", 2024: "06-28", 2025: "06-20", 2026: "07-10", 2027: "06-25", 2028: "07-14", 2029: "07-06",
  2030: "06-21", 2031: "07-11", 2032: "07-02", 2033: "06-24", 2034: "07-07", 2035: "06-29", 2036: "07-18", 2037: "07-10",
  2038: "06-25", 2039: "07-15", 2040: "07-06", 2041: "07-19", 2042: "07-11", 2043: "07-03", 2044: "06-24", 2045: "07-07",
  2046: "06-29", 2047: "07-19", 2048: "07-03", 2049: "06-25", 2050: "07-15", 2051: "06-30", 2052: "06-21",
};

/** Easter Sunday, by the Gregorian rule ("Anonymous Gregorian algorithm"). */
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
const isWeekend = (iso: string) => [0, 6].includes(utc(iso).getUTCDay());
/** The first Monday on or after `iso`. */
const mondayFrom = (iso: string) => addDays(iso, (8 - utc(iso).getUTCDay()) % 7);

/**
 * The public holidays of one year. A holiday on a Saturday or a Sunday stays on that day, for people who work that day.
 * The law also gives the next free weekday as the day off for the other people, so that day is a holiday too: "(moved)".
 */
export function nzHolidays(year: number): Holiday[] {
  const list: Holiday[] = [];
  const add = (date: string, name: string) => list.push({ date, name });
  /** Holidays on days next to each other. A day on the weekend moves to the next weekday that has no holiday. */
  function withMoves(first: string, names: string[]) {
    let free = addDays(first, names.length);
    names.forEach((name, n) => {
      const date = addDays(first, n);
      add(date, name);
      if (!isWeekend(date)) return;
      while (isWeekend(free)) free = addDays(free, 1);
      add(free, `${name} (moved)`);
      free = addDays(free, 1);
    });
  }
  const easter = easterSunday(year);
  // Auckland Anniversary Day is the Monday that is nearest to 29 January.
  const jan29 = `${year}-01-29`;
  const toMonday = (8 - utc(jan29).getUTCDay()) % 7;
  withMoves(`${year}-01-01`, ["New Year's Day", "Day after New Year's Day"]);
  add(addDays(jan29, toMonday > 3 ? toMonday - 7 : toMonday), "Auckland Anniversary Day");
  withMoves(`${year}-02-06`, ["Waitangi Day"]);
  add(addDays(easter, -2), "Good Friday");
  add(addDays(easter, 1), "Easter Monday");
  withMoves(`${year}-04-25`, ["Anzac Day"]);
  add(mondayFrom(`${year}-06-01`), "King's Birthday");
  if (MATARIKI[year]) add(`${year}-${MATARIKI[year]}`, "Matariki");
  add(addDays(mondayFrom(`${year}-10-01`), 21), "Labour Day");
  withMoves(`${year}-12-25`, ["Christmas Day", "Boxing Day"]);
  return list.sort((x, y) => x.date.localeCompare(y.date));
}

/** The public holidays on these days. `worked` holds the holidays that the office chose to work. They are not in the list. */
export function holidaysOn(days: string[], worked: string[]): Holiday[] {
  const years = [...new Set(days.map((d) => Number(d.slice(0, 4))))];
  return years.flatMap(nzHolidays).filter((h) => days.includes(h.date) && !worked.includes(h.date));
}

/**
 * The days that a site needs a crew: "Days on site" work days from "First day". A public holiday that the office does not work
 * is not one of them. It gives [] for a site with no first day.
 */
export function activeDays(site: { firstDay: string; days: number }, work: WorkDays, worked: string[]): string[] {
  if (!isIsoDate(site.firstDay) || site.days < 1) return [];
  const days: string[] = [];
  for (let d = workDays(site.firstDay, 1, work)[0]; days.length < site.days; d = nextWorkDay(d, work)) {
    if (holidaysOn([d], worked).length === 0) days.push(d);
  }
  return days;
}

/** The start of the group message for a send. The crew link comes after it. With `day`, the group gets only that day. */
export const weekMessage = (week: string, day?: string) =>
  `Roster for ${day ? longLabel(day) : `the week of ${longLabel(week)}`}.\nTap for the latest version: `;

// ----- automatic messages. In WhatsApp, *word* shows as bold. -----
export const HOW_TO_REPLY = "Reply *1* to confirm. Reply *2* if you have a problem.";
export type JobSite = { name: string; address: string; startTime: string; work: string; note: string; withNames: string[] };

export function jobMessage(name: string, date: string, sites: JobSite[]): string {
  const blocks = sites.map((s) =>
    [
      `*${s.name}*`, s.address, `Start: *${s.startTime}*`, s.work && `Job: ${s.work}`,
      s.withNames.length > 0 && `With: ${s.withNames.join(", ")}`, s.note && `Note: ${s.note}`, s.address && mapLink(s.address),
    ].filter(Boolean).join("\n"),
  );
  return [`*${name}, your job for ${longLabel(date)}:*`, ...blocks, HOW_TO_REPLY].join("\n");
}

/** `before` holds the names of the sites that the person was told before. */
export function changeMessage(date: string, sites: JobSite[], before: string[]): string {
  const head = `*Change for ${longLabel(date)}:*`;
  if (sites.length === 0) return `${head}\nYou are not on a site now. You do not need to go to ${before.map(shortName).join(" or ")}.`;
  const left = before.filter((name) => !sites.some((s) => s.name === name)).map(shortName);
  return [
    head,
    `You are now on ${sites.map((s) => `*${s.name}*`).join(" and ")}${left.length > 0 ? `, not ${left.join(" or ")}` : ""}.`,
    ...sites.map((s) => [`Start: *${s.startTime}*`, s.withNames.length > 0 && `With: ${s.withNames.join(", ")}`].filter(Boolean).join("\n")),
    "Reply *1* to confirm.",
  ].join("\n");
}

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

export const WORK_TYPES = ["Grinding", "Polishing", "Bush hammering", "Floor prep", "Sealing", "Repairs"];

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

/** Monday to Saturday. */
export function weekDays(weekStart: string): string[] {
  return [0, 1, 2, 3, 4, 5].map((n) => addDays(weekStart, n));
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

/** The Monday of the week to show first. Sunday has no roster, so on Sunday it is the next week. */
export function currentWeek(today = todayIso()): string {
  return mondayOf(utc(today).getUTCDay() === 0 ? addDays(today, 1) : today);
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

/** A person on two or more sites on the same day. */
export function findClashes(assignments: Assignment[]): Clash[] {
  return personDays(assignments).filter((c) => c.siteIds.length > 1);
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

/** The key used to compare a week with the week that was last sent. */
export const assignmentKey = (a: Assignment) => `${a.siteId}|${a.personId}|${a.date}`;

/** The next day with a roster. It skips Sunday. */
export function nextWorkDay(iso: string): string {
  const next = addDays(iso, 1);
  return utc(next).getUTCDay() === 0 ? addDays(next, 1) : next;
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

export type Bar = { start: number; span: number; kind: "site" | "clash" | "leave" | "free"; siteId: number };

/** One row of the planner: runs of days with the same status. A run stops at the end of a week of 6 days. */
export function personBars(days: string[], mine: Assignment[], person: Pick<Who, "leaveFrom" | "leaveUntil">): Bar[] {
  const bars: Bar[] = [];
  days.forEach((date, i) => {
    const sites = mine.filter((a) => a.date === date).map((a) => a.siteId);
    const kind = sites.length > 1 ? "clash" : sites.length === 1 ? "site" : isOnLeave(person, date) ? "leave" : "free";
    const siteId = kind === "site" ? sites[0] : 0;
    const last = bars[bars.length - 1];
    if (last && i % 6 !== 0 && last.kind === kind && last.siteId === siteId) last.span += 1;
    else bars.push({ start: i, span: 1, kind, siteId });
  });
  return bars;
}

/** `count` days with a roster, from `first`. It skips Sunday. */
export function workDays(first: string, count: number): string[] {
  const days = [utc(first).getUTCDay() === 0 ? addDays(first, 1) : first];
  while (days.length < count) days.push(nextWorkDay(days[days.length - 1]));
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

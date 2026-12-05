// Pure roster rules and date helpers. No database and no React here.

export type Assignment = { siteId: number; personId: number; date: string };
export type Clash = { personId: number; date: string; siteIds: number[] };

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
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utc(value).getTime());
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

/** The local calendar date of the server, as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "Mon 7" */
export function dayLabel(iso: string): string {
  const d = utc(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

/** "Mon 7 Dec" */
export function longLabel(iso: string): string {
  return `${dayLabel(iso)} ${MONTHS[utc(iso).getUTCMonth()]}`;
}

/** Reads "Mon 7 Dec", "7 Dec" or "2026-12-07". Gives "" if it cannot read the text. */
export function parseDay(text: string, today = todayIso()): string {
  const clean = text.trim();
  if (isIsoDate(clean)) return clean;
  const found = /(\d{1,2})\s+([A-Za-z]{3})/.exec(clean);
  const month = found ? MONTHS.findIndex((m) => m.toLowerCase() === found[2].toLowerCase()) : -1;
  if (!found || month < 0) return "";
  const inYear = (year: number) => `${year}-${String(month + 1).padStart(2, "0")}-${found[1].padStart(2, "0")}`;
  const year = Number(today.slice(0, 4));
  // A date more than 6 months back is a date in the next year.
  return inYear(year) < addDays(today, -183) ? inYear(year + 1) : inYear(year);
}

/** "Mon" */
export function dayName(iso: string): string {
  return DAYS[utc(iso).getUTCDay()];
}

/** A person on two or more sites on the same day. */
export function findClashes(assignments: Assignment[]): Clash[] {
  const byKey = new Map<string, Clash>();
  for (const a of assignments) {
    const key = `${a.date}|${a.personId}`;
    const clash = byKey.get(key) ?? { personId: a.personId, date: a.date, siteIds: [] };
    clash.siteIds.push(a.siteId);
    byKey.set(key, clash);
  }
  return [...byKey.values()].filter((c) => c.siteIds.length > 1);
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

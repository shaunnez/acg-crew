import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomBytes, randomInt } from "node:crypto";
import { addDays, DEFAULT_WORK_DAYS, mondayOf, todayIso, WORK_TYPES } from "./roster";

export const newToken = () => randomBytes(16).toString("hex");

/** A random PIN of 4 digits that no person has. A removed person keeps the PIN. */
export function newPin(db: DatabaseSync): string {
  const used = new Set((db.prepare("SELECT pin FROM people").all() as { pin: string }[]).map((p) => p.pin));
  for (;;) {
    const pin = String(randomInt(10000)).padStart(4, "0");
    if (!used.has(pin)) return pin;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', work TEXT NOT NULL DEFAULT '',
  first_day TEXT NOT NULL DEFAULT '', days INTEGER NOT NULL DEFAULT 1, start_time TEXT NOT NULL DEFAULT '7:00 am',
  shift TEXT NOT NULL DEFAULT 'day', note TEXT NOT NULL DEFAULT '', color INTEGER NOT NULL DEFAULT 0,
  bring TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, mobile TEXT NOT NULL DEFAULT '', pin TEXT NOT NULL UNIQUE,
  leave_from TEXT NOT NULL DEFAULT '', leave_until TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS assignments (
  site_id INTEGER NOT NULL, person_id INTEGER NOT NULL, date TEXT NOT NULL, PRIMARY KEY (site_id, person_id, date));
-- Most queries ask for a week or for one person on one day.
CREATE INDEX IF NOT EXISTS assignments_by_date ON assignments (date, person_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, label TEXT NOT NULL, created_at TEXT NOT NULL);
-- person_id 0 is the group chat. Other values are the chat with that person. from_crew 1 is a reply from the person.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, channel TEXT NOT NULL, sent_at TEXT NOT NULL, body TEXT NOT NULL,
  picture BLOB, week TEXT NOT NULL DEFAULT '', snapshot TEXT NOT NULL DEFAULT '',
  person_id INTEGER NOT NULL DEFAULT 0, from_crew INTEGER NOT NULL DEFAULT 0);
-- The job that each person was last told for a day, and the reply. status: sent, confirmed, problem.
CREATE TABLE IF NOT EXISTS notices (
  person_id INTEGER NOT NULL, date TEXT NOT NULL, site_ids TEXT NOT NULL, status TEXT NOT NULL, PRIMARY KEY (person_id, date));
`;

/** Change this number when the tables change. */
const SCHEMA_VERSION = 4;

/** Fake data for local use. No real people and no real numbers. */
function seed(db: DatabaseSync) {
  const names = ["Mike", "Tane", "Josh", "Aroha", "Nikau", "Sam", "Liam", "Priya", "Ben", "Dave"];
  const week = mondayOf(todayIso());
  const addPerson = db.prepare("INSERT INTO people (name, mobile, pin, leave_until) VALUES (?, ?, ?, ?)");
  names.forEach((name, i) =>
    addPerson.run(name, name === "Sam" ? "" : `021 555 01${String(i + 1).padStart(2, "0")}`, newPin(db), name === "Nikau" ? addDays(week, 8) : ""),
  );
  const id = (name: string) => names.indexOf(name) + 1;

  const addSite = db.prepare(
    "INSERT INTO sites (name, address, work, first_day, days, start_time, shift, note, color, bring, contact) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );
  addSite.run("Dock St warehouse", "12 Dock St, Onehunga", "Grinding", week, 10, "7:00 am", "day", "Park at the rear gate.", 0, "Knee pads", "Ask for Pat");
  addSite.run("Marina apartments", "4 Marina Rise, Westhaven", "Polishing", week, 12, "7:30 am", "day", "Level 2. Use the goods lift.", 1, "Ear muffs", "Ask for Mere");
  addSite.run("Hill Rd school hall", "88 Hill Rd, Manurewa", "Floor prep", addDays(week, 2), 6, "6:30 am", "day", "Sign in at the school office.", 2, "Dust masks", "Ask for Lee");
  addSite.run("Kings Rd showroom", "210 Kings Rd, Mt Roskill", "Polishing", week, 12, "7:00 am", "day", "Use the side door.", 3, "Knee pads", "Ask for Sina");

  // One row for each site. One list of names for each day, Monday to Saturday.
  const plan: string[][][] = [
    [["Mike", "Tane", "Josh"], ["Mike", "Tane", "Josh"], ["Mike", "Tane"], ["Mike", "Tane"], ["Mike", "Tane"], []],
    [["Aroha", "Sam"], ["Aroha", "Sam"], ["Aroha", "Sam", "Josh"], ["Aroha", "Sam", "Josh"], ["Aroha", "Sam", "Tane"], ["Aroha", "Sam"]],
    [[], [], ["Liam", "Priya"], ["Liam", "Priya"], ["Liam", "Priya", "Josh"], []],
    [["Liam", "Priya", "Ben"], ["Liam", "Priya", "Ben"], ["Ben", "Dave"], ["Ben", "Dave"], ["Ben", "Dave"], ["Ben"]],
  ];
  const assign = db.prepare("INSERT INTO assignments VALUES (?, ?, ?)");
  for (const start of [week, addDays(week, 7)]) {
    plan.forEach((row, site) => row.forEach((people, day) => people.forEach((p) => assign.run(site + 1, id(p), addDays(start, day)))));
  }
}

export function openDb(path: string, options: { seed: boolean }): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  const hasTables = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'people'").get() !== undefined;
  if (hasTables && version !== SCHEMA_VERSION) {
    throw new Error(`The database file "${path}" is from a different version of the app. Stop the app, delete the file, and start the app again.`);
  }
  // A reader, for example a backup tool, must not make a write fail.
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  // Each setting gets its first value one time. A database from before a setting existed gets it here.
  const setDefault = db.prepare("INSERT OR IGNORE INTO settings VALUES (?, ?)");
  setDefault.run("crew_token", newToken());
  setDefault.run("office_token", newToken());
  setDefault.run("work_days", DEFAULT_WORK_DAYS.join(""));
  setDefault.run("work_types", WORK_TYPES.join("\n"));
  // The public holidays that the office chose to work, as dates with "," between them.
  setDefault.run("holidays_worked", "");
  // The order of the sites on the board, as site ids with "," between them. "" gives the order in which the sites were added.
  setDefault.run("site_order", "");
  // One time: the owner asked for Saturday and Sunday to be days off (December 2026). After that, the page "Settings" decides.
  if (setDefault.run("weekends_off", "done").changes === 1) db.prepare("UPDATE settings SET value = ? WHERE key = 'work_days'").run(DEFAULT_WORK_DAYS.join(""));
  const empty = (db.prepare("SELECT COUNT(*) AS n FROM people").get() as { n: number }).n === 0;
  if (options.seed && empty) seed(db);
  return db;
}

// One connection for the process. `globalThis` keeps it across hot reloads in development.
const holder = globalThis as { rosterDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  // Fake data is for development. In production, it is made only if ROSTER_SEED is 1.
  const seed = process.env.ROSTER_SEED ? process.env.ROSTER_SEED === "1" : process.env.NODE_ENV !== "production";
  holder.rosterDb ??= openDb(process.env.ROSTER_DB ?? "data/roster.db", { seed });
  return holder.rosterDb;
}

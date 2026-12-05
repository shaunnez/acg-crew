import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { getDb, newToken } from "./db";
import { addDays, assignmentKey, SITE_COLORS, type Assignment } from "./roster";

export type Site = {
  id: number; name: string; address: string; work: string; firstDay: string; days: number;
  startTime: string; shift: "day" | "night"; note: string; color: number;
  /** What the crew must bring, and who to ask for on site. */
  bring: string; contact: string;
};
export type SiteInput = { name: string } & Partial<Omit<Site, "id" | "name" | "color">>;
export type Person = { id: number; name: string; mobile: string; leaveUntil: string };
export type Crew = { id: number; memberIds: number[] };
export type Device = { id: number; token: string; label: string; createdAt: string };
export type Message = { id: number; channel: "whatsapp" | "sms"; sentAt: string; body: string; image: string };
/** What the crew link may see. It has no mobile numbers. */
export type CrewWeek = {
  weekStart: string;
  sites: Omit<Site, "firstDay" | "days">[];
  people: { id: number; name: string; leaveUntil: string }[];
  assignments: Assignment[];
  /** Keys of the week as it was last sent, or null if it was never sent. */
  lastSent: string[] | null;
};

const SITE_COLUMNS =
  "id, name, address, work, first_day AS firstDay, days, start_time AS startTime, shift, note, color, bring, contact";

export function makeStore(db: DatabaseSync) {
  // node:sqlite gives rows with no prototype. React needs plain objects to send them to the browser.
  const all = <T>(sql: string, ...params: SQLInputValue[]) => db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
  const run = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).run(...params);
  const setting = (key: string) => all<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)[0].value;

  function transaction<T>(work: () => T): T {
    db.exec("BEGIN");
    try {
      const result = work();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  const requireName = (name: string, what: string) => {
    const clean = name.trim();
    if (!clean) throw new Error(`Type a ${what} name.`);
    return clean;
  };

  const store = {
    // ----- access -----
    tokens: () => ({ crew: setting("crew_token"), office: setting("office_token") }),
    /** Makes new links. The old links and all signed-in devices stop. */
    rotateTokens() {
      return transaction(() => {
        run("UPDATE settings SET value = ? WHERE key = 'crew_token'", newToken());
        run("UPDATE settings SET value = ? WHERE key = 'office_token'", newToken());
        run("DELETE FROM devices");
        return store.tokens();
      });
    },
    /** True for the office link token and for a device that opened the office link. */
    canWrite(token: string | undefined): boolean {
      if (!token) return false;
      return token === setting("office_token") || all("SELECT 1 FROM devices WHERE token = ?", token).length > 0;
    },
    canRead: (token: string | undefined): boolean => !!token && (token === setting("crew_token") || store.canWrite(token)),
    addDevice(label: string): string {
      const token = newToken();
      run("INSERT INTO devices (token, label, created_at) VALUES (?, ?, ?)", token, label, new Date().toISOString());
      return token;
    },
    devices: () => all<Device>("SELECT id, token, label, created_at AS createdAt FROM devices ORDER BY id"),
    removeDevice: (id: number) => void run("DELETE FROM devices WHERE id = ?", id),

    // ----- sites -----
    sites: () => all<Site>(`SELECT ${SITE_COLUMNS} FROM sites WHERE archived = 0 ORDER BY id`),
    addSite(input: SiteInput): number {
      const count = all<{ n: number }>("SELECT COUNT(*) AS n FROM sites")[0].n;
      const id = Number(run("INSERT INTO sites (name, color) VALUES (?, ?)", requireName(input.name, "site"), count % SITE_COLORS.length).lastInsertRowid);
      store.updateSite(id, input);
      return id;
    },
    updateSite(id: number, input: SiteInput) {
      run(
        `UPDATE sites SET name = ?, address = coalesce(?, address), work = coalesce(?, work), first_day = coalesce(?, first_day),
         days = coalesce(?, days), start_time = coalesce(?, start_time), shift = coalesce(?, shift), note = coalesce(?, note),
         bring = coalesce(?, bring), contact = coalesce(?, contact) WHERE id = ?`,
        requireName(input.name, "site"), input.address ?? null, input.work ?? null, input.firstDay ?? null,
        input.days ?? null, input.startTime ?? null, input.shift ?? null, input.note ?? null, input.bring ?? null, input.contact ?? null, id,
      );
    },
    archiveSite: (id: number) => void run("UPDATE sites SET archived = 1 WHERE id = ?", id),

    // ----- people and crews -----
    people: () => all<Person>("SELECT id, name, mobile, leave_until AS leaveUntil FROM people WHERE archived = 0 ORDER BY id"),
    addPerson: (name: string, mobile = ""): number =>
      Number(run("INSERT INTO people (name, mobile) VALUES (?, ?)", requireName(name, "person"), mobile.trim()).lastInsertRowid),
    updatePerson(id: number, input: { name: string; mobile: string; leaveUntil: string }) {
      run("UPDATE people SET name = ?, mobile = ?, leave_until = ? WHERE id = ?", requireName(input.name, "person"), input.mobile.trim(), input.leaveUntil, id);
    },
    archivePerson: (id: number) => void run("UPDATE people SET archived = 1 WHERE id = ?", id),
    /** Crews with their active members. The first member is the leading hand. */
    crews(): Crew[] {
      const rows = all<{ crewId: number; personId: number }>(
        `SELECT m.crew_id AS crewId, m.person_id AS personId FROM crew_members m
         JOIN people p ON p.id = m.person_id AND p.archived = 0 ORDER BY m.crew_id, m.position`,
      );
      const crews = new Map<number, Crew>();
      for (const r of rows) crews.set(r.crewId, { id: r.crewId, memberIds: [...(crews.get(r.crewId)?.memberIds ?? []), r.personId] });
      return [...crews.values()];
    },
    addCrew(memberIds: number[]): number {
      if (memberIds.length < 2) throw new Error("Tick 2 or more people for a crew.");
      return transaction(() => {
        const id = Number(run("INSERT INTO crews DEFAULT VALUES").lastInsertRowid);
        memberIds.forEach((personId, position) => run("INSERT INTO crew_members VALUES (?, ?, ?)", id, personId, position));
        return id;
      });
    },

    // ----- the week -----
    assignments(weekStart: string): Assignment[] {
      return all<Assignment>(
        `SELECT a.site_id AS siteId, a.person_id AS personId, a.date FROM assignments a
         JOIN sites s ON s.id = a.site_id AND s.archived = 0 JOIN people p ON p.id = a.person_id AND p.archived = 0
         WHERE a.date BETWEEN ? AND ? ORDER BY a.date, a.site_id, a.person_id`,
        weekStart, addDays(weekStart, 5),
      );
    },
    assign: (siteId: number, personId: number, date: string) => void run("INSERT OR IGNORE INTO assignments VALUES (?, ?, ?)", siteId, personId, date),
    unassign: (siteId: number, personId: number, date: string) =>
      void run("DELETE FROM assignments WHERE site_id = ? AND person_id = ? AND date = ?", siteId, personId, date),
    /** Moves a crew: its people leave their other sites on that day and go to this site. */
    placeCrew(crewId: number, siteId: number, date: string) {
      const crew = store.crews().find((c) => c.id === crewId);
      if (!crew) throw new Error("That crew does not exist. Reload the page.");
      transaction(() => {
        for (const personId of crew.memberIds) {
          run("DELETE FROM assignments WHERE person_id = ? AND date = ?", personId, date);
          store.assign(siteId, personId, date);
        }
      });
    },
    /** Makes the people on one site and day equal to the given list. */
    setSiteDay(siteId: number, date: string, personIds: number[]) {
      transaction(() => {
        run("DELETE FROM assignments WHERE site_id = ? AND date = ?", siteId, date);
        for (const personId of personIds) store.assign(siteId, personId, date);
      });
    },
    /** Copies the week before `weekStart` into `weekStart`. It keeps what is there. */
    copyLastWeek(weekStart: string) {
      run(
        "INSERT OR IGNORE INTO assignments SELECT site_id, person_id, date(date, '+7 days') FROM assignments WHERE date BETWEEN ? AND ?",
        addDays(weekStart, -7), addDays(weekStart, -2),
      );
    },
    crewWeek(weekStart: string): CrewWeek {
      return {
        weekStart,
        sites: store.sites().map(({ id, name, address, work, startTime, shift, note, color, bring, contact }) => ({ id, name, address, work, startTime, shift, note, color, bring, contact })),
        people: store.people().map(({ id, name, leaveUntil }) => ({ id, name, leaveUntil })),
        assignments: store.assignments(weekStart),
        lastSent: store.lastSent(weekStart),
      };
    },

    // ----- mock messages -----
    /** Records a message in the fake chat. A WhatsApp message also records the week as it was sent. */
    send(channel: Message["channel"], body: string, image = "", week = "") {
      const snapshot = week ? JSON.stringify(store.assignments(week).map(assignmentKey)) : "";
      run("INSERT INTO messages (channel, sent_at, body, image, week, snapshot) VALUES (?, ?, ?, ?, ?, ?)", channel, new Date().toISOString(), body, image, week, snapshot);
    },
    messages: () => all<Message>("SELECT id, channel, sent_at AS sentAt, body, image FROM messages ORDER BY id"),
    lastSent(weekStart: string): string[] | null {
      const row = all<{ snapshot: string }>("SELECT snapshot FROM messages WHERE week = ? AND snapshot != '' ORDER BY id DESC LIMIT 1", weekStart)[0];
      return row ? (JSON.parse(row.snapshot) as string[]) : null;
    },
  };
  return store;
}

export type Store = ReturnType<typeof makeStore>;
export const store = () => makeStore(getDb());

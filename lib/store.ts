import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { getDb, newPin, newToken } from "./db";
import { addDays, assignmentKey, changeMessage, currentWeek, holidaysOn, HOW_TO_REPLY, isIsoDate, jobMessage, mondayOf, namesById, shortName, SITE_COLORS, todayIso, weekDays, type Assignment, type Holiday, type JobSite, type Who, type WorkDays } from "./roster";

export type Site = {
  id: number; name: string; address: string; work: string; firstDay: string; days: number;
  startTime: string; shift: "day" | "night"; note: string; color: number;
  /** What the crew must bring, and who to ask for on site. */
  bring: string; contact: string;
};
export type SiteInput = { name: string } & Partial<Omit<Site, "id" | "name" | "color">>;
/** `pin` is 4 digits. No other person has the same PIN. Only the office sees it. */
export type Person = Who & { mobile: string; pin: string };
/** A name or a PIN that the user must change: for example, the name is empty or a different person has the PIN. An action gives the message to the form. */
export class PersonError extends Error {}
export type Device = { id: number; token: string; label: string; createdAt: string };
/** `hasPicture` and `fromCrew` are 0 or 1. */
export type Message = { id: number; channel: "whatsapp" | "sms"; sentAt: string; body: string; hasPicture: number; fromCrew: number };
/** The job that a person was last told for a day, and the reply. */
export type Notice = { personId: number; date: string; siteIds: number[]; status: "sent" | "confirmed" | "problem" };
/** What the crew link may see. It has no mobile numbers. */
export type CrewWeek = {
  weekStart: string;
  /** The work days of the week. */
  days: string[];
  sites: Omit<Site, "firstDay" | "days">[];
  people: Who[];
  assignments: Assignment[];
  /** Keys of the week as it was last sent, or null if it was never sent. */
  lastSent: string[] | null;
  /** The public holidays of the week that the office does not work. */
  holidays: Holiday[];
};

const MESSAGE_COLUMNS = "id, channel, sent_at AS sentAt, body, picture IS NOT NULL AS hasPicture, from_crew AS fromCrew";
const SITE_COLUMNS =
  "id, name, address, work, first_day AS firstDay, days, start_time AS startTime, shift, note, color, bring, contact";

export function makeStore(db: DatabaseSync) {
  // node:sqlite gives rows with no prototype. React needs plain objects to send them to the browser.
  const all = <T>(sql: string, ...params: SQLInputValue[]) => db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
  const run = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).run(...params);
  const setting = (key: string) => all<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)[0].value;

  function transaction<T>(work: () => T): T {
    // A function in a transaction can call a different function that also uses one.
    if (db.isTransaction) return work();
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

  const notices = (where: string, ...params: SQLInputValue[]) =>
    all<{ personId: number; date: string; siteIds: string; status: Notice["status"] }>(
      `SELECT person_id AS personId, date, site_ids AS siteIds, status FROM notices WHERE ${where} ORDER BY date, person_id`, ...params,
    ).map((n): Notice => ({ ...n, siteIds: n.siteIds.split(",").filter(Boolean).map(Number) }));
  const setNotice = (personId: number, date: string, sites: { id: number }[]) =>
    run("INSERT OR REPLACE INTO notices VALUES (?, ?, ?, 'sent')", personId, date, sites.map((x) => x.id).join(","));
  /** Records a message in the fake chat with one person. */
  const tell = (personId: number, body: string, fromCrew = false) =>
    void run("INSERT INTO messages (channel, sent_at, body, person_id, from_crew) VALUES ('whatsapp', ?, ?, ?, ?)", new Date().toISOString(), body, personId, fromCrew ? 1 : 0);
  /** Each person, with the sites of that person on one day. */
  function jobsOn(date: string) {
    const onDay = store.assignments(mondayOf(date)).filter((a) => a.date === date);
    const people = store.people();
    const nameOf = namesById(people);
    const sites = store.sites();
    return people.map((person) => ({
      person,
      sites: onDay.filter((a) => a.personId === person.id).map((a): JobSite & { id: number } => {
        const { id, name, address, startTime, work, note } = sites.find((x) => x.id === a.siteId)!;
        return { id, name, address, startTime, work, note, withNames: onDay.filter((o) => o.siteId === id && o.personId !== person.id).map((o) => nameOf.get(o.personId)!) };
      }),
    }));
  }

  const requireName = (name: string, what: string) => {
    const clean = name.trim();
    if (!clean) throw new Error(`Type a ${what} name.`);
    return clean;
  };
  /** The active person who has this name, if any. Capital letters and spaces at the ends make no difference. */
  const sameName = (name: string, exceptId = 0) =>
    store.people().find((p) => p.id !== exceptId && p.name.trim().toLowerCase() === name.trim().toLowerCase());
  /** A name for a person: not empty, and no other active person has it. 2 people with one name break "Pick your name" on the crew link. */
  const personName = (name: string, exceptId = 0) => {
    const clean = name.trim();
    if (!clean) throw new PersonError("Type a name for the person.");
    const same = sameName(clean, exceptId);
    if (same) throw new PersonError(`There is a "${same.name}" already. Add a letter, for example "${same.name} T".`);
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
    /**
     * Puts words that the office chose at the end of the crew link, for example "acg-crew". The old crew link stops.
     * The words are 4 to 40 small letters and numbers, with "-" between words. It gives `false` and changes nothing for other text.
     */
    setCrewWords(words: string): boolean {
      const clean = words.trim().toLowerCase();
      // The crew link must not open the office.
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(clean) || clean.length < 4 || clean.length > 40 || store.canWrite(clean)) return false;
      run("UPDATE settings SET value = ? WHERE key = 'crew_token'", clean);
      return true;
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
    /** Removes a device. It also makes a new office link, or the removed device can open the old link again. Other devices stay signed in. */
    removeDevice(id: number) {
      transaction(() => {
        run("DELETE FROM devices WHERE id = ?", id);
        run("UPDATE settings SET value = ? WHERE key = 'office_token'", newToken());
      });
    },

    // ----- work days -----
    /** The days of the week that have a roster. Each number is a day of `Date.getUTCDay`: 0 is Sunday. */
    workDays: (): WorkDays => [...setting("work_days")].map(Number),
    /** The Monday of the week to show first. */
    currentWeek: (today = todayIso()) => currentWeek(today, store.workDays()),
    /** A day that leaves the list keeps its people in the data. They do not show. They show again if the day comes back. */
    setWorkDays(days: WorkDays) {
      const clean = [0, 1, 2, 3, 4, 5, 6].filter((day) => days.includes(day));
      if (clean.length === 0) throw new Error("Tick one work day or more.");
      run("UPDATE settings SET value = ? WHERE key = 'work_days'", clean.join(""));
    },

    // ----- types of work -----
    /** The types of work that the site form shows as buttons, in the order of the office. */
    workTypes: (): string[] => setting("work_types").split("\n").filter(Boolean),
    /** Saves the list of types. It drops empty text and a type that is in the list 2 times. A site keeps its type if the type leaves the list. */
    setWorkTypes(types: string[]) {
      const clean: string[] = [];
      for (const type of types.map((t) => t.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean)) {
        if (!clean.some((c) => c.toLowerCase() === type.toLowerCase())) clean.push(type);
      }
      run("UPDATE settings SET value = ? WHERE key = 'work_types'", clean.slice(0, 30).join("\n"));
    },

    // ----- public holidays -----
    /** The public holidays that the office chose to work. */
    holidaysWorked: (): string[] => setting("holidays_worked").split(",").filter(Boolean),
    /** Saves the public holidays that the office works. All other public holidays are days off. */
    setHolidaysWorked: (dates: string[]) => void run("UPDATE settings SET value = ? WHERE key = 'holidays_worked'", [...new Set(dates.filter(isIsoDate))].sort().join(",")),
    /** The public holidays on these days that the office does not work. */
    holidays: (days: string[]): Holiday[] => holidaysOn(days, store.holidaysWorked()),

    // ----- sites -----
    /** The sites in the order that the office chose on the board. A site that is not in that order goes last. */
    sites(): Site[] {
      const order = setting("site_order").split(",").map(Number);
      const place = (id: number) => (order.includes(id) ? order.indexOf(id) : order.length);
      return all<Site>(`SELECT ${SITE_COLUMNS} FROM sites WHERE archived = 0 ORDER BY id`).sort((a, b) => place(a.id) - place(b.id));
    },
    /** Saves the order of the sites, as a list of site ids. */
    setSiteOrder: (ids: number[]) => void run("UPDATE settings SET value = ? WHERE key = 'site_order'", ids.join(",")),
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
    archivedSites: () => all<Site>(`SELECT ${SITE_COLUMNS} FROM sites WHERE archived = 1 ORDER BY name`),
    /** Puts an archived site back. Its people are on it again on the days that they had. */
    restoreSite: (id: number) => void run("UPDATE sites SET archived = 0 WHERE id = ?", id),

    // ----- people -----
    /** The id of the person who has this PIN, or 0. A removed person gives 0. */
    personOfPin: (pin: string): number => all<{ id: number }>("SELECT id FROM people WHERE pin = ? AND archived = 0", pin)[0]?.id ?? 0,
    people: () => all<Person>("SELECT id, name, mobile, pin, leave_from AS leaveFrom, leave_until AS leaveUntil FROM people WHERE archived = 0 ORDER BY id"),
    /** The people with no mobile numbers and no PINs. The boards and the crew link use this. */
    who: (): Who[] => store.people().map(({ id, name, leaveFrom, leaveUntil }) => ({ id, name, leaveFrom, leaveUntil })),
    /** A new person gets a random PIN. */
    addPerson: (name: string, mobile = ""): number =>
      Number(run("INSERT INTO people (name, mobile, pin) VALUES (?, ?, ?)", personName(name), mobile.trim(), newPin(db)).lastInsertRowid),
    /** With no `pin`, the person keeps the PIN. */
    updatePerson(id: number, input: { name: string; mobile: string; pin?: string }) {
      const name = personName(input.name, id);
      const pin = input.pin?.trim();
      if (pin !== undefined) {
        if (!/^\d{4}$/.test(pin)) throw new PersonError("Type a PIN of 4 digits, for example 4821.");
        // A removed person keeps the PIN, so that PIN is also not free.
        if (all("SELECT 1 FROM people WHERE pin = ? AND id <> ?", pin, id).length > 0) throw new PersonError(`A different person has the PIN ${pin}. Type a different PIN.`);
        run("UPDATE people SET pin = ? WHERE id = ?", pin, id);
      }
      run("UPDATE people SET name = ?, mobile = ? WHERE id = ?", name, input.mobile.trim(), id);
    },
    archivePerson: (id: number) => void run("UPDATE people SET archived = 1 WHERE id = ?", id),
    /** The people who were removed. The People page can put them back. */
    archivedPeople: () => all<{ id: number; name: string }>("SELECT id, name FROM people WHERE archived = 1 ORDER BY id"),
    /** Puts a removed person back on the team. The person comes back on the sites of before. */
    restorePerson(id: number) {
      const name = store.archivedPeople().find((p) => p.id === id)?.name;
      const same = name && sameName(name);
      if (same) throw new PersonError(`There is a "${same.name}" on the team now. Change that name first, for example to "${same.name} T".`);
      run("UPDATE people SET archived = 0 WHERE id = ?", id);
    },
    /** Leave from one date to one date. An empty `until` ends the leave. An empty `from` means that the leave started before now. */
    setLeave: (id: number, from: string, until: string) => void run("UPDATE people SET leave_from = ?, leave_until = ? WHERE id = ?", until ? from : "", until, id),

    // ----- the week -----
    /** The assignments of `weeks` weeks, from the Monday `weekStart`. It gives only the work days. In SQLite, `%w` is 0 for Sunday. */
    assignments(weekStart: string, weeks = 1): Assignment[] {
      return all<Assignment>(
        `SELECT a.site_id AS siteId, a.person_id AS personId, a.date FROM assignments a
         JOIN sites s ON s.id = a.site_id AND s.archived = 0 JOIN people p ON p.id = a.person_id AND p.archived = 0
         WHERE a.date BETWEEN ? AND ? AND instr(?, strftime('%w', a.date)) > 0 ORDER BY a.date, a.site_id, a.person_id`,
        weekStart, addDays(weekStart, weeks * 7 - 1), setting("work_days"),
      );
    },
    assign: (siteId: number, personId: number, date: string) => void run("INSERT OR IGNORE INTO assignments VALUES (?, ?, ?)", siteId, personId, date),
    unassign: (siteId: number, personId: number, date: string) =>
      void run("DELETE FROM assignments WHERE site_id = ? AND person_id = ? AND date = ?", siteId, personId, date),
    /** Puts one person on a site for these days. The person leaves all other sites on these days. Site 0 takes the person off. */
    setPersonDays(personId: number, siteId: number, dates: string[]) {
      // A different device can archive the site while this board is open.
      if (siteId > 0 && !store.sites().some((x) => x.id === siteId)) throw new Error("That site does not exist now. Reload the page.");
      transaction(() => {
        for (const date of dates) {
          run("DELETE FROM assignments WHERE person_id = ? AND date = ?", personId, date);
          if (siteId > 0) store.assign(siteId, personId, date);
        }
      });
    },
    /** Each person gets the jobs of the other person on these days. */
    swapDays(personA: number, personB: number, dates: string[]) {
      transaction(() => {
        for (const date of dates) {
          // Person 0 does not exist. It holds the jobs of person A for a moment.
          run("UPDATE assignments SET person_id = 0 WHERE person_id = ? AND date = ?", personA, date);
          run("UPDATE assignments SET person_id = ? WHERE person_id = ? AND date = ?", personA, personB, date);
          run("UPDATE assignments SET person_id = ? WHERE person_id = 0 AND date = ?", personB, date);
        }
      });
    },
    /**
     * Moves one person from one site and day to a different site and day. A different site on the new day stays: the person splits that day.
     * If the new site does not exist now, nothing changes.
     */
    movePerson(personId: number, from: { siteId: number; date: string }, to: { siteId: number; date: string }) {
      transaction(() => {
        store.unassign(from.siteId, personId, from.date);
        store.addPersonDays(personId, to.siteId, [to.date]);
      });
    },
    /** Puts one person on a site for these days. Other sites on these days stay. */
    addPersonDays(personId: number, siteId: number, dates: string[]) {
      // A different device can archive the site while this board is open.
      if (!store.sites().some((x) => x.id === siteId)) throw new Error("That site does not exist now. Reload the page.");
      transaction(() => dates.forEach((date) => store.assign(siteId, personId, date)));
    },
    /**
     * Changes the people on one site and day from the list `before` to the list `after`.
     * It applies only the difference. A different device can change the same site and day, so the other people stay as they are.
     */
    setSiteDay(siteId: number, date: string, before: number[], after: number[]) {
      transaction(() => {
        for (const personId of before) if (!after.includes(personId)) store.unassign(siteId, personId, date);
        for (const personId of after) if (!before.includes(personId)) store.assign(siteId, personId, date);
      });
    },
    /**
     * Copies the week before `weekStart` into `weekStart`. It keeps what is there. It gives the number of new places.
     * Archived sites, archived people, days that are not work days, and public holidays of the new week are not copied.
     */
    copyLastWeek(weekStart: string): number {
      const holidays = store.holidays(weekDays(weekStart, store.workDays())).map((h) => h.date);
      return Number(run(
        `INSERT OR IGNORE INTO assignments SELECT a.site_id, a.person_id, date(a.date, '+7 days') FROM assignments a
         JOIN sites s ON s.id = a.site_id AND s.archived = 0 JOIN people p ON p.id = a.person_id AND p.archived = 0
         WHERE a.date BETWEEN ? AND ? AND instr(?, strftime('%w', a.date)) > 0 AND date(a.date, '+7 days') NOT IN (SELECT value FROM json_each(?))`,
        addDays(weekStart, -7), addDays(weekStart, -1), setting("work_days"), JSON.stringify(holidays),
      ).changes);
    },
    /**
     * For each site that has people: the number of days with people, to `today` (`done`) and after it (`ahead`).
     * `personDays` counts each person on each day. It counts only the work days. The page "Days on site" uses this.
     */
    siteDays: (today: string) =>
      all<{ siteId: number; done: number; ahead: number; personDays: number }>(
        `SELECT a.site_id AS siteId, COUNT(DISTINCT CASE WHEN a.date <= ? THEN a.date END) AS done,
         COUNT(DISTINCT CASE WHEN a.date > ? THEN a.date END) AS ahead, COUNT(*) AS personDays
         FROM assignments a JOIN people p ON p.id = a.person_id AND p.archived = 0
         WHERE instr(?, strftime('%w', a.date)) > 0 GROUP BY a.site_id`,
        today, today, setting("work_days"),
      ),
    crewWeek(weekStart: string): CrewWeek {
      const days = weekDays(weekStart, store.workDays());
      return {
        weekStart,
        days,
        holidays: store.holidays(days),
        sites: store.sites().map(({ id, name, address, work, startTime, shift, note, color, bring, contact }) => ({ id, name, address, work, startTime, shift, note, color, bring, contact })),
        people: store.who(),
        assignments: store.assignments(weekStart),
        lastSent: store.lastSent(weekStart),
      };
    },

    // ----- mock messages -----
    /**
     * Records a message in the fake group chat. With `week`, it also records the week as it was sent.
     * With `day`, the group got only that day. Then the record is the week as it was last sent, with that day replaced.
     * If the week was not sent before, a send of one day records no week.
     */
    send(channel: Message["channel"], body: string, extra: { picture?: Uint8Array; week?: string; day?: string } = {}) {
      let keys = extra.week ? store.assignments(extra.week).map(assignmentKey) : null;
      if (keys && extra.week && extra.day) {
        const ofDay = (key: string) => key.endsWith(`|${extra.day}`);
        const before = store.lastSent(extra.week);
        keys = before && [...before.filter((key) => !ofDay(key)), ...keys.filter(ofDay)];
      }
      const snapshot = keys ? JSON.stringify(keys) : "";
      run(
        "INSERT INTO messages (channel, sent_at, body, picture, week, snapshot) VALUES (?, ?, ?, ?, ?, ?)",
        channel, new Date().toISOString(), body, extra.picture ?? null, extra.week ?? "", snapshot,
      );
    },
    /** The fake group chat. */
    messages: () => all<Message>(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE person_id = 0 ORDER BY id`),
    /** The picture of a message, as it was made at the time of the send. */
    picture: (messageId: number) => all<{ picture: Uint8Array | null }>("SELECT picture FROM messages WHERE id = ?", messageId)[0]?.picture ?? null,
    lastSent(weekStart: string): string[] | null {
      const row = all<{ snapshot: string }>("SELECT snapshot FROM messages WHERE week = ? AND snapshot != '' ORDER BY id DESC LIMIT 1", weekStart)[0];
      if (!row) return null;
      // An archived site or person is not in the week now. So it must not be in the week as it was sent, or it shows as a change with no name.
      const sites = new Set(store.sites().map((x) => x.id));
      const people = new Set(store.people().map((x) => x.id));
      return (JSON.parse(row.snapshot) as string[]).filter((key) => {
        const [siteId, personId] = key.split("|").map(Number);
        return sites.has(siteId) && people.has(personId);
      });
    },

    // ----- automatic messages (mock) -----
    /** The fake WhatsApp chat with one person. */
    chat: (personId: number) => all<Message>(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE person_id = ? ORDER BY id`, personId),
    notices: (date: string) => notices("date = ?", date),
    /** The newest day that has job messages, or "". */
    lastNoticeDay: () => all<{ date: string | null }>("SELECT MAX(date) AS date FROM notices")[0].date ?? "",
    /**
     * Sends the job for `date` to each person who is on a site and has a mobile number.
     * A person who confirmed or reported a problem gets no second message. It gives the number of messages.
     */
    sendJobs(date: string): number {
      return transaction(() => {
        const told = new Map(store.notices(date).map((n) => [n.personId, n]));
        let count = 0;
        for (const { person, sites } of jobsOn(date)) {
          const status = told.get(person.id)?.status ?? "sent";
          if (sites.length === 0 || !person.mobile || status !== "sent") continue;
          setNotice(person.id, date, sites);
          tell(person.id, jobMessage(person.name, date, sites));
          count += 1;
        }
        return count;
      });
    },
    /** Call this after a change to the roster. On a day that has job messages, it tells the people whose job changed. */
    syncNotices(today: string) {
      const dates = all<{ date: string }>("SELECT DISTINCT date FROM notices WHERE date >= ?", today).map((r) => r.date);
      if (dates.length === 0) return;
      const siteName = namesById(all<{ id: number; name: string }>("SELECT id, name FROM sites"));
      transaction(() => {
        for (const date of dates) {
          const told = new Map(store.notices(date).map((n) => [n.personId, n]));
          for (const { person, sites } of jobsOn(date)) {
            const before = told.get(person.id);
            const same = before ? before.siteIds.join() === sites.map((x) => x.id).join() : sites.length === 0;
            if (same || !person.mobile) continue;
            setNotice(person.id, date, sites);
            const names = (before?.siteIds ?? []).map((id) => siteName.get(id) ?? "");
            tell(person.id, names.length > 0 ? changeMessage(date, sites, names) : jobMessage(person.name, date, sites));
          }
        }
      });
    },
    /** Mock: a reply from the phone of this person. "1" confirms the next job. "2" reports a problem. */
    reply(personId: number, text: string, today: string) {
      const person = store.people().find((p) => p.id === personId);
      if (!person) throw new Error("That person does not exist. Reload the page.");
      transaction(() => {
        tell(personId, text, true);
        const answer = text.trim();
        if (answer !== "1" && answer !== "2") return tell(personId, HOW_TO_REPLY);
        const open = notices("person_id = ? AND date >= ? AND status = 'sent' AND site_ids != ''", personId, today)[0];
        if (!open) return tell(personId, "You have no job to confirm now.");
        run("UPDATE notices SET status = ? WHERE person_id = ? AND date = ?", answer === "1" ? "confirmed" : "problem", personId, open.date);
        const where = jobsOn(open.date).find((j) => j.person.id === personId)!.sites.map((x) => shortName(x.name)).join(" and ");
        tell(personId, answer === "1" ? `Thanks ${person.name}. You are confirmed for ${where}.` : `Thanks ${person.name}. The office will call you about ${where}.`);
      });
    },
  };
  return store;
}

export type Store = ReturnType<typeof makeStore>;
export const store = () => makeStore(getDb());

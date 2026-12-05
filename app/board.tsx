"use client";

import { Link } from "./link";
import { useRouter } from "next/navigation";
import { Fragment, useState, useTransition } from "react";
import { clashText, dayLabel, findClashes, isOnLeave, longLabel, namesById, SITE_COLORS, type Assignment, type Who } from "@/lib/roster";
import type { Crew, Site } from "@/lib/store";
import { addCrew, placeCrew, setPersonDays, takeOff } from "./actions";

export type BoardData = {
  days: string[];
  /** The day that is selected when the board opens. */
  initialDay: string;
  sites: Site[];
  people: Who[];
  crews: Crew[];
  assignments: Assignment[];
};
/** The result of "Copy last week". */
export type Note = { ok: boolean; text: string };
/** `personId` is 0 for a crew chip. */
type Chip = { key: string; label: string; personId: number; look: "normal" | "hit" | "dim" | "clash" | "crew" };

export function Board({ days, initialDay, sites, people, crews, assignments, note }: BoardData & { note?: Note }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"names" | "crews">("names");
  /** The crew or the person that is picked: "c" or "p", then the id. "" if nothing is picked. */
  const [picked, setPicked] = useState("");
  /** The index of the selected day in `days`. The number stays correct when the week changes. */
  const [dayAt, setDayAt] = useState(Math.max(0, days.indexOf(initialDay)));
  const day = days[dayAt];
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  /** The name chip that is selected, as "site|date|person", or "". */
  const [chosen, setChosen] = useState("");
  /** The cell that a drag is above, as "site|date", or "". */
  const [over, setOver] = useState("");
  const [busy, startTransition] = useTransition();

  const nameOf = namesById(people);
  const crewLabel = (c: Crew) => `${nameOf.get(c.memberIds[0])}'s crew`;
  const q = query.trim().toLowerCase();
  const hits = (personId: number) => q !== "" && (nameOf.get(personId) ?? "").toLowerCase().includes(q);
  const inClash = new Set(findClashes(assignments).map((c) => `${c.date}|${c.personId}`));
  const leaveOn = (personId: number, date: string) => people.some((p) => p.id === personId && isOnLeave(p, date));
  const onDay = (date: string) => assignments.filter((a) => a.date === date);

  function chipsFor(siteId: number, date: string): Chip[] {
    let left = onDay(date).filter((a) => a.siteId === siteId).map((a) => a.personId);
    const chips: Chip[] = [];
    if (mode === "crews") {
      for (const c of crews) {
        if (!c.memberIds.every((m) => left.includes(m))) continue;
        left = left.filter((m) => !c.memberIds.includes(m));
        // A crew chip hides the names. So it shows the sign if one of its people has a clash or is on leave.
        const clash = c.memberIds.some((m) => inClash.has(`${date}|${m}`) || leaveOn(m, date));
        chips.push({ key: `c${c.id}`, personId: 0, label: `${crewLabel(c)} · ${c.memberIds.length}${clash ? " !" : ""}`, look: c.memberIds.some(hits) ? "hit" : clash ? "clash" : q ? "dim" : "crew" });
      }
    }
    for (const personId of left) {
      const clash = inClash.has(`${date}|${personId}`);
      const leave = leaveOn(personId, date);
      // A clash stays amber while a search is active.
      chips.push({ key: `p${personId}`, personId, label: `${nameOf.get(personId)}${leave ? " · on leave" : ""}${clash ? " !" : ""}`, look: hits(personId) ? "hit" : clash || leave ? "clash" : q ? "dim" : "normal" });
    }
    return chips;
  }

  const cells = sites.map((site) => days.map((date) => chipsFor(site.id, date)));
  const found = cells.flat(2).filter((c) => c.look === "hit").length;

  /** Runs an action. Then the result of "Copy last week" goes off the page, because it is not about this action. */
  function act(work: () => Promise<unknown>) {
    startTransition(async () => {
      await work();
      if (note) router.replace(`/?week=${days[0]}`);
    });
  }
  /** Puts a crew or a person on a site and day. `what` is "c" or "p", then the id. */
  function put(what: string, siteId: number, date: string) {
    setPicked("");
    const id = Number(what.slice(1));
    if (what[0] === "c" && crews.some((c) => c.id === id)) act(() => placeCrew(id, siteId, date));
    if (what[0] === "p" && nameOf.has(id)) act(() => setPersonDays(id, siteId, [date]));
  }
  /** The props that let the user drag a button to a cell, or pick it with a click. */
  const pickProps = (key: string) => ({
    "aria-pressed": picked === key,
    draggable: true,
    onDragStart: (e: React.DragEvent) => e.dataTransfer.setData("text/plain", key),
    onClick: () => setPicked(picked === key ? "" : key),
  });
  const pickedCrew = crews.find((c) => `c${c.id}` === picked);
  const pickedLabel = pickedCrew ? crewLabel(pickedCrew) : picked[0] === "p" ? nameOf.get(Number(picked.slice(1))) : undefined;
  // A cell must cancel "dragenter" and "dragover" to accept a drop. With only "dragover", a fast drop is lost.
  const dragOver = (e: React.DragEvent, cell: string) => { e.preventDefault(); setOver(cell); };

  const busyToday = new Set(onDay(day).map((a) => a.personId));
  const offSite = people.filter((p) => !busyToday.has(p.id));
  const warning = clashText(assignments, people, sites);

  return (
    <main className={`page${busy ? " busy" : ""}`}>
      {note && <div className={`strip ${note.ok ? "ok" : "warn"}`} role="status">{note.text}</div>}
      {warning ? (
        <div className="strip warn"><strong>Clash:</strong><span>{warning} To fix it, move a crew or take a person off.</span></div>
      ) : (
        <div className="strip ok">No clashes this week.</div>
      )}

      <div className="toolbar">
        <label htmlFor="find" className="sr-only">Find a person</label>
        <input id="find" type="search" placeholder="Find a person" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className={`btn${mode === "names" ? " primary" : ""}`} aria-pressed={mode === "names"} onClick={() => setMode("names")}>Show names</button>
        <button className={`btn${mode === "crews" ? " primary" : ""}`} aria-pressed={mode === "crews"} onClick={() => setMode("crews")}>Show crews</button>
        <span className="muted small">
          {q === "" ? "Type a name. The board highlights that person on each day." : found > 0 ? `Found in ${found} places this week.` : "No person has that name."}
        </span>
      </div>

      {sites.length === 0 ? (
        <div className="tray"><span>No sites yet.</span><Link href={`/sites?week=${days[0]}`}>Add a site</Link></div>
      ) : (
        <div className="grid-scroll">
          <div className="grid" style={{ "--days": days.length } as React.CSSProperties}>
            <div className="grid-row grid-head">
              <div className="corner">Site</div>
              {days.map((date, at) => (
                <button key={date} className={`day-head${at === dayAt ? " active" : ""}`} aria-pressed={at === dayAt} onClick={() => setDayAt(at)}>{dayLabel(date)}</button>
              ))}
            </div>
            {sites.map((site, row) => (
              <div key={site.id} className="grid-row sites">
                <div className="site-head">
                  <div className="name">
                    <span className="dot" style={{ background: SITE_COLORS[site.color].dot }} />
                    {/* The name opens the site, to change it or archive it. */}
                    <Link href={`/sites?edit=${site.id}&week=${days[0]}`}>{site.name}</Link>
                  </div>
                  <div className="job">{[site.work, site.startTime, site.shift === "night" && "Night shift"].filter(Boolean).join(" · ")}</div>
                </div>
                {days.map((date, col) => {
                  const chips = cells[row][col];
                  const cell = `${site.id}|${date}`;
                  return (
                    <div
                      key={date}
                      className={`cell${chips.length === 0 ? " empty" : ""}${over === cell ? " over" : ""}`}
                      style={chips.length > 0 ? { background: SITE_COLORS[site.color].tint } : undefined}
                      onDragEnter={(e) => dragOver(e, cell)}
                      onDragOver={(e) => dragOver(e, cell)}
                      // The drag can go to a chip in this cell. Then it is not out of the cell.
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === cell ? "" : now)); }}
                      onDrop={(e) => { e.preventDefault(); setOver(""); put(e.dataTransfer.getData("text/plain"), site.id, date); }}
                    >
                      {chips.map((chip) => {
                        if (chip.personId === 0) return <span key={chip.key} className={`chip ${chip.look}`}>{chip.label}</span>;
                        const id = `${cell}|${chip.personId}`;
                        return (
                          <Fragment key={chip.key}>
                            <button className={`chip ${chip.look}${chosen === id ? " chosen" : ""}`} aria-pressed={chosen === id} onClick={() => setChosen(chosen === id ? "" : id)}>{chip.label}</button>
                            {chosen === id && (
                              <button className="put off" onClick={() => { setChosen(""); act(() => takeOff(site.id, chip.personId, date)); }}>
                                Take {nameOf.get(chip.personId)} off
                              </button>
                            )}
                          </Fragment>
                        );
                      })}
                      {pickedLabel && <button className="put" aria-label={`Put here: ${site.name}, ${dayLabel(date)}`} onClick={() => put(picked, site.id, date)}>Put here</button>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="tray">
        <span className="title">Crews:</span>
        {crews.map((c) => (
          <button key={c.id} className={`pick${picked === `c${c.id}` ? " on" : ""}`} {...pickProps(`c${c.id}`)}>
            {crewLabel(c)} · {c.memberIds.map((m) => nameOf.get(m)).join(", ")}
          </button>
        ))}
        <button className="btn" onClick={() => { setAdding(!adding); setTicked([]); }}>New crew</button>
        <span className="hint">
          {pickedLabel ? `${pickedLabel} is picked. Press "Put here" on a site and day.`
            : crews.length === 0 ? 'No crews yet. A crew is a group of people that you move together. Press "New crew" and tick the people.'
            : 'Drag a crew or a person to a site and day. Or click one, then press "Put here". To take a person off a site, click the name there.'}
        </span>
        {adding && (
          <div className="new-crew">
            <span className="title">Tick the people in the new crew:</span>
            {people.map((p) => (
              <label key={p.id} className="check">
                <input type="checkbox" checked={ticked.includes(p.id)} onChange={() => setTicked(ticked.includes(p.id) ? ticked.filter((x) => x !== p.id) : [...ticked, p.id])} />
                <span>{p.name}</span>
              </label>
            ))}
            <button
              className="btn primary"
              disabled={ticked.length < 2}
              onClick={() => { setAdding(false); act(() => addCrew(ticked)); }}
            >Save crew</button>
            <span className="hint">{ticked.length < 2 ? "Tick 2 or more people." : `New crew: ${ticked.map((t) => nameOf.get(t)).join(", ")}.`}</span>
          </div>
        )}
      </div>

      <div className="tray">
        <span className="title">Not on a site, {dayLabel(day)}:</span>
        {offSite.filter((p) => !isOnLeave(p, day)).map((p) => (
          <button key={p.id} className={`chip plain${picked === `p${p.id}` ? " chosen" : ""}`} {...pickProps(`p${p.id}`)}>{p.name}</button>
        ))}
        {offSite.filter((p) => isOnLeave(p, day)).map((p) => <span key={p.id} className="chip leave">{p.name} · on leave to {longLabel(p.leaveUntil)}</span>)}
        {people.length === 0 && <><span>No people yet.</span><Link href="/people">Add a person</Link></>}
        <span className="hint">Sample names and sites.</span>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { Fragment, useState, useTransition } from "react";
import { dayLabel, dayName, findClashes, SITE_COLORS, type Assignment } from "@/lib/roster";
import type { Crew, Site } from "@/lib/store";
import { addCrew, placeCrew, takeOff } from "./actions";

export type BoardData = {
  days: string[];
  /** The day that is selected when the board opens. */
  initialDay: string;
  sites: Site[];
  people: { id: number; name: string; leaveUntil: string }[];
  crews: Crew[];
  assignments: Assignment[];
};
/** `personId` is 0 for a crew chip. */
type Chip = { key: string; label: string; personId: number; look: "normal" | "hit" | "dim" | "clash" | "crew" };

export function Board({ days, initialDay, sites, people, crews, assignments }: BoardData) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"names" | "crews">("names");
  /** The id of the crew that is picked, or 0. */
  const [picked, setPicked] = useState(0);
  const [day, setDay] = useState(initialDay);
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  /** The name chip that is selected, as "site|date|person", or "". */
  const [chosen, setChosen] = useState("");
  const [busy, startTransition] = useTransition();

  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const siteOf = new Map(sites.map((s) => [s.id, s.name]));
  const crewLabel = (c: Crew) => `${nameOf.get(c.memberIds[0])}'s crew`;
  const q = query.trim().toLowerCase();
  const hits = (personId: number) => q !== "" && (nameOf.get(personId) ?? "").toLowerCase().includes(q);
  const clashes = findClashes(assignments);
  const inClash = new Set(clashes.map((c) => `${c.date}|${c.personId}`));
  const onDay = (date: string) => assignments.filter((a) => a.date === date);

  function chipsFor(siteId: number, date: string): Chip[] {
    let left = onDay(date).filter((a) => a.siteId === siteId).map((a) => a.personId);
    const chips: Chip[] = [];
    if (mode === "crews") {
      for (const c of crews) {
        if (!c.memberIds.every((m) => left.includes(m))) continue;
        left = left.filter((m) => !c.memberIds.includes(m));
        chips.push({ key: `c${c.id}`, personId: 0, label: `${crewLabel(c)} · ${c.memberIds.length}`, look: c.memberIds.some(hits) ? "hit" : q ? "dim" : "crew" });
      }
    }
    for (const personId of left) {
      const clash = inClash.has(`${date}|${personId}`);
      chips.push({ key: `p${personId}`, personId, label: `${nameOf.get(personId)}${clash ? " !" : ""}`, look: hits(personId) ? "hit" : q ? "dim" : clash ? "clash" : "normal" });
    }
    return chips;
  }

  const cells = sites.map((site) => days.map((date) => chipsFor(site.id, date)));
  const found = cells.flat(2).filter((c) => c.look === "hit").length;

  function put(crewId: number, siteId: number, date: string) {
    setPicked(0);
    startTransition(() => placeCrew(crewId, siteId, date));
  }
  function drop(e: React.DragEvent, siteId: number, date: string) {
    e.preventDefault();
    const crewId = Number(e.dataTransfer.getData("text/plain"));
    if (crews.some((c) => c.id === crewId)) put(crewId, siteId, date);
  }
  const pickedCrew = crews.find((c) => c.id === picked);

  const busyToday = new Set(onDay(day).map((a) => a.personId));
  const onLeave = people.filter((p) => p.leaveUntil >= day);
  const free = people.filter((p) => !busyToday.has(p.id) && p.leaveUntil < day);

  const clashText = clashes.slice(0, 2)
    .map((c) => `${nameOf.get(c.personId)} is on ${c.siteIds.map((id) => siteOf.get(id)).join(" and ")} on ${dayLabel(c.date)}.`).join(" ")
    + (clashes.length > 2 ? ` And ${clashes.length - 2} more.` : "");

  return (
    <main className={`page${busy ? " busy" : ""}`}>
      {clashes.length > 0 ? (
        <div className="strip warn"><strong>Clash:</strong><span>{clashText} Move a crew to fix it.</span></div>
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

      <div className="grid-scroll">
        <div className="grid">
          <div className="grid-row grid-head">
            <div className="corner">Site</div>
            {days.map((date) => (
              <button key={date} className={`day-head${date === day ? " active" : ""}`} aria-pressed={date === day} onClick={() => setDay(date)}>{dayLabel(date)}</button>
            ))}
          </div>
          {sites.map((site, row) => (
            <div key={site.id} className="grid-row sites">
              <div className="site-head">
                <div className="name">
                  <span className="dot" style={{ background: SITE_COLORS[site.color].dot }} />
                  {/* The name opens the site, to change it or archive it. */}
                  <Link href={`/sites?edit=${site.id}`}>{site.name}</Link>
                </div>
                <div className="job">{[site.work, site.startTime].filter(Boolean).join(" · ")}</div>
              </div>
              {days.map((date, col) => {
                const chips = cells[row][col];
                return (
                  <div
                    key={date}
                    className={`cell${chips.length === 0 ? " empty" : ""}`}
                    style={chips.length > 0 ? { background: SITE_COLORS[site.color].tint } : undefined}
                    // A cell must cancel both events to accept a drop. With only "dragover", a fast drop is lost.
                    onDragEnter={(e) => e.preventDefault()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, site.id, date)}
                  >
                    {chips.map((chip) => {
                      if (chip.personId === 0) return <span key={chip.key} className={`chip ${chip.look}`}>{chip.label}</span>;
                      const id = `${site.id}|${date}|${chip.personId}`;
                      return (
                        <Fragment key={chip.key}>
                          <button className={`chip ${chip.look}${chosen === id ? " chosen" : ""}`} aria-pressed={chosen === id} onClick={() => setChosen(chosen === id ? "" : id)}>{chip.label}</button>
                          {chosen === id && (
                            <button className="put off" onClick={() => { setChosen(""); startTransition(() => takeOff(site.id, chip.personId, date)); }}>
                              Take {nameOf.get(chip.personId)} off
                            </button>
                          )}
                        </Fragment>
                      );
                    })}
                    {picked > 0 && <button className="put" onClick={() => put(picked, site.id, date)}>Put here</button>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="tray">
        <span className="title">Crews:</span>
        {crews.map((c) => (
          <button
            key={c.id}
            className={`pick${picked === c.id ? " on" : ""}`}
            aria-pressed={picked === c.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(c.id))}
            onClick={() => setPicked(picked === c.id ? 0 : c.id)}
          >
            {crewLabel(c)} · {c.memberIds.map((m) => nameOf.get(m)).join(", ")}
          </button>
        ))}
        <button className="btn" onClick={() => { setAdding(!adding); setTicked([]); }}>New crew</button>
        <span className="hint">
          {pickedCrew ? `${crewLabel(pickedCrew)} is picked. Press "Put here" on a site and day.` : 'Drag a crew to a site and day. Or click a crew, then press "Put here". To take one person off, click the name.'}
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
              onClick={() => { setAdding(false); startTransition(() => addCrew(ticked)); }}
            >Save crew</button>
            <span className="hint">{ticked.length < 2 ? "Tick 2 or more people." : `New crew: ${ticked.map((t) => nameOf.get(t)).join(", ")}.`}</span>
          </div>
        )}
      </div>

      <div className="tray">
        <span className="title">Not on a site, {dayLabel(day)}:</span>
        {free.map((p) => <span key={p.id} className="chip plain">{p.name}</span>)}
        {onLeave.map((p) => <span key={p.id} className="chip leave">{p.name} · on leave to {dayName(p.leaveUntil)}</span>)}
        <span className="hint">Sample names and sites.</span>
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addDays, dayName, longLabel, mondayOf } from "@/lib/roster";
import type { Site } from "@/lib/store";
import { saveSiteDay } from "./actions";
import type { BoardData } from "./board";

type SheetProps = Pick<BoardData, "people" | "crews" | "sites" | "assignments"> & { site: Site; day: string };

/** The crew for one site and day. The parent gives it a key, so it starts from the saved crew each time. */
function Sheet({ site, day, people, crews, sites, assignments }: SheetProps) {
  const onDay = assignments.filter((a) => a.date === day);
  const here = onDay.filter((a) => a.siteId === site.id).map((a) => a.personId);
  const [ticked, setTicked] = useState(here);
  const [note, setNote] = useState(site.note);
  const [busy, startTransition] = useTransition();

  const leaders = new Set(crews.map((c) => c.memberIds[0]));
  const otherSite = (personId: number) => sites.find((s) => s.id === onDay.find((a) => a.personId === personId && a.siteId !== site.id)?.siteId);
  const onLeave = (leaveUntil: string) => leaveUntil >= day;
  // Order: on this site, then free, then on a different site, then on leave.
  const rank = (p: { id: number; leaveUntil: string }) => (here.includes(p.id) ? 0 : onLeave(p.leaveUntil) ? 3 : otherSite(p.id) ? 2 : 1);
  const list = [...people].sort((a, b) => rank(a) - rank(b));

  return (
    <section className={`sheet${busy ? " busy" : ""}`}>
      <h2>Crew for {site.name}</h2>
      <div className="muted" style={{ marginBottom: 6 }}>{[longLabel(day), site.startTime && `${site.startTime} start`].filter(Boolean).join(" · ")}</div>
      <div className="sheet-list">
      {list.map((p) => {
        const other = otherSite(p.id);
        if (onLeave(p.leaveUntil) && !here.includes(p.id)) {
          return (
            <label key={p.id} className="check off">
              <input type="checkbox" disabled /><span className="who">{p.name}</span>
              <span className="small" style={{ fontWeight: 700, fontSize: 12 }}>On leave to {dayName(p.leaveUntil)}</span>
            </label>
          );
        }
        return (
          <label key={p.id} className="check">
            <input type="checkbox" checked={ticked.includes(p.id)} onChange={() => setTicked(ticked.includes(p.id) ? ticked.filter((x) => x !== p.id) : [...ticked, p.id])} />
            <span className="who">{p.name}</span>
            {other ? <span className="badge warn">On {other.name}</span>
              : !here.includes(p.id) ? <span className="badge free">Free</span>
              : leaders.has(p.id) ? <span className="muted">Leading hand</span> : null}
          </label>
        );
      })}
      </div>
      <label htmlFor="note" className="label" style={{ marginTop: 8 }}>Note for the crew</label>
      <input id="note" className="input" style={{ height: 44, fontSize: 14 }} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn primary big" style={{ marginTop: 10 }} disabled={busy} onClick={() => startTransition(() => saveSiteDay(site.id, day, ticked, note))}>
        Save and notify {ticked.length} {ticked.length === 1 ? "person" : "people"}
      </button>
    </section>
  );
}

/** The design "Manager · Assign crew": one day, the sites, and the crew for the site that is picked. */
export function PhoneBoard({ days, initialDay, sites, people, crews, assignments }: BoardData) {
  const [day, setDay] = useState(initialDay);
  const [siteId, setSiteId] = useState(0);

  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const namesOn = (id: number) => assignments.filter((a) => a.date === day && a.siteId === id).map((a) => nameOf.get(a.personId));
  // A site shows from its first day, or when it has people on this day.
  const shown = sites.filter((s) => s.firstDay <= day || namesOn(s.id).length > 0);
  const site = shown.find((s) => s.id === siteId) ?? shown[0];
  const at = days.indexOf(day);
  // The day before Monday is Saturday. The day after Saturday is Monday.
  const link = (to: string) => `/?week=${mondayOf(to)}&day=${to}`;

  return (
    <main className="phone fixed">
      <div className="day-switch">
        {at > 0
          ? <button className="btn icon" aria-label="Previous day" onClick={() => setDay(days[at - 1])}>&lsaquo;</button>
          : <Link className="btn icon" aria-label="Previous day" href={link(addDays(day, -2))}>&lsaquo;</Link>}
        <h1>{longLabel(day)}</h1>
        {at < days.length - 1
          ? <button className="btn icon" aria-label="Next day" onClick={() => setDay(days[at + 1])}>&rsaquo;</button>
          : <Link className="btn icon" aria-label="Next day" href={link(addDays(day, 2))}>&rsaquo;</Link>}
      </div>
      <div className="site-list">
        {shown.map((s) => (
          <button key={s.id} className={`site-pick${s.id === site.id ? " active" : ""}`} aria-pressed={s.id === site.id} onClick={() => setSiteId(s.id)}>
            <span><span className="name">{s.name}</span><br /><span className="muted">{namesOn(s.id).join(", ") || "Nobody yet"}</span></span>
            <span className="count">{namesOn(s.id).length}</span>
          </button>
        ))}
        {shown.length === 0 && <div className="muted">No site has work on this day. Add a site on a computer.</div>}
      </div>
      {site && (
        <Sheet key={`${site.id}|${day}|${namesOn(site.id).join()}|${site.note}`} site={site} day={day} people={people} crews={crews} sites={sites} assignments={assignments} />
      )}
    </main>
  );
}

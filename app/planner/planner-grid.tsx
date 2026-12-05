"use client";

import { useState, useTransition } from "react";
import { dayLabel, longLabel, personBars, shortName, SITE_COLORS, type Assignment, type Bar, type Who } from "@/lib/roster";
import { setPersonDays, swapDays } from "../actions";

type Props = {
  /** The work days of 2 weeks. */
  days: string[];
  people: Who[];
  sites: { id: number; name: string; color: number }[];
  assignments: Assignment[];
};
/** The width of the name column, with the gap after it. The CSS has the same numbers. */
const NAME_WIDTH = 74;
const LABEL = { clash: "2 sites", leave: "Leave", free: "Free" };

/** The design "Office 2 · Two weeks by person": one row for each person, one bar for each job. */
export function PlannerGrid({ days, people, sites, assignments }: Props) {
  /** The bar that is selected: the person and the first day of the bar. */
  const [picked, setPicked] = useState<{ personId: number; start: number } | null>(null);
  const [busy, startTransition] = useTransition();

  const siteOf = new Map(sites.map((s) => [s.id, s]));
  const rows = people.map((p) => ({ p, bars: personBars(days, assignments.filter((a) => a.personId === p.id), p) }));
  const jobBar = (personId: number, start: number) => rows.find((r) => r.p.id === personId)?.bars.find((b) => b.start === start && b.kind === "site");
  const daysOf = (bar: Bar) => days.slice(bar.start, bar.start + bar.span);

  /** Makes the bar end on the day with the index `end`. */
  function resize(personId: number, bar: Bar, end: number) {
    const last = bar.start + bar.span - 1;
    if (end > last) startTransition(() => setPersonDays(personId, bar.siteId, days.slice(last + 1, end + 1)));
    else if (end >= bar.start && end < last) startTransition(() => setPersonDays(personId, 0, days.slice(end + 1, last + 1)));
  }
  function drop(e: React.DragEvent<HTMLDivElement>, personId: number) {
    e.preventDefault();
    const [kind, from, start] = e.dataTransfer.getData("text/plain").split("|");
    const bar = jobBar(Number(from), Number(start));
    if (!bar) return;
    if (kind === "move" && Number(from) !== personId) startTransition(() => swapDays(Number(from), personId, daysOf(bar)));
    if (kind === "end" && Number(from) === personId) {
      // The day under the pointer: the row has the name column, then one column for each day.
      const box = e.currentTarget.getBoundingClientRect();
      const end = Math.floor(((e.clientX - box.left - NAME_WIDTH) / (box.width - NAME_WIDTH)) * days.length);
      resize(personId, bar, Math.min(days.length - 1, end));
    }
  }

  const pickedBar = picked && jobBar(picked.personId, picked.start);
  const pickedLast = pickedBar ? pickedBar.start + pickedBar.span - 1 : 0;

  return (
    <>
      <div className="legend">
        {sites.map((s) => <span key={s.id}><span className="dot" style={{ background: SITE_COLORS[s.color].dot }} />{s.name}</span>)}
      </div>
      <div className="grid-scroll">
        <div className={`plan-grid${busy ? " busy" : ""}`} style={{ "--days": days.length } as React.CSSProperties}>
          <div className="plan-row head">
            <div />
            {days.map((d) => <div key={d}>{dayLabel(d)}</div>)}
          </div>
          {rows.map(({ p, bars }) => (
            // A row must cancel both events to accept a drop.
            <div key={p.id} className="plan-row" onDragEnter={(e) => e.preventDefault()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, p.id)}>
              <div className="who">{p.name}</div>
              {bars.map((bar) => {
                const span = { gridColumn: `span ${bar.span}` };
                if (bar.kind !== "site") return <div key={bar.start} className={`plan-bar ${bar.kind}`} style={span}>{LABEL[bar.kind]}</div>;
                const site = siteOf.get(bar.siteId);
                const on = picked?.personId === p.id && picked.start === bar.start;
                const pick = () => setPicked(on ? null : { personId: p.id, start: bar.start });
                return (
                  <div
                    key={bar.start}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={`${p.name}, ${site?.name}, ${longLabel(days[bar.start])} to ${longLabel(days[bar.start + bar.span - 1])}${bar.onLeave ? ", on leave" : ""}`}
                    // A job on a day of leave is amber, as on the week board. A click gives the button to take the person off.
                    className={`plan-bar${bar.onLeave ? " on-leave" : ""}${on ? " on" : ""}`}
                    style={{ ...span, background: site && !bar.onLeave ? SITE_COLORS[site.color].tint : undefined }}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", `move|${p.id}|${bar.start}`)}
                    onClick={pick}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}
                  >
                    {bar.onLeave && "Leave · "}{site && shortName(site.name)}
                    <span
                      className="grip"
                      draggable
                      // The bar is also a drag source. Without this, the bar replaces the data of the end.
                      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", `end|${p.id}|${bar.start}`); }}
                    />
                  </div>
                );
              })}
            </div>
          ))}
          {rows.length === 0 && <div className="muted">No people yet. Add people on the &quot;People&quot; page.</div>}
        </div>
      </div>
      {picked && pickedBar ? (
        <div className="tray plan-tools">
          <span className="title">
            {people.find((p) => p.id === picked.personId)?.name} · {siteOf.get(pickedBar.siteId)?.name} · {longLabel(days[pickedBar.start])}
            {pickedBar.span > 1 && ` to ${longLabel(days[pickedLast])}`}
          </span>
          <button className="btn" disabled={busy || pickedLast >= days.length - 1} onClick={() => resize(picked.personId, pickedBar, pickedLast + 1)}>1 day longer</button>
          <button className="btn" disabled={busy || pickedBar.span === 1} onClick={() => resize(picked.personId, pickedBar, pickedLast - 1)}>1 day shorter</button>
          <button className="btn danger" disabled={busy} onClick={() => { setPicked(null); startTransition(() => setPersonDays(picked.personId, 0, daysOf(pickedBar))); }}>
            Take off {pickedBar.span === 1 ? "this day" : "these days"}
          </button>
          <button className="btn" onClick={() => setPicked(null)}>Close</button>
        </div>
      ) : (
        <div className="muted small">
          Drag the end of a bar to make a job longer. Drag a bar to another person to swap. Or click a bar to change it. Sample names and sites.
        </div>
      )}
    </>
  );
}

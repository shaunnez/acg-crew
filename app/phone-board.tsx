"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addDays, isOnLeave, longLabel, mondayOf, type Who } from "@/lib/roster";
import type { Site } from "@/lib/store";
import { saveSiteDay } from "./actions";
import type { BoardData } from "./board";

/** The changes to one site that are not saved. `ticks` holds only the people that the user changed. `note` is set only if the user changed it. */
type Draft = { ticks: Record<number, boolean>; note?: string };
type SheetProps = Pick<BoardData, "people" | "crews" | "sites" | "assignments"> & { site: Site; day: string; draft?: Draft; onDraft: (draft?: Draft) => void };

/** One site and day as the user sees it: the saved crew `here` and the saved note, with the changes that are not saved. */
function withDraft(site: Site, here: number[], people: Who[], draft: Draft = { ticks: {} }) {
  const ticked = people.filter((p) => draft.ticks[p.id] ?? here.includes(p.id)).map((p) => p.id);
  const note = draft.note ?? site.note;
  const noteChanged = note.trim() !== site.note;
  return { ticked, note, noteChanged, changed: noteChanged || ticked.length !== here.length || ticked.some((id) => !here.includes(id)) };
}
/** "Tane", "Tane and Josh", "Tane, Josh and Sam". */
const nameList = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

/** The crew for one site and day. The parent holds the changes that are not saved, so they stay when the user looks at a different site. */
function Sheet({ site, day, people, crews, sites, assignments, draft, onDraft }: SheetProps) {
  const onDay = assignments.filter((a) => a.date === day);
  const here = onDay.filter((a) => a.siteId === site.id).map((a) => a.personId);
  const { ticked, note, noteChanged, changed } = withDraft(site, here, people, draft);
  /** "" before a save, "saved" after a good save, or the text of an error. */
  const [result, setResult] = useState("");
  const [busy, startTransition] = useTransition();

  const leaders = new Set(crews.map((c) => c.memberIds[0]));
  const otherSite = (personId: number) => sites.find((s) => s.id === onDay.find((a) => a.personId === personId && a.siteId !== site.id)?.siteId);
  const onLeave = (p: Who) => isOnLeave(p, day);
  // Order: on this site, then free, then on a different site, then on leave.
  const rank = (p: Who) => (here.includes(p.id) ? 0 : onLeave(p) ? 3 : otherSite(p.id) ? 2 : 1);
  const list = [...people].sort((a, b) => rank(a) - rank(b));
  // The people that are ticked here and are also on a different site on this day, for each of those sites.
  const clashes = sites
    .map((s) => ({ site: s.name, names: people.filter((p) => ticked.includes(p.id) && otherSite(p.id) === s).map((p) => p.name) }))
    .filter((c) => c.names.length > 0);

  const change = (next: Draft) => {
    setResult("");
    onDraft(next);
  };
  const save = () =>
    startTransition(async () => {
      let text: string;
      try {
        // The server gets the crew that this phone showed and the crew that is ticked. It applies only the difference.
        text = (await saveSiteDay(site.id, day, here, ticked, noteChanged ? note : null))?.error ?? "saved";
      } catch (error) {
        // The phone has no connection, or the server failed. The ticks stay, so the user can try again.
        console.error(error);
        text = "Not saved. Make sure that the phone has a connection. Then press Save again.";
      }
      // In a transition, these changes show at the same moment as the new crew from the server.
      startTransition(() => {
        if (text === "saved") onDraft(undefined);
        setResult(text);
      });
    });

  return (
    <section className={`sheet${busy ? " busy" : ""}`}>
      <h2>Crew for {site.name}</h2>
      <div className="muted" style={{ marginBottom: 6 }}>{[longLabel(day), site.startTime && `${site.startTime} start`].filter(Boolean).join(" · ")}</div>
      <div className="sheet-list">
      {list.map((p) => {
        const other = otherSite(p.id);
        if (onLeave(p) && !here.includes(p.id)) {
          return (
            <label key={p.id} className="check off">
              <input type="checkbox" disabled /><span className="who">{p.name}</span>
              <span className="badge">On leave to {longLabel(p.leaveUntil)}</span>
            </label>
          );
        }
        return (
          <label key={p.id} className="check">
            <input type="checkbox" checked={ticked.includes(p.id)} onChange={() => change({ ...draft, ticks: { ...draft?.ticks, [p.id]: !ticked.includes(p.id) } })} />
            <span className="who">{p.name}</span>
            {other ? <span className="badge warn">On {other.name}</span>
              : !here.includes(p.id) ? <span className="badge free">Free</span>
              : leaders.has(p.id) ? <span className="muted">Leading hand</span> : null}
          </label>
        );
      })}
      </div>
      <label htmlFor="note" className="label" style={{ marginTop: 8 }}>Note for the crew</label>
      <input id="note" className="input" style={{ height: 44 }} value={note} onChange={(e) => change({ ticks: {}, ...draft, note: e.target.value })} />
      {/* The messages and the save button stay at the bottom of the screen while the page scrolls. */}
      <div className="sheet-foot">
        {clashes.length > 0 && (
          <div className="strip warn">{clashes.map((c) => `${nameList(c.names)} ${c.names.length === 1 ? "is" : "are"} also on ${c.site} on this day.`).join(" ")}</div>
        )}
        {result === "saved" ? <div className="strip ok" role="status">Saved. The group has the message.</div>
          : result ? <div className="form-error" role="alert">{result}</div> : null}
        {/* With no change, a press must not post a second message to the group. */}
        <button className="btn primary big" disabled={busy || !changed} onClick={save}>
          Save and notify {ticked.length} {ticked.length === 1 ? "person" : "people"}
        </button>
      </div>
    </section>
  );
}

/** The design "Manager · Assign crew": one day, the sites, and the crew for the site that is picked. */
export function PhoneBoard({ days, initialDay: day, sites, people, crews, assignments }: BoardData) {
  const [siteId, setSiteId] = useState(0);
  /** The changes that are not saved, for each site id. The page makes a new board for each day, so a change of day drops them. */
  const [drafts, setDrafts] = useState<Record<number, Draft | undefined>>({});

  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const crewOn = (id: number) => assignments.filter((a) => a.date === day && a.siteId === id).map((a) => a.personId);
  const namesOn = (id: number) => crewOn(id).map((personId) => nameOf.get(personId));
  // A site shows from its first day, or when it has people on this day.
  const shown = sites.filter((s) => s.firstDay <= day || crewOn(s.id).length > 0);
  const site = shown.find((s) => s.id === siteId) ?? shown[0];
  const unsaved = (s: Site) => withDraft(s, crewOn(s.id), people, drafts[s.id]).changed;
  const at = days.indexOf(day);
  // Each day is a link, so the Back button of the browser goes to the day before and a reload keeps the day.
  const link = (to: string) => `/?week=${mondayOf(to)}&day=${to}`;

  return (
    <main className="phone fixed">
      <div className="day-switch">
        {/* The day before Monday is Saturday. The day after Saturday is Monday. */}
        <Link className="btn icon" aria-label="Previous day" href={link(at > 0 ? days[at - 1] : addDays(day, -2))}>&lsaquo;</Link>
        <h1>{longLabel(day)}</h1>
        <Link className="btn icon" aria-label="Next day" href={link(at < days.length - 1 ? days[at + 1] : addDays(day, 2))}>&rsaquo;</Link>
      </div>
      {/* A link to a different day or page drops the changes that are not saved. So this row shows the sign in place of the link. */}
      {shown.some(unsaved)
        ? <div className="strip warn day-send">You have changes that are not saved.</div>
        : <Link className="btn amber day-send" href={`/send?week=${mondayOf(day)}`}>Send to WhatsApp group</Link>}
      <div className="site-list">
        {shown.map((s) => (
          <button key={s.id} className={`site-pick${s.id === site.id ? " active" : ""}`} aria-pressed={s.id === site.id} onClick={() => setSiteId(s.id)}>
            <span><span className="name">{s.name}</span><br /><span className="muted">{namesOn(s.id).join(", ") || "Nobody yet"}</span></span>
            {unsaved(s) && <span className="badge warn">Not saved</span>}
            <span className="count">{crewOn(s.id).length}</span>
          </button>
        ))}
        {shown.length === 0 && <div className="muted">No site has work on this day. Add a site on a computer.</div>}
      </div>
      {site && (
        <Sheet key={site.id} site={site} day={day} people={people} crews={crews} sites={sites} assignments={assignments}
          draft={drafts[site.id]} onDraft={(draft) => setDrafts((all) => ({ ...all, [site.id]: draft }))} />
      )}
    </main>
  );
}

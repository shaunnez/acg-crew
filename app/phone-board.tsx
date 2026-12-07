"use client";

import { Link } from "./link";
import { useState, useTransition } from "react";
import { isOnLeave, longLabel, mondayOf, namesById, waLink, type Who } from "@/lib/roster";
import type { Site } from "@/lib/store";
import { saveSiteDay } from "./actions";
import type { BoardData } from "./board";
import { PictureButton } from "./send/picture-button";

/** The changes to one site that are not saved. `ticks` holds only the people that the user changed. `note` is set only if the user changed it. */
type Draft = { ticks: Record<number, boolean>; note?: string };
/** `crew` is the crew token. The picture of the day needs it. */
type SheetProps = Pick<BoardData, "people" | "sites" | "assignments"> & { site: Site; day: string; crew: string; draft?: Draft; onDraft: (draft?: Draft) => void };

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
function Sheet({ site, day, crew, people, sites, assignments, draft, onDraft }: SheetProps) {
  const onDay = assignments.filter((a) => a.date === day);
  const here = onDay.filter((a) => a.siteId === site.id).map((a) => a.personId);
  const { ticked, note, noteChanged, changed } = withDraft(site, here, people, draft);
  /** null before a save. After a save: the message for the group, or the text of an error. */
  const [result, setResult] = useState<{ message: string } | { error: string } | null>(null);
  const [busy, startTransition] = useTransition();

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
    setResult(null);
    onDraft(next);
  };
  const save = () =>
    startTransition(async () => {
      let saved: { message: string } | { error: string };
      try {
        // The server gets the crew that this phone showed and the crew that is ticked. It applies only the difference.
        saved = await saveSiteDay(site.id, day, here, ticked, noteChanged ? note : null);
      } catch (error) {
        // The phone has no connection, or the server failed. The ticks stay, so the user can try again.
        console.error(error);
        saved = { error: "Not saved. Make sure that the phone has a connection. Then press Save again." };
      }
      // In a transition, these changes show at the same moment as the new crew from the server.
      startTransition(() => {
        if ("message" in saved) onDraft(undefined);
        setResult(saved);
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
              : !here.includes(p.id) ? <span className="badge free">Free</span> : null}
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
        {result && "error" in result && <div className="form-error" role="alert">{result.error}</div>}
        {result && "message" in result ? (
          <>
            <div className="strip ok" role="status">Saved. To tell the group, press &quot;Open WhatsApp&quot;. Then pick the group and press send.</div>
            {/* A link, because a phone opens the WhatsApp app only from a link that the user presses. */}
            <a className="btn primary big" href={waLink(result.message)} target="_blank" rel="noreferrer">Open WhatsApp</a>
            <PictureButton href={`/api/week/${crew}?week=${mondayOf(day)}&day=${day}`} name={`roster-${day}.png`} />
          </>
        ) : (
          <button className="btn primary big" disabled={busy || !changed} onClick={save}>
            Save and notify {ticked.length} {ticked.length === 1 ? "person" : "people"}
          </button>
        )}
      </div>
    </section>
  );
}

/** The design "Manager · Assign crew": one day, the sites, and the crew for the site that is picked. `dayBefore` and `dayAfter` are the work days next to this day. */
export function PhoneBoard({ initialDay: day, sites, people, assignments, crew, dayBefore, dayAfter }: BoardData & { crew: string; dayBefore: string; dayAfter: string }) {
  const [siteId, setSiteId] = useState(0);
  /** The changes that are not saved, for each site id. The page makes a new board for each day, so a change of day drops them. */
  const [drafts, setDrafts] = useState<Record<number, Draft | undefined>>({});

  const nameOf = namesById(people);
  const crewOn = (id: number) => assignments.filter((a) => a.date === day && a.siteId === id).map((a) => a.personId);
  const namesOn = (id: number) => crewOn(id).map((personId) => nameOf.get(personId));
  // A site shows from its first day, or when it has people on this day.
  const shown = sites.filter((s) => s.firstDay <= day || crewOn(s.id).length > 0);
  const site = shown.find((s) => s.id === siteId) ?? shown[0];
  const unsaved = (s: Site) => withDraft(s, crewOn(s.id), people, drafts[s.id]).changed;
  // Each day is a link, so the Back button of the browser goes to the day before and a reload keeps the day.
  const link = (to: string) => `/?week=${mondayOf(to)}&day=${to}`;

  return (
    <main className="phone fixed">
      <div className="day-switch">
        {/* The arrows skip the days that are not work days. */}
        <Link className="btn icon" aria-label="Previous day" href={link(dayBefore)}>&lsaquo;</Link>
        <h1>{longLabel(day)}</h1>
        <Link className="btn icon" aria-label="Next day" href={link(dayAfter)}>&rsaquo;</Link>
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
        <Sheet key={site.id} site={site} day={day} crew={crew} people={people} sites={sites} assignments={assignments}
          draft={drafts[site.id]} onDraft={(draft) => setDrafts((all) => ({ ...all, [site.id]: draft }))} />
      )}
    </main>
  );
}

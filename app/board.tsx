"use client";

import { Link } from "./link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { clashText, dayLabel, dayName, findClashes, isOnLeave, longLabel, namesById, personColor, placeProblems, SITE_COLORS, type Assignment, type Who } from "@/lib/roster";
import type { Site } from "@/lib/store";
import { movePerson, setPersonDays, takeOff } from "./actions";
import { Toast, type ToastData } from "./toast";

export type BoardData = {
  days: string[];
  /** The day that the phone board shows when it opens. */
  initialDay: string;
  sites: Site[];
  people: Who[];
  assignments: Assignment[];
};
/** The result of "Copy last week". */
export type Note = { ok: boolean; text: string };
type Chip = { label: string; personId: number; look: "normal" | "clash" };
/** The colour of a person, as the style of the name. */
const tone = (personId: number) => { const { bg, ink } = personColor(personId); return { background: bg, color: ink }; };
/** A person that the user moves to a site and day. `from` is the cell that the name comes from. A name from the side panel has no `from`. */
type Move = { personId: number; from?: { siteId: number; date: string } };

export function Board({ days, sites, people, assignments, note }: BoardData & { note?: Note }) {
  const router = useRouter();
  /** The id of the person that is picked with a click in the list "People". 0 if nobody is picked. */
  const [picked, setPicked] = useState(0);
  /** The person that the user drags now. */
  const [dragging, setDragging] = useState<Move | null>(null);
  /** The person that the user asks to take off a site and day. The confirm window shows while this is set. */
  const [asking, setAsking] = useState<{ personId: number; site: Site; date: string } | null>(null);
  /** The cell that a drag is above, as "site|date", or "". */
  const [over, setOver] = useState("");
  const [toast, setToast] = useState<ToastData | null>(null);
  const [busy, startTransition] = useTransition();

  const nameOf = namesById(people);
  const inClash = new Set(findClashes(assignments).map((c) => `${c.date}|${c.personId}`));
  const leaveOn = (personId: number, date: string) => people.some((p) => p.id === personId && isOnLeave(p, date));
  const onDay = (date: string) => assignments.filter((a) => a.date === date);

  function chipsFor(siteId: number, date: string): Chip[] {
    return onDay(date).filter((a) => a.siteId === siteId).map(({ personId }) => {
      const clash = inClash.has(`${date}|${personId}`);
      const leave = leaveOn(personId, date);
      return { personId, label: `${nameOf.get(personId)}${leave ? " · on leave" : ""}${clash ? " !" : ""}`, look: clash || leave ? "clash" : "normal" };
    });
  }

  const cells = sites.map((site) => days.map((date) => chipsFor(site.id, date)));

  const say = (text: string, error = false) => setToast((before) => ({ id: (before?.id ?? 0) + 1, text, error }));
  /** Runs an action and then shows `done` as a toast. The result of "Copy last week" goes off the page, because it is not about this action. */
  function act(work: () => Promise<unknown>, done: string) {
    // An old message is not about this action.
    setToast(null);
    startTransition(async () => {
      await work();
      say(done);
      if (note) router.replace(`/?week=${days[0]}`);
    });
  }

  /** Why the person cannot go on this site and day. It gives "" if the person can go. */
  function problem({ personId, from }: Move, siteId: number, date: string): string {
    // The cell that the person leaves is not a clash.
    const others = from ? assignments.filter((a) => !(a.personId === personId && a.siteId === from.siteId && a.date === from.date)) : assignments;
    return placeProblems([personId], siteId, date, others, people, sites).map((p) => p.text).join(" ");
  }
  const isFrom = (move: Move | null, siteId: number, date: string) => move?.from?.siteId === siteId && move.from.date === date;
  /** Puts a person on a site and day, if the person is free on that day. If not, a toast gives the reason. */
  function put(move: Move, site: Site, date: string) {
    // A drop on the cell that the name came from changes nothing.
    if (isFrom(move, site.id, date)) return;
    const why = problem(move, site.id, date);
    if (why) return say(`${why} Nothing changed.`, true);
    setPicked(0);
    const { personId, from } = move;
    const name = nameOf.get(personId);
    if (from) act(() => movePerson(personId, from.siteId, from.date, site.id, date), `${name} moved to ${site.name} on ${dayLabel(date)}.`);
    else act(() => setPersonDays(personId, site.id, [date]), `${name} is on ${site.name} on ${dayLabel(date)}.`);
  }
  /** The props that let the user drag a name to a cell. */
  const dragProps = (move: Move) => ({
    draggable: true,
    // Firefox starts a drag only if the drag has data.
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData("text/plain", nameOf.get(move.personId) ?? ""); setDragging(move); },
    onDragEnd: () => { setDragging(null); setOver(""); },
  });
  const pickedName = nameOf.get(picked);
  /** The person that the user moves now, with a drag or with a click. */
  const moving = dragging ?? (pickedName ? { personId: picked } : null);
  // A cell must cancel "dragenter" and "dragover" to accept a drop. With only "dragover", a fast drop is lost.
  const dragOver = (e: React.DragEvent, cell: string) => { e.preventDefault(); setOver(cell); };

  /** The work days of this week that a person has no site and no leave. */
  function freeText(p: Who): string {
    if (days.every((d) => isOnLeave(p, d))) return `On leave to ${longLabel(p.leaveUntil)}`;
    const free = days.filter((d) => !isOnLeave(p, d) && !assignments.some((a) => a.personId === p.id && a.date === d));
    return free.length === days.length ? "Free all week" : free.length === 0 ? "No free day" : `Free ${free.map(dayName).join(", ")}`;
  }
  /** One day of a person, for the small box below the name: free, on a site, or on leave. */
  function dayBox(p: Who, date: string): { look: "free" | "on" | "leave"; text: string } {
    if (isOnLeave(p, date)) return { look: "leave", text: "on leave" };
    const on = onDay(date).filter((a) => a.personId === p.id).map((a) => sites.find((s) => s.id === a.siteId)?.name);
    return on.length > 0 ? { look: "on", text: `on ${on.join(" and ")}` } : { look: "free", text: "free" };
  }
  const warning = clashText(assignments, people, sites);

  return (
    <main className={`page${busy ? " busy" : ""}`}>
      {note && <div className={`strip ${note.ok ? "ok" : "warn"}`} role="status">{note.text}</div>}
      {warning ? (
        <div className="strip warn"><strong>Clash:</strong><span>{warning} To fix it, take a person off one of the sites.</span></div>
      ) : (
        <div className="strip ok">No clashes this week.</div>
      )}

      {/* The people stay in view while the page scrolls. So a drag to each site and day is short. */}
      <section className="people-bar" aria-label="People">
        <div className="people-head">
          <h2>People · {people.length}</h2>
          <span className="hint">
            {pickedName ? `${pickedName} is picked. Press "Put here" on a site and day.`
              : 'Drag a name to a site and day. Or click a name, then press "Put here". To take a person off a site, press the × next to the name. Below each name, a green box is a free day and a red box is a day on a site.'}
          </span>
        </div>
        <div className="people-list">
          {people.map((p) => (
            <div key={p.id} className="person">
              <button className={`chip${picked === p.id ? " chosen" : ""}`} style={tone(p.id)} aria-pressed={picked === p.id} onClick={() => setPicked(picked === p.id ? 0 : p.id)} {...dragProps({ personId: p.id })}>{p.name}</button>
              {/* A screen reader gets the same facts as one sentence. */}
              <div className="day-boxes" role="img" aria-label={freeText(p)}>
                {days.map((date) => {
                  const box = dayBox(p, date);
                  return <span key={date} className={`day-box ${box.look}`} title={`${dayLabel(date)}: ${box.text}`}>{dayName(date)[0]}</span>;
                })}
              </div>
            </div>
          ))}
          {people.length === 0 && <div className="hint">No people yet. <Link href="/people">Add a person</Link></div>}
        </div>
      </section>

      {sites.length === 0 ? (
        <div className="tray grid-scroll"><span>No sites yet.</span><Link href={`/sites?week=${days[0]}`}>Add a site</Link></div>
      ) : (
        <div className="grid-scroll">
          <div className="grid" style={{ "--days": days.length } as React.CSSProperties}>
            <div className="grid-row grid-head">
              <div className="corner">Site</div>
              {days.map((date) => <div key={date} className="day-head">{dayLabel(date)}</div>)}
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
                  // While the user moves a person, each cell shows if the person can go there.
                  const state = !moving || isFrom(moving, site.id, date) ? "" : problem(moving, site.id, date) ? " bad" : " good";
                  return (
                    <div
                      key={date}
                      className={`cell${chips.length === 0 ? " empty" : ""}${state}${over === cell ? " over" : ""}`}
                      style={chips.length > 0 ? { background: SITE_COLORS[site.color].tint } : undefined}
                      onDragEnter={(e) => dragOver(e, cell)}
                      onDragOver={(e) => dragOver(e, cell)}
                      // The drag can go to a chip in this cell. Then it is not out of the cell.
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === cell ? "" : now)); }}
                      // A drag of other things, for example of a link, is not a person.
                      onDrop={(e) => { e.preventDefault(); setOver(""); setDragging(null); if (dragging) put(dragging, site, date); }}
                      // A click on the empty part of a red cell gives the reason. The person stays picked.
                      onClick={(e) => { if (moving && state === " bad" && e.target === e.currentTarget) say(`${problem(moving, site.id, date)} Nothing changed.`, true); }}
                    >
                      {chips.map((chip) => (
                        // The full name row is the handle for a drag. Only the "×" is a button.
                        <div key={chip.personId} className={`chip ${chip.look}`} style={tone(chip.personId)} {...dragProps({ personId: chip.personId, from: { siteId: site.id, date } })}>
                          <span>{chip.label}</span>
                          <button className="chip-x" aria-label={`Take ${nameOf.get(chip.personId)} off ${site.name} on ${dayLabel(date)}`} onClick={() => setAsking({ personId: chip.personId, site, date })}>&times;</button>
                        </div>
                      ))}
                      {pickedName && state === " good" && <button className="put" aria-label={`Put here: ${site.name}, ${dayLabel(date)}`} onClick={() => put({ personId: picked }, site, date)}>Put here</button>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {asking && (
        // "Esc" closes the window. A new render gives a new `ref` function, so the window opens only if it is closed.
        <dialog className="modal" aria-labelledby="ask-title" ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }} onClose={() => setAsking(null)}>
          <h2 id="ask-title">Take {nameOf.get(asking.personId)} off this site?</h2>
          <div>{nameOf.get(asking.personId)} will not be on {asking.site.name} on {dayLabel(asking.date)}.</div>
          <div className="cols-2">
            <button className="btn mid" onClick={() => setAsking(null)}>Cancel</button>
            <button
              className="btn danger mid"
              onClick={() => {
                const { personId, site, date } = asking;
                setAsking(null);
                act(() => takeOff(site.id, personId, date), `${nameOf.get(personId)} is off ${site.name} on ${dayLabel(date)}.`);
              }}
            >Yes, take off</button>
          </div>
        </dialog>
      )}
      {toast && <Toast key={toast.id} text={toast.text} error={toast.error} />}
    </main>
  );
}

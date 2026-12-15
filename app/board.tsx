"use client";

import { Link } from "./link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { clashText, dayLabel, dayName, findClashes, isOnLeave, longLabel, namesById, personColor, placeProblems, SITE_COLORS, type Assignment, type Holiday, type PlaceProblem, type Who } from "@/lib/roster";
import type { Site } from "@/lib/store";
import { addPersonDays, movePerson, orderSites, takeOff } from "./actions";
import { Toast, type ToastData } from "./toast";

export type BoardData = {
  days: string[];
  /** The day that the phone board shows when it opens. */
  initialDay: string;
  sites: Site[];
  people: Who[];
  assignments: Assignment[];
  /** The public holidays of the week that the office does not work. */
  holidays: Holiday[];
  /** The days that each site needs a crew, as "site|date". */
  active: string[];
};
/** The result of "Copy last week". */
export type Note = { ok: boolean; text: string };
type Chip = { label: string; personId: number; look: "normal" | "clash" };
/** The colour of a person, as the style of the name. */
const tone = (personId: number) => { const { bg, ink } = personColor(personId); return { background: bg, color: ink }; };
/** A person that the user moves to a site and day. `from` is the cell that the name comes from. A name from the side panel has no `from`. */
type Move = { personId: number; from?: { siteId: number; date: string } };
/** What a drop does: "move" takes the person off the cell that the name came from. "add" keeps it. `skipped` gives the reasons for the days that it skips. */
type Plan = { kind: "move" | "add"; dates: string[]; skipped: string[] };

export function Board({ days, sites, people, assignments, holidays, active, note }: BoardData & { note?: Note }) {
  const router = useRouter();
  /** The id of the person that is picked with a click in the list "People". 0 if nobody is picked. */
  const [picked, setPicked] = useState(0);
  /** The person that the user drags now. */
  const [dragging, setDragging] = useState<Move | null>(null);
  /** The id of the site that the user drags up or down now. 0 if no site is dragged. */
  const [movingSite, setMovingSite] = useState(0);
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
  const holidayOn = (date: string) => holidays.find((h) => h.date === date);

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

  /** Why the person cannot go on this site and day. It gives [] if the person can go. */
  function problems({ personId, from }: Move, siteId: number, date: string): PlaceProblem[] {
    // The cell that the person leaves is not a clash.
    const others = from ? assignments.filter((a) => !(a.personId === personId && a.siteId === from.siteId && a.date === from.date)) : assignments;
    return placeProblems([personId], siteId, date, others, people, sites, holidays);
  }
  const isFrom = (move: Move | null, siteId: number, date: string) => move?.from?.siteId === siteId && move.from.date === date;
  /** Puts the person on each of these days that the person can go. A day with the person on this site already is not a problem. */
  function addPlan(personId: number, siteId: number, targets: string[]): Plan {
    const checked = targets.map((date) => ({ date, found: problems({ personId }, siteId, date) }));
    return {
      kind: "add",
      dates: checked.filter((c) => c.found.length === 0).map((c) => c.date),
      skipped: checked.flatMap((c) => c.found.filter((p) => !p.here).map((p) => p.text)),
    };
  }
  /**
   * A drop on a cell. A name from a different site moves to this cell. A name from the people list goes on this cell.
   * A name from this site on a different day fills the days from that day to this day, so a drag along a row fills the week.
   */
  function cellPlan(move: Move, siteId: number, date: string): Plan {
    const { personId, from } = move;
    if (from && from.siteId !== siteId) {
      const found = problems(move, siteId, date).map((p) => p.text);
      return { kind: "move", dates: found.length > 0 ? [] : [date], skipped: found };
    }
    if (!from) return addPlan(personId, siteId, [date]);
    const [a, b] = [days.indexOf(from.date), days.indexOf(date)];
    return addPlan(personId, siteId, a < b ? days.slice(a + 1, b + 1) : days.slice(b, a));
  }
  /** A drop on a site name: the person goes on the days of this week that the site needs a crew. A site with no such days gets all the days. */
  function weekPlan(personId: number, siteId: number): Plan {
    const needed = days.filter((d) => active.includes(`${siteId}|${d}`));
    return addPlan(personId, siteId, needed.length > 0 ? needed : days);
  }
  /** Does what the plan says. If the plan has no day, a toast gives the reasons. */
  function run(plan: Plan, personId: number, site: Site, from?: Move["from"]) {
    const name = nameOf.get(personId);
    if (plan.dates.length === 0) return say(`${plan.skipped.join(" ") || `${name} is already on ${site.name} on those days.`} Nothing changed.`, true);
    setPicked(0);
    const skipped = plan.skipped.length > 0 ? ` Not on the other days: ${plan.skipped.join(" ")}` : "";
    const when = plan.dates.map(dayLabel).join(", ");
    if (plan.kind === "move" && from) act(() => movePerson(personId, from.siteId, from.date, site.id, plan.dates[0]), `${name} moved to ${site.name} on ${when}.`);
    else act(() => addPersonDays(personId, site.id, plan.dates), `${name} is on ${site.name} on ${when}.${skipped}`);
  }
  /** A drop or a "Put here" on a cell. A drop on the cell that the name came from changes nothing. */
  function put(move: Move, site: Site, date: string) {
    if (!isFrom(move, site.id, date)) run(cellPlan(move, site.id, date), move.personId, site, move.from);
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
  // A site can go only on a different site name, not on a day.
  const dragOver = (e: React.DragEvent, cell: string) => { if (!movingSite) { e.preventDefault(); setOver(cell); } };
  /** A site name takes a person, or a site from a different row. */
  const headOver = (e: React.DragEvent, siteId: number, head: string) => {
    if (movingSite && movingSite !== siteId) { e.preventDefault(); setOver(head); } else dragOver(e, head);
  };
  /** A drop of a site on a different site name: the dragged site takes that place. The sites between move up or down by one. */
  function reorder(siteId: number, target: Site) {
    const ids = sites.map((s) => s.id).filter((id) => id !== siteId);
    ids.splice(sites.indexOf(target), 0, siteId);
    act(() => orderSites(ids), `${sites.find((s) => s.id === siteId)?.name} is now row ${ids.indexOf(siteId) + 1}.`);
  }

  /** The work days of this week that a person has no site and no leave. */
  function freeText(p: Who): string {
    if (days.every((d) => isOnLeave(p, d))) return `On leave to ${longLabel(p.leaveUntil)}`;
    const free = days.filter((d) => !isOnLeave(p, d) && !holidayOn(d) && !assignments.some((a) => a.personId === p.id && a.date === d));
    return free.length === days.length ? "Free all week" : free.length === 0 ? "No free day" : `Free ${free.map(dayName).join(", ")}`;
  }
  /** One day of a person, for the small box below the name: free, on a site, on leave, or a public holiday. */
  function dayBox(p: Who, date: string): { look: "free" | "on" | "leave"; text: string } {
    if (isOnLeave(p, date)) return { look: "leave", text: "on leave" };
    if (holidayOn(date)) return { look: "leave", text: "public holiday" };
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
      {holidays.length > 0 && (
        <div className="strip note">
          <span>Public holiday: {holidays.map((h) => `${dayLabel(h.date)} (${h.name})`).join(", ")}. Nobody works on it. To work on it, open <Link href="/settings">Settings</Link>.</span>
        </div>
      )}

      {/* The people stay in view while the page scrolls. So a drag to each site and day is short. */}
      <section className="people-bar" aria-label="People">
        <div className="people-head">
          <h2>People · {people.length}</h2>
          <span className="hint">
            {pickedName ? `${pickedName} is picked. Press "Put here" on a site and day.`
              : 'Drag a name to a site and day. Drag a name to a site name to put the person on all the days of that site. To fill more days, drag a name along its row to the last day. Or click a name, then press "Put here". To take a person off a site, press the × next to the name. Below each name, a green box is a free day and a red box is a day on a site.'}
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
              <div className="corner"><span>Site<span className="corner-hint">To change the order, drag a site up or down.</span></span></div>
              {days.map((date) => (
                <div key={date} className={`day-head${holidayOn(date) ? " holiday" : ""}`}>{dayLabel(date)}{holidayOn(date) && <span className="holiday-name">{holidayOn(date)!.name}</span>}</div>
              ))}
            </div>
            {sites.map((site, row) => {
              const live = days.some((d) => active.includes(`${site.id}|${d}`));
              const head = `${site.id}|week`;
              const week = moving ? weekPlan(moving.personId, site.id) : null;
              return (
              <div key={site.id} className="grid-row sites">
                {/* A drag of the site box moves the site up or down. A drag of a person to it puts the person on the days of the site. */}
                <div
                  className={`site-head${live ? " live" : ""}${week ? (week.dates.length > 0 ? " good" : " bad") : ""}${movingSite && movingSite !== site.id ? " good" : ""}${over === head ? " over" : ""}`}
                  style={{ "--site": SITE_COLORS[site.color].dot } as React.CSSProperties}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", site.name); setMovingSite(site.id); }}
                  onDragEnd={() => { setMovingSite(0); setOver(""); }}
                  onDragEnter={(e) => headOver(e, site.id, head)}
                  onDragOver={(e) => headOver(e, site.id, head)}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === head ? "" : now)); }}
                  onDrop={(e) => {
                    e.preventDefault(); setOver(""); setDragging(null); setMovingSite(0);
                    if (movingSite) reorder(movingSite, site);
                    else if (dragging) run(weekPlan(dragging.personId, site.id), dragging.personId, site);
                  }}
                >
                  <div className="name">
                    <span className="dot" style={{ background: SITE_COLORS[site.color].dot }} />
                    {/* The name opens the site, to change it or archive it. A drag of the name moves the site, not the link. */}
                    <Link href={`/sites?edit=${site.id}&week=${days[0]}`} draggable={false}>{site.name}</Link>
                  </div>
                  <div className="job">{[site.work, site.startTime, site.shift === "night" && "Night shift"].filter(Boolean).join(" · ")}</div>
                  {live && <div className="live-tag">Needs a crew this week</div>}
                  {pickedName && week && week.dates.length > 0 && (
                    <button className="put" aria-label={`Put ${pickedName} on ${site.name} for the week`} onClick={() => run(week, picked, site)}>Put on all days</button>
                  )}
                </div>
                {days.map((date, col) => {
                  const chips = cells[row][col];
                  const cell = `${site.id}|${date}`;
                  const holiday = !!holidayOn(date);
                  // A day that the site needs a crew lights up in the colour of the site.
                  const needed = active.includes(cell);
                  // While the user moves a person, each cell shows if the person can go there.
                  const plan = moving && !isFrom(moving, site.id, date) ? cellPlan(moving, site.id, date) : null;
                  const state = !plan ? "" : plan.dates.length > 0 ? " good" : " bad";
                  return (
                    <div
                      key={date}
                      className={`cell${chips.length === 0 ? " empty" : ""}${holiday ? " holiday" : ""}${needed && chips.length === 0 ? " needed" : ""}${state}${over === cell ? " over" : ""}`}
                      style={!holiday && (chips.length > 0 || needed) ? { background: SITE_COLORS[site.color].tint } : undefined}
                      onDragEnter={(e) => dragOver(e, cell)}
                      onDragOver={(e) => dragOver(e, cell)}
                      // The drag can go to a chip in this cell. Then it is not out of the cell.
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === cell ? "" : now)); }}
                      // A drag of other things, for example of a link, is not a person.
                      onDrop={(e) => { e.preventDefault(); setOver(""); setDragging(null); if (dragging) put(dragging, site, date); }}
                      // A click on the empty part of a red cell gives the reason. The person stays picked.
                      onClick={(e) => { if (plan && state === " bad" && e.target === e.currentTarget) say(`${plan.skipped.join(" ")} Nothing changed.`, true); }}
                    >
                      {chips.map((chip) => (
                        // The full name row is the handle for a drag. Only the "×" is a button.
                        <div key={chip.personId} className={`chip ${chip.look}`} style={tone(chip.personId)} {...dragProps({ personId: chip.personId, from: { siteId: site.id, date } })}>
                          <span>{chip.label}</span>
                          <button className="chip-x" aria-label={`Take ${nameOf.get(chip.personId)} off ${site.name} on ${dayLabel(date)}`} onClick={() => setAsking({ personId: chip.personId, site, date })}>&times;</button>
                        </div>
                      ))}
                      {chips.length === 0 && !plan && (holiday ? <span className="cell-note">Public holiday</span> : needed && <span className="cell-note">Needs crew</span>)}
                      {pickedName && state === " good" && <button className="put" aria-label={`Put here: ${site.name}, ${dayLabel(date)}`} onClick={() => put({ personId: picked }, site, date)}>Put here</button>}
                    </div>
                  );
                })}
              </div>
              );
            })}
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

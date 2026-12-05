"use client";

import { Link } from "./link";
import { useRouter } from "next/navigation";
import { Fragment, useState, useTransition } from "react";
import { clashText, dayLabel, dayName, findClashes, isOnLeave, longLabel, namesById, placeProblems, SITE_COLORS, type Assignment, type Who } from "@/lib/roster";
import type { Crew, Site } from "@/lib/store";
import { addCrew, placeCrew, setPersonDays, takeOff } from "./actions";
import { Toast, type ToastData } from "./toast";

export type BoardData = {
  days: string[];
  /** The day that the phone board shows when it opens. */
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

export function Board({ days, sites, people, crews, assignments, note }: BoardData & { note?: Note }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"names" | "crews">("names");
  /** The tab of the side panel. */
  const [side, setSide] = useState<"crews" | "people">("crews");
  /** The crew or the person that is picked with a click: "c" or "p", then the id. "" if nothing is picked. */
  const [picked, setPicked] = useState("");
  /** The crew or the person that the user drags now, in the same form. */
  const [dragging, setDragging] = useState("");
  const [adding, setAdding] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  /** The name chip that is selected, as "site|date|person", or "". */
  const [chosen, setChosen] = useState("");
  /** The cell that a drag is above, as "site|date", or "". */
  const [over, setOver] = useState("");
  const [toast, setToast] = useState<ToastData | null>(null);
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

  /** The crew for a key such as "c2", if the key is for a crew. */
  const crewOf = (what: string) => crews.find((c) => `c${c.id}` === what);
  /** The people of a crew or the one person. `what` is "c" or "p", then the id. Text that is not a crew or a person gives []. */
  const membersOf = (what: string) => crewOf(what)?.memberIds ?? (what[0] === "p" && nameOf.has(Number(what.slice(1))) ? [Number(what.slice(1))] : []);
  const labelOf = (what: string) => { const crew = crewOf(what); return crew ? crewLabel(crew) : nameOf.get(Number(what.slice(1))); };
  /** Why the crew or the person cannot go on this site and day. It gives "" if they can go. */
  function problem(what: string, siteId: number, date: string): string {
    const members = membersOf(what);
    const all = placeProblems(members, siteId, date, assignments, people, sites);
    // A crew can go to a site that has some of its people already. Then only the other people go.
    const stop = crewOf(what) && all.length < members.length ? all.filter((p) => !p.here) : all;
    return stop.map((p) => p.text).join(" ");
  }
  /** Puts a crew or a person on a site and day, if each person is free on that day. If not, a toast gives the reason. */
  function put(what: string, site: Site, date: string) {
    // A drag of other text, for example of a link, is not a crew or a person.
    if (membersOf(what).length === 0) return;
    const why = problem(what, site.id, date);
    if (why) return say(`${why} Nothing changed.`, true);
    setPicked("");
    const id = Number(what.slice(1));
    const done = `${labelOf(what)} is on ${site.name} on ${dayLabel(date)}.`;
    if (crewOf(what)) act(() => placeCrew(id, site.id, date), done);
    else act(() => setPersonDays(id, site.id, [date]), done);
  }
  /** The props that let the user drag a button to a cell, or pick it with a click. */
  const pickProps = (key: string) => ({
    "aria-pressed": picked === key,
    draggable: true,
    onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData("text/plain", key); setDragging(key); },
    onDragEnd: () => { setDragging(""); setOver(""); },
    onClick: () => setPicked(picked === key ? "" : key),
  });
  /** The crew or the person that the user moves now, with a drag or with a click. */
  const moving = dragging || picked;
  const pickedLabel = picked ? labelOf(picked) : undefined;
  // A cell must cancel "dragenter" and "dragover" to accept a drop. With only "dragover", a fast drop is lost.
  const dragOver = (e: React.DragEvent, cell: string) => { e.preventDefault(); setOver(cell); };

  /** The work days of this week that a person has no site and no leave. */
  function freeText(p: Who): string {
    if (days.every((d) => isOnLeave(p, d))) return `On leave to ${longLabel(p.leaveUntil)}`;
    const free = days.filter((d) => !isOnLeave(p, d) && !assignments.some((a) => a.personId === p.id && a.date === d));
    return free.length === days.length ? "Free all week" : free.length === 0 ? "No free day" : `Free ${free.map(dayName).join(", ")}`;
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

      <div className="toolbar">
        <label htmlFor="find" className="sr-only">Find a person</label>
        <input id="find" type="search" placeholder="Find a person" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className={`btn${mode === "names" ? " primary" : ""}`} aria-pressed={mode === "names"} onClick={() => setMode("names")}>Show names</button>
        <button className={`btn${mode === "crews" ? " primary" : ""}`} aria-pressed={mode === "crews"} onClick={() => setMode("crews")}>Show crews</button>
        <span className="muted small">
          {q === "" ? "Type a name. The board highlights that person on each day." : found > 0 ? `Found in ${found} places this week.` : "No person has that name."}
        </span>
      </div>

      <div className="board-cols">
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
                    // While the user moves a crew or a person, each cell shows if they can go there.
                    const state = moving === "" ? "" : problem(moving, site.id, date) ? " bad" : " good";
                    return (
                      <div
                        key={date}
                        className={`cell${chips.length === 0 ? " empty" : ""}${state}${over === cell ? " over" : ""}`}
                        style={chips.length > 0 ? { background: SITE_COLORS[site.color].tint } : undefined}
                        onDragEnter={(e) => dragOver(e, cell)}
                        onDragOver={(e) => dragOver(e, cell)}
                        // The drag can go to a chip in this cell. Then it is not out of the cell.
                        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((now) => (now === cell ? "" : now)); }}
                        onDrop={(e) => { e.preventDefault(); setOver(""); setDragging(""); put(e.dataTransfer.getData("text/plain"), site, date); }}
                        // A click on the empty part of a red cell gives the reason. The crew or the person stays picked.
                        onClick={(e) => { if (picked && state === " bad" && e.target === e.currentTarget) say(`${problem(picked, site.id, date)} Nothing changed.`, true); }}
                      >
                        {chips.map((chip) => {
                          if (chip.personId === 0) return <span key={chip.key} className={`chip ${chip.look}`}>{chip.label}</span>;
                          const id = `${cell}|${chip.personId}`;
                          const name = nameOf.get(chip.personId);
                          return (
                            <Fragment key={chip.key}>
                              <button className={`chip ${chip.look}${chosen === id ? " chosen" : ""}`} aria-pressed={chosen === id} onClick={() => setChosen(chosen === id ? "" : id)}>{chip.label}</button>
                              {chosen === id && (
                                <button className="put off" onClick={() => { setChosen(""); act(() => takeOff(site.id, chip.personId, date), `${name} is off ${site.name} on ${dayLabel(date)}.`); }}>
                                  Take {name} off
                                </button>
                              )}
                            </Fragment>
                          );
                        })}
                        {pickedLabel && state === " good" && <button className="put" aria-label={`Put here: ${site.name}, ${dayLabel(date)}`} onClick={() => put(picked, site, date)}>Put here</button>}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* The crews and the people stay in view while the page scrolls. So a drag to each site and day is short. */}
        <aside className="side" aria-label="Crews and people">
          <div className="side-tabs" role="tablist">
            <button role="tab" aria-selected={side === "crews"} className={side === "crews" ? "active" : undefined} onClick={() => setSide("crews")}>Crews · {crews.length}</button>
            <button role="tab" aria-selected={side === "people"} className={side === "people" ? "active" : undefined} onClick={() => setSide("people")}>People · {people.length}</button>
          </div>
          {side === "crews" ? (
            <div className="side-list" role="tabpanel" aria-label="Crews">
              {crews.map((c) => (
                <button key={c.id} className={`pick${picked === `c${c.id}` ? " on" : ""}`} {...pickProps(`c${c.id}`)}>
                  <strong>{crewLabel(c)}</strong><span>{c.memberIds.map((m) => nameOf.get(m)).join(", ")}</span>
                </button>
              ))}
              {crews.length === 0 && <div className="hint">No crews yet. A crew is a group of people that you move together.</div>}
              <button className="btn" aria-expanded={adding} onClick={() => { setAdding(!adding); setTicked([]); }}>New crew</button>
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
                    onClick={() => { setAdding(false); act(() => addCrew(ticked), `${nameOf.get(ticked[0])}'s crew is saved.`); }}
                  >Save crew</button>
                  <span className="hint">{ticked.length < 2 ? "Tick 2 or more people." : `New crew: ${ticked.map((t) => nameOf.get(t)).join(", ")}.`}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="side-list" role="tabpanel" aria-label="People">
              {people.map((p) => (
                <div key={p.id} className="side-person">
                  <button className={`chip plain${picked === `p${p.id}` ? " chosen" : ""}`} {...pickProps(`p${p.id}`)}>{p.name}</button>
                  <span className="hint">{freeText(p)}</span>
                </div>
              ))}
              {people.length === 0 && <div className="hint">No people yet. <Link href="/people">Add a person</Link></div>}
            </div>
          )}
          <div className="hint">
            {pickedLabel ? `${pickedLabel} is picked. Press "Put here" on a site and day.`
              : 'Drag a crew or a person to a site and day. Or click one, then press "Put here". To take a person off a site, click the name there.'}
          </div>
          <div className="hint">Sample names and sites.</div>
        </aside>
      </div>
      {toast && <Toast key={toast.id} text={toast.text} error={toast.error} />}
    </main>
  );
}

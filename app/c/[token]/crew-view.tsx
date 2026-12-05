"use client";

import { useState, useSyncExternalStore } from "react";
import { changesSince, dayLabel, dayName, longLabel, SITE_COLORS, type Assignment } from "@/lib/roster";
import type { CrewWeek } from "@/lib/store";

// The phone remembers the picked name and "Got it". The server gets nothing from this page.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}
function useStored(key: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? "", () => "");
  return [value, (next) => { localStorage.setItem(key, next); listeners.forEach((l) => l()); }];
}

const mapLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const twoLines = (date: string) => <>{dayName(date)}<br />{dayLabel(date).split(" ")[1]}</>;

export function CrewView({ week, days, today }: { week: CrewWeek; days: string[]; today: string }) {
  const [tab, setTab] = useState<"all" | "mine">("all");
  const [day, setDay] = useState(days.includes(today) ? today : days[0]);
  const [me, setMe] = useStored("acg_name");
  const [got, setGot] = useStored("acg_got_it");

  const nameOf = new Map(week.people.map((p) => [p.id, p.name]));
  const siteOf = new Map(week.sites.map((s) => [s.id, s]));
  const namesOn = (siteId: number, date: string, not = 0) =>
    week.assignments.filter((a) => a.siteId === siteId && a.date === date && a.personId !== not).map((a) => nameOf.get(a.personId));

  function allSites() {
    const busy = new Set(week.assignments.filter((a) => a.date === day).map((a) => a.personId));
    const onLeave = week.people.filter((p) => p.leaveUntil >= day);
    const free = week.people.filter((p) => !busy.has(p.id) && p.leaveUntil < day);
    const sites = week.sites.filter((s) => namesOn(s.id, day).length > 0);
    return (
      <>
        <header className="phone-head">
          <div className="over">Opened from the WhatsApp group link</div>
          <h1>{longLabel(day)}</h1>
        </header>
        <div className="day-tabs">
          {days.map((d) => <button key={d} className={d === day ? "active" : undefined} aria-pressed={d === day} onClick={() => setDay(d)}>{twoLines(d)}</button>)}
        </div>
        <div className="phone-body">
          {sites.map((s) => (
            <div key={s.id} className="site-card" style={{ background: SITE_COLORS[s.color].tint }}>
              <div className="top"><div className="name">{s.name}</div><div>{s.startTime}</div></div>
              <div className="where">{[s.work, s.address].filter(Boolean).join(" · ")}</div>
              <div className="names">{namesOn(s.id, day).map((name) => <span key={name}>{name}</span>)}</div>
              {s.address && <a href={mapLink(s.address)} target="_blank" rel="noreferrer">Open in maps</a>}
            </div>
          ))}
          {sites.length === 0 && <div className="muted">No site has a crew on this day.</div>}
          <div className="muted small">
            {free.length > 0 && `Not on a site: ${free.map((p) => p.name).join(", ")}. `}
            {onLeave.length > 0 && `On leave: ${onLeave.map((p) => p.name).join(", ")}.`}
          </div>
        </div>
      </>
    );
  }

  function myWeek() {
    const person = week.people.find((p) => String(p.id) === me);
    if (!person) {
      return (
        <>
          <div className="hello"><h1>Pick your name</h1></div>
          <div className="mine">
            <div className="muted">Your phone remembers the name.</div>
            <div className="name-list">
              {week.people.map((p) => <button key={p.id} className="btn" onClick={() => setMe(String(p.id))}>{p.name}</button>)}
            </div>
          </div>
        </>
      );
    }
    const mine = week.assignments.filter((a) => a.personId === person.id);
    const from = today > days[0] ? today : days[0];
    const next = mine.find((a) => a.date >= from);
    const site = next && siteOf.get(next.siteId)!;
    const changed = new Set((week.lastSent ? changesSince(week.lastSent, week.assignments) : []).filter((c) => c.personId === person.id).map((c) => c.date));
    const gotKey = next ? `${person.id}|${next.date}|${next.siteId}` : "";
    // The days after the next shift. A day with no site is a day off.
    const rest = days.filter((d) => d >= (next?.date ?? from)).flatMap((d): { d: string; a: Assignment | null }[] => {
      const list = mine.filter((a) => a.date === d && a !== next);
      return list.length > 0 ? list.map((a) => ({ d, a })) : d === next?.date ? [] : [{ d, a: null }];
    });
    return (
      <>
        <div className="hello">
          <h1>Hi {person.name}</h1>
          <button onClick={() => setMe("")}>Not {person.name}? Pick your name</button>
        </div>
        <div className="mine">
          {next && site ? (
            <div className="next">
              <span className="badge tag" style={{ letterSpacing: "0.04em" }}>NEXT SHIFT · {longLabel(next.date).toUpperCase()}</span>
              <div className="site">{site.name}</div>
              <div className="facts">
                <div><div className="k">Start</div><div className="v">{site.startTime}</div></div>
                <div><div className="k">Job</div><div className="v">{site.work || "-"}</div></div>
                <div><div className="k">With</div><div className="v">{namesOn(site.id, next.date, person.id).join(", ") || "On your own"}</div></div>
                <div><div className="k">Bring</div><div className="v">{site.bring || "-"}</div></div>
              </div>
              <div className="where">{[site.address, site.contact].filter(Boolean).join(" · ")}</div>
              <div className="cols-2">
                <button className="btn amber" disabled={got === gotKey} onClick={() => setGot(gotKey)}>{got === gotKey ? "Got it. Thanks." : "Got it"}</button>
                {site.address && <a className="btn ghost" href={mapLink(site.address)} target="_blank" rel="noreferrer">Directions</a>}
              </div>
            </div>
          ) : (
            <div className="week-row off">No more shifts for you this week.</div>
          )}
          <div className="label" style={{ marginTop: 6 }}>Rest of the week</div>
          {rest.map(({ d, a }) => {
            const s = a && siteOf.get(a.siteId);
            if (!a || !s) return <div key={d} className="week-row off"><div className="day">{twoLines(d)}</div><div>Day off</div></div>;
            const withNames = namesOn(s.id, d, person.id);
            return (
              <div key={`${d}|${s.id}`} className="week-row">
                <div className="day">{twoLines(d)}</div>
                <span className="dot" style={{ background: SITE_COLORS[s.color].dot }} />
                <div className="grow">
                  <div className="name">{s.name}</div>
                  <div className="muted">{[s.startTime, withNames.length > 0 && `with ${withNames.join(", ")}`].filter(Boolean).join(" · ")}</div>
                </div>
                {changed.has(d) && <span className="badge warn">Changed</span>}
              </div>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <main className="phone">
      {tab === "all" ? allSites() : myWeek()}
      <nav className="bottom-nav">
        <button className={tab === "all" ? "active" : undefined} aria-pressed={tab === "all"} onClick={() => setTab("all")}>All sites</button>
        <button className={tab === "mine" ? "active" : undefined} aria-pressed={tab === "mine"} onClick={() => setTab("mine")}>My week</button>
      </nav>
    </main>
  );
}

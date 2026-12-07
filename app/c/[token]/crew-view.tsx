"use client";

import { Link } from "../../link";
import { useState, useSyncExternalStore } from "react";
import { addDays, changesSince, dayLabel, dayName, isOnLeave, longLabel, mapLink, namesById, SITE_COLORS, type Assignment } from "@/lib/roster";
import type { CrewWeek } from "@/lib/store";
import { SubmitButton } from "../../submit-button";
import { personOfPin } from "./pin";

// The phone remembers the person and "Got it". The server gets only the PIN, one time.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}
/** The value is null until the page has read the memory of the phone. */
function useStored(key: string): [string | null, (value: string) => void] {
  const value = useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? "", () => null);
  return [value, (next) => { localStorage.setItem(key, next); listeners.forEach((l) => l()); }];
}

const twoLines = (date: string) => <>{dayName(date)}<br />{dayLabel(date).split(" ")[1]}</>;
/** The start time. A night shift says so. A day shift shows nothing extra. */
const startOf = (site: { startTime: string; shift: "day" | "night" }) => (site.shift === "night" ? `${site.startTime} · Night shift` : site.startTime);

/** "week" is the whole week for all sites. "all" is all sites on one day. "mine" is the week of one person, after the PIN. */
type Tab = "week" | "all" | "mine";
type Props = {
  week: CrewWeek; days: string[]; today: string;
  /** The end of the crew link. */
  token: string;
  /** The current week and the last week that the crew can look at. */
  firstWeek: string; lastWeek: string;
  tab: Tab;
  /** The day from the address. It is not set if the address has no day of this week. */
  day?: string;
};

export function CrewView({ week, days, today, token, firstWeek, lastWeek, tab, day: askedDay }: Props) {
  const path = `/c/${token}`;
  const day = askedDay ?? (days.includes(today) ? today : days[0]);
  // The id of the person. The phone gets it after the person types the correct PIN.
  const [me, setMe] = useStored("acg_me");
  /** True after a PIN that no person has. */
  const [wrongPin, setWrongPin] = useState(false);
  const [got, setGot] = useStored("acg_got_it");

  const nameOf = namesById(week.people);
  const siteOf = new Map(week.sites.map((s) => [s.id, s]));
  const crewOn = (siteId: number, date: string, not = 0) => week.assignments.filter((a) => a.siteId === siteId && a.date === date && a.personId !== not);
  const namesOn = (siteId: number, date: string, not = 0) => crewOn(siteId, date, not).map((a) => nameOf.get(a.personId));

  /** The address for a week, a tab and a day. It leaves out the current week and the first tab, so the plain link always shows the current week. */
  const link = (toWeek: string, toTab: Tab, toDay?: string) => {
    const query = [toWeek !== firstWeek && `week=${toWeek}`, toTab !== "week" && `tab=${toTab}`, toDay && `day=${toDay}`].filter(Boolean).join("&");
    return query ? `${path}?${query}` : path;
  };

  /** The arrows stay at the same place in each week. An arrow that has no week to go to is not shown, but it keeps its space. */
  function weekSwitch(btn: string) {
    const shown = week.weekStart;
    const arrow = (to: string, label: string, sign: string) =>
      to >= firstWeek && to <= lastWeek
        ? <Link className={`${btn} icon`} aria-label={label} href={link(to, tab)}>{sign}</Link>
        : <span className="btn icon" style={{ visibility: "hidden" }} />;
    return (
      <nav className="week-step" aria-label="Week">
        <span className="which">Week of {longLabel(shown)}</span>
        {arrow(addDays(shown, -7), "Previous week", "‹")}
        {arrow(addDays(shown, 7), "Next week", "›")}
        {shown !== firstWeek && <Link className={`${btn} this-week`} href={link(firstWeek, tab)}>Go to this week</Link>}
      </nav>
    );
  }

  const holidayOn = (date: string) => week.holidays.find((h) => h.date === date);

  /** The whole week: one row for each site that has a crew this week, one column for each day. It needs no PIN. */
  function wholeWeek() {
    const sites = week.sites.filter((s) => week.assignments.some((a) => a.siteId === s.id));
    return (
      <>
        <header className="phone-head">
          <div className="over">Opened from the WhatsApp group link</div>
          <h1>Roster for the week</h1>
          {weekSwitch("btn ghost")}
        </header>
        <div className="phone-body">
          {sites.length === 0 ? (
            <div className="muted">No site has a crew this week.</div>
          ) : (
            <>
              <div className="muted small">Slide the table to the side to see all the days. Tap a day to see the addresses.</div>
              <div className="week-table" style={{ "--days": days.length } as React.CSSProperties}>
                <div className="corner">Site</div>
                {days.map((d) => (
                  <Link key={d} className={`day${holidayOn(d) ? " holiday" : ""}`} href={link(week.weekStart, "all", d)}>
                    {dayLabel(d)}{holidayOn(d) && <span>{holidayOn(d)!.name}</span>}
                  </Link>
                ))}
                {sites.map((s) => (
                  <div key={s.id} className="row">
                    <div className="site" style={{ borderLeftColor: SITE_COLORS[s.color].dot }}>{s.name}<span>{startOf(s)}</span></div>
                    {days.map((d) => {
                      const names = namesOn(s.id, d);
                      return (
                        <div key={d} className={`names${holidayOn(d) ? " holiday" : ""}`} style={names.length > 0 ? { background: SITE_COLORS[s.color].tint } : undefined}>
                          {names.map((n) => <span key={n}>{n}</span>)}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
          {week.holidays.length > 0 && <div className="muted small">Public holiday: {week.holidays.map((h) => `${dayLabel(h.date)} (${h.name})`).join(", ")}. Nobody works on it.</div>}
        </div>
      </>
    );
  }

  function allSites() {
    const busy = new Set(week.assignments.filter((a) => a.date === day).map((a) => a.personId));
    const onLeave = week.people.filter((p) => isOnLeave(p, day));
    const free = week.people.filter((p) => !busy.has(p.id) && !isOnLeave(p, day));
    const sites = week.sites.filter((s) => crewOn(s.id, day).length > 0);
    return (
      <>
        <header className="phone-head">
          <div className="over">Opened from the WhatsApp group link</div>
          <h1>{longLabel(day)}</h1>
          {weekSwitch("btn ghost")}
        </header>
        <div className="day-tabs" style={{ "--days": days.length } as React.CSSProperties}>
          {days.map((d) => (
            <Link key={d} replace scroll={false} href={link(week.weekStart, "all", d)} className={d === day ? "active" : undefined} aria-current={d === day ? "true" : undefined}>
              <span>{twoLines(d)}</span>
            </Link>
          ))}
        </div>
        <div className="phone-body">
          {sites.map((s) => (
            <div key={s.id} className="site-card" style={{ background: SITE_COLORS[s.color].tint }}>
              <div className="top"><div className="name">{s.name}</div><div className="start">{startOf(s)}</div></div>
              <div className="where">{[s.work, s.address].filter(Boolean).join(" · ")}</div>
              <div className="names">{crewOn(s.id, day).map((a) => <span key={a.personId}>{nameOf.get(a.personId)}</span>)}</div>
              {s.address && <a href={mapLink(s.address)} target="_blank" rel="noreferrer">Open in maps</a>}
            </div>
          ))}
          {holidayOn(day) && <div className="strip note">Public holiday: {holidayOn(day)!.name}. Nobody works on it.</div>}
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
    // The server does not know the person. The page shows nothing here until it has read the memory of the phone.
    if (me === null) return null;
    const person = week.people.find((p) => String(p.id) === me);
    if (!person) {
      return (
        <>
          <div className="hello"><h1>Type your PIN</h1></div>
          <form
            className="mine"
            action={async (form) => {
              const id = await personOfPin(token, String(form.get("pin") ?? ""));
              setWrongPin(id === 0);
              if (id) setMe(String(id));
            }}
          >
            <div className="muted">The office gave you a PIN of 4 digits. Type it one time. Then your phone remembers you.</div>
            <label htmlFor="pin" className="sr-only">Your PIN</label>
            <input id="pin" name="pin" className="input pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" required />
            {wrongPin && <div className="form-error" role="alert">No person has that PIN. Ask the office for your PIN.</div>}
            <SubmitButton className="btn primary big">Show my week</SubmitButton>
            <div className="muted small">You do not need a PIN to see the roster of all people. Press &quot;Week&quot; or &quot;All sites&quot; below.</div>
          </form>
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
          <button onClick={() => setMe("")}>Not {person.name}? Type your PIN</button>
        </div>
        {weekSwitch("btn")}
        <div className="mine">
          {next && site ? (
            <div className="next">
              <div className="tags">
                <span className="badge tag" style={{ letterSpacing: "0.04em" }}>NEXT SHIFT · {longLabel(next.date).toUpperCase()}</span>
                {changed.has(next.date) && <span className="badge warn">Changed</span>}
              </div>
              <div className="site">{site.name}</div>
              <div className="facts">
                <div><div className="k">Start</div><div className="v">{startOf(site)}</div></div>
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
            if (!a || !s) {
              return (
                <div key={d} className="week-row off">
                  <div className="day">{twoLines(d)}</div>
                  <div className="grow">Day off</div>
                  {changed.has(d) && <span className="badge warn">Changed</span>}
                </div>
              );
            }
            const withNames = namesOn(s.id, d, person.id);
            return (
              <div key={`${d}|${s.id}`} className="week-row">
                <div className="day">{twoLines(d)}</div>
                <span className="dot" style={{ background: SITE_COLORS[s.color].dot }} />
                <div className="grow">
                  <div className="name">{s.name}</div>
                  <div className="muted">{[startOf(s), withNames.length > 0 && `with ${withNames.join(", ")}`].filter(Boolean).join(" · ")}</div>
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
      {tab === "week" ? wholeWeek() : tab === "all" ? allSites() : myWeek()}
      <nav className="bottom-nav three">
        <Link href={link(week.weekStart, "week")} className={tab === "week" ? "active" : undefined} aria-current={tab === "week" ? "page" : undefined}>Week</Link>
        <Link href={link(week.weekStart, "mine", askedDay)} className={tab === "mine" ? "active" : undefined} aria-current={tab === "mine" ? "page" : undefined}>My week</Link>
        <Link href={link(week.weekStart, "all", askedDay)} className={tab === "all" ? "active" : undefined} aria-current={tab === "all" ? "page" : undefined}>All sites</Link>
      </nav>
    </main>
  );
}

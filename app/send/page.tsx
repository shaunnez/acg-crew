import Link from "next/link";
import { origin } from "@/lib/auth";
import { changesSince, dayLabel, dayName, isIsoDate, longLabel, mondayOf, nextWorkDay, SITE_COLORS, todayIso, weekDays, type Change } from "@/lib/roster";
import { store } from "@/lib/store";
import { sendWeek } from "../actions";
import { OfficeShell } from "../office-shell";

async function Send({ week, day }: { week: string; day?: string }) {
  const s = store();
  const crew = s.tokens().crew;
  const picture = `/api/week/${crew}?week=${week}${day ? `&day=${day}` : ""}`;
  const what = day ? longLabel(day) : `the week of ${longLabel(week)}`;

  const nameOf = new Map(s.people().map((p) => [p.id, p.name]));
  const allSites = s.sites();
  const now = s.assignments(week);
  const days = day ? [day] : weekDays(week);
  const siteOf = new Map(allSites.map((x) => [x.id, x.name]));
  const sites = (ids: number[]) => ids.map((id) => siteOf.get(id)).join(" and ");
  const sent = s.lastSent(week);
  const changes = (sent ? changesSince(sent, now) : []).filter((c) => !day || c.date === day);
  const sentence = (c: Change) => {
    const to = c.to.filter((id) => !c.from.includes(id));
    const from = c.from.filter((id) => !c.to.includes(id));
    const who = nameOf.get(c.personId);
    if (to.length > 0 && from.length > 0) return `${who} moves to ${sites(to)} on ${dayLabel(c.date)}.`;
    return to.length > 0 ? `${who} is added to ${sites(to)} on ${dayLabel(c.date)}.` : `${who} is off ${sites(from)} on ${dayLabel(c.date)}.`;
  };
  const changed = !sent ? "This week was not sent yet."
    : changes.length === 0 ? "No changes since the last send."
    : `Changed since the last send: ${changes.slice(0, 3).map(sentence).join(" ")}${changes.length > 3 ? ` And ${changes.length - 3} more.` : ""}`;

  return (
    <main className="page">
      <div className="card-row">
        <section className="card" style={{ padding: "20px 24px", gap: 11 }}>
          <div>
            <h1>Send to WhatsApp group</h1>
            <div className="sub">The same as your whiteboard photo, but made for you.</div>
          </div>
          <div className="cols-2">
            <Link className={`pill-link${day ? "" : " active"}`} aria-current={day ? undefined : "true"} href={`/send?week=${week}`}>This week</Link>
            <Link className={`pill-link${day ? " active" : ""}`} aria-current={day ? "true" : undefined} href="/send?only=tomorrow">Tomorrow only</Link>
          </div>
          <div className="label">What the group gets</div>
          <div className="preview">
            <div className="shot">
              <div style={{ fontWeight: 700, fontSize: 13 }}>Roster · {day ? longLabel(day) : `week of ${longLabel(week)}`}</div>
              {/* A small sketch of the picture. "Save the picture only" gives the real picture. */}
              <div className="mini" style={{ gridTemplateColumns: `96px repeat(${days.length}, minmax(0, 1fr))` }}>
                <div />
                {days.map((d) => <div key={d}>{dayName(d)}</div>)}
                {allSites.map((site) => [
                  // A short name: the first 2 words, but not the full name. "Marina apartments" becomes "Marina".
                  <div key={site.id}>{site.name.split(" ").slice(0, Math.max(1, Math.min(2, site.name.split(" ").length - 1))).join(" ")}</div>,
                  ...days.map((d) => (
                    <div key={`${site.id}|${d}`} className="block" style={{ background: now.some((a) => a.siteId === site.id && a.date === d) ? SITE_COLORS[site.color].tint : undefined }} />
                  )),
                ])}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>A picture of the full board, with all names.</div>
            </div>
            <div className="pre">
              Roster for {what}.{"\n"}Tap for the latest version: <a href={`/c/${crew}?week=${week}`} style={{ fontWeight: 600, textDecoration: "none" }}>{await origin()}/c/{crew}?week={week}</a>
            </div>
          </div>
          <div className="steps">
            <div className="step"><span className="n">1</span><span className="t">Press the button below. WhatsApp opens.</span></div>
            <div className="step"><span className="n">2</span><span className="t">Pick your crew group.</span></div>
            <div className="step"><span className="n">3</span><span className="t">Press send. The picture and the link are already there.</span></div>
          </div>
          <div className="strip" style={{ background: "var(--warn-bg)", color: "var(--warn-ink)", fontWeight: 600, fontSize: 14, padding: "10px 12px" }}>{changed}</div>
          <div className="stack push">
            <form action={sendWeek} className="stack">
              <input type="hidden" name="week" value={week} />
              {day && <input type="hidden" name="day" value={day} />}
              <button className="btn primary huge">Open WhatsApp</button>
            </form>
            <a className="btn" style={{ height: 48, fontSize: 15 }} href={picture} download={`roster-${day ?? week}.png`}>Save the picture only</a>
          </div>
        </section>
      </div>
    </main>
  );
}

export default async function SendPage({ searchParams }: { searchParams: Promise<{ week?: string; only?: string }> }) {
  const { week, only } = await searchParams;
  // "Tomorrow" is the next day with a roster. Sunday has no roster.
  const day = only === "tomorrow" ? nextWorkDay(todayIso()) : undefined;
  return (
    <OfficeShell>
      <Send week={mondayOf(day ?? (isIsoDate(week) ? week : todayIso()))} day={day} />
    </OfficeShell>
  );
}

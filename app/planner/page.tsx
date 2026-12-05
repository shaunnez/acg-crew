import { Link } from "../link";
import { SEND_TIME } from "@/lib/auto";
import { addDays, dateLabel, dayName, isIsoDate, longLabel, mondayOf, namesById, nextWorkDay, shortName, todayIso, weekDays } from "@/lib/roster";
import { store } from "@/lib/store";
import { addJob, sendJobs, setLeave } from "../actions";
import { OfficeShell } from "../office-shell";
import { SubmitButton } from "../submit-button";
import { PlannerGrid } from "./planner-grid";

export const metadata = { title: "Two weeks by person · ACG roster" };

const STATUS = {
  confirmed: <span className="ok-text">Confirmed</span>,
  sent: <span className="badge warn">No reply</span>,
  problem: <span className="badge problem">Has a problem</span>,
  wait: <span className="muted">Not sent yet</span>,
  none: <span className="badge warn">No mobile number</span>,
};

/** The job messages for one day, and the reply of each person. */
function AutoMessages() {
  const s = store();
  const today = todayIso();
  // The newest day that has messages. If that day is over, the next day with a roster.
  const date = s.lastNoticeDay() >= today ? s.lastNoticeDay() : nextWorkDay(today, s.workDays());
  const notices = new Map(s.notices(date).map((n) => [n.personId, n]));
  const siteOf = namesById(s.sites());
  const onDay = s.assignments(mondayOf(date)).filter((a) => a.date === date);
  const rows = s.people().flatMap((p) => {
    const where = onDay.filter((a) => a.personId === p.id).map((a) => shortName(siteOf.get(a.siteId) ?? ""));
    const status: keyof typeof STATUS = !p.mobile ? "none" : (notices.get(p.id)?.status ?? "wait");
    return where.length > 0 ? [{ p, where: where.join(" and "), status }] : [];
  });
  const sent = notices.size > 0;
  const noReply = rows.filter((r) => r.status === "sent").length;
  const auto = `${dayName(addDays(date, -1))} at ${SEND_TIME}`;
  return (
    <section className="plan-side">
      <span className="badge tag">Stage 2 · Automatic messages</span>
      <h2>Messages for {longLabel(date)}</h2>
      <div className="muted" style={{ marginBottom: 6 }}>
        {sent ? `Sent by WhatsApp. The automatic time is ${auto}.` : `The planner sends these by WhatsApp on ${auto}.`}
      </div>
      {rows.map(({ p, where, status }) => (
        <div key={p.id} className="status-row">
          <Link href={`/mock-whatsapp/${p.id}`} aria-label={`Open the chat with ${p.name}`}>{p.name} · {where}</Link>
          {STATUS[status]}
        </div>
      ))}
      {rows.length === 0 && <div className="status-row muted">Nobody is on a site on this day.</div>}
      {rows.length > 0 && (!sent || noReply > 0) && (
        <form action={sendJobs} className="stack" style={{ marginTop: 8 }}>
          <input type="hidden" name="date" value={date} />
          <SubmitButton>{sent ? `Send again to ${noReply} ${noReply === 1 ? "person" : "people"}` : "Send these messages now"}</SubmitButton>
        </form>
      )}
      <div className="muted small" style={{ marginTop: 4 }}>
        If you change a job after {SEND_TIME}, the planner sends a new message to those people only. Click a name to see the chat. The chat is a mock.
      </div>
    </section>
  );
}

/** The work days of 2 weeks, from the Monday `week`. */
const twoWeeks = (week: string) => [week, addDays(week, 7)].flatMap((monday) => weekDays(monday, store().workDays()));

/** `kept` holds the values of the leave form that had an error, so the user does not type them again. */
function Planner({ week, add, error, kept }: { week: string; add?: string; error?: string; kept: { person?: string; from?: string; until?: string } }) {
  const s = store();
  const days = twoWeeks(week);
  const people = s.who();
  const sites = s.sites().map(({ id, name, color }) => ({ id, name, color }));
  const back = `/planner?week=${week}`;
  const person = (
    <div className="field">
      <label htmlFor="plan-person">Person</label>
      <select id="plan-person" name="person" className="input" defaultValue={kept.person} required>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
    </div>
  );
  return (
    <main className="page planner">
      <section className="plan-main">
        {add === "job" && (
          <form className="panel" action={addJob}>
            <h2>Add job</h2>
            <input type="hidden" name="week" value={week} />
            <div className="cols-2">
              {person}
              <div className="field">
                <label htmlFor="plan-site">Site</label>
                <select id="plan-site" name="site" className="input" required>{sites.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </div>
              <div className="field">
                <label htmlFor="plan-first">First day</label>
                <select id="plan-first" name="firstDay" className="input" required>{days.map((d) => <option key={d} value={d}>{longLabel(d)}</option>)}</select>
              </div>
              <div className="field">
                <label htmlFor="plan-days">Number of days</label>
                <input id="plan-days" name="days" type="number" inputMode="numeric" min={1} max={14} defaultValue={1} className="input" required />
              </div>
            </div>
            <div className="muted small">The person leaves all other sites on these days. The count has only work days.</div>
            <div className="cols-2"><Link className="btn" href={back}>Cancel</Link><SubmitButton>Save job</SubmitButton></div>
          </form>
        )}
        {add === "leave" && (
          <form className="panel" action={setLeave}>
            <h2>Add leave</h2>
            <input type="hidden" name="week" value={week} />
            {person}
            <div className="cols-2">
              <div className="field">
                <label htmlFor="plan-from">First day of leave</label>
                <input id="plan-from" name="leaveFrom" type="date" className="input" defaultValue={isIsoDate(kept.from) ? kept.from : todayIso()} />
              </div>
              <div className="field">
                <label htmlFor="plan-until">Last day of leave</label>
                <input id="plan-until" name="leaveUntil" type="date" className="input" defaultValue={isIsoDate(kept.until) ? kept.until : ""} />
              </div>
            </div>
            {error === "dates" && <div className="form-error" role="alert">The last day of the leave is before the first day. Change one of the dates.</div>}
            <div className="muted small">To end a leave, save with no last day.</div>
            <div className="cols-2"><Link className="btn" href={back}>Cancel</Link><SubmitButton>Save leave</SubmitButton></div>
          </form>
        )}
        <PlannerGrid days={days} people={people} sites={sites} assignments={s.assignments(week, 2)} />
      </section>
      <AutoMessages />
    </main>
  );
}

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ week?: string; add?: string; error?: string; person?: string; from?: string; until?: string }> }) {
  const { week: asked, add, error, ...kept } = await searchParams;
  const week = isIsoDate(asked) ? mondayOf(asked) : store().currentWeek();
  const days = twoWeeks(week);
  return (
    <OfficeShell
      active="planner"
      extra={
        <>
          <div className="week-switch">
            <Link className="btn ghost icon" aria-label="One week back" href={`/planner?week=${addDays(week, -7)}`}>&lsaquo;</Link>
            <span>{dateLabel(days[0])} to {dateLabel(days[days.length - 1])}</span>
            <Link className="btn ghost icon" aria-label="One week forward" href={`/planner?week=${addDays(week, 7)}`}>&rsaquo;</Link>
          </div>
          <Link className="btn ghost" href={`/planner?week=${week}&add=job`}>Add job</Link>
          <Link className="btn ghost" href={`/planner?week=${week}&add=leave`}>Add leave</Link>
        </>
      }
    >
      <Planner week={week} add={add} error={error} kept={kept} />
    </OfficeShell>
  );
}

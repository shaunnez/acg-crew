import { addDays, isWorkDay, longLabel, nzHolidays, todayIso, WEEK } from "@/lib/roster";
import { store } from "@/lib/store";
import { saveHolidays, saveWorkDays, saveWorkTypes } from "../actions";
import { OfficeShell } from "../office-shell";
import { SubmitButton } from "../submit-button";

export const metadata = { title: "Settings · ACG roster" };

/**
 * `result` is from the address: "saved" after a save of the days, "days" after a save with no day ticked, "types" after a save of the types of work,
 * "holidays" after a save of the public holidays.
 */
function WorkDays({ result }: { result?: "saved" | "days" | "types" | "holidays" }) {
  const work = store().workDays();
  const types = store().workTypes();
  const worked = store().holidaysWorked();
  // The public holidays of the next 12 months that are on a work day.
  const today = todayIso();
  const year = Number(today.slice(0, 4));
  const holidays = [...nzHolidays(year), ...nzHolidays(year + 1)].filter((h) => h.date >= today && h.date < addDays(today, 365) && isWorkDay(h.date, work));
  return (
    <main className="page">
      <div className="card-row">
        <form className="card" action={saveWorkDays}>
          <div>
            <h1>Work days</h1>
            <div className="sub">The days of the week that have a roster. The boards, the crew link, and the messages show only these days.</div>
          </div>
          <fieldset className="field" style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="sr-only">Work days</legend>
            <div className="pills">
              {WEEK.map(({ day, name }) => (
                <label key={day} className="pill"><input type="checkbox" name="day" value={day} defaultChecked={work.includes(day)} /><span>{name}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="muted small">If you take a day off this list, the people on that day stay in the data. They do not show. They show again when you tick the day again.</div>
          {result === "saved" && (
            <div className="strip ok" role="status">Saved. The work days are {WEEK.filter(({ day }) => work.includes(day)).map(({ name }) => name).join(", ")}.</div>
          )}
          {result === "days" && <div className="form-error" role="alert">Tick one day or more. Then save again.</div>}
          <SubmitButton className="btn primary big">Save work days</SubmitButton>
        </form>
        <form className="card" action={saveWorkTypes}>
          <div>
            <h1>Types of work</h1>
            <div className="sub">The site form shows one button for each type. Write one type on each line.</div>
          </div>
          <div className="field">
            <label htmlFor="work-types" className="sr-only">Types of work</label>
            <textarea id="work-types" name="types" className="input" style={{ height: 220 }} defaultValue={types.join("\n")} />
          </div>
          <div className="muted small">To remove a type, delete its line. A site that has the type keeps it.</div>
          {result === "types" && <div className="strip ok" role="status">Saved. The site form has {types.length} {types.length === 1 ? "type" : "types"} of work.</div>}
          <SubmitButton className="btn primary big">Save types of work</SubmitButton>
        </form>
        <form className="card" action={saveHolidays}>
          <div>
            <h1>Public holidays</h1>
            <div className="sub">Nobody works on a public holiday. The board does not let you put people on it. To work on a holiday, tick it and save.</div>
          </div>
          <fieldset className="field" style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="label" style={{ padding: 0, marginBottom: 6 }}>We work on these days</legend>
            <div className="stack">
              {holidays.map((h) => (
                <label key={`${h.date}|${h.name}`} className="pill">
                  <input type="hidden" name="shown" value={h.date} />
                  <input type="checkbox" name="work" value={h.date} defaultChecked={worked.includes(h.date)} />
                  <span>{longLabel(h.date)} · {h.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="muted small">A holiday on a weekend also gives a weekday off: &quot;(moved)&quot;. If your crew works that weekend day, tick the one that you work.</div>
          {result === "holidays" && <div className="strip ok" role="status">Saved. {worked.length > 0 ? "The board lets you put people on the ticked holidays." : "Nobody works on a public holiday."}</div>}
          <SubmitButton className="btn primary big">Save public holidays</SubmitButton>
        </form>
      </div>
    </main>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  return <OfficeShell active="settings"><WorkDays result={error === "days" ? "days" : saved === "types" || saved === "holidays" ? saved : saved ? "saved" : undefined} /></OfficeShell>;
}

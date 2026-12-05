import { WEEK } from "@/lib/roster";
import { store } from "@/lib/store";
import { saveWorkDays } from "../actions";
import { OfficeShell } from "../office-shell";
import { SubmitButton } from "../submit-button";

export const metadata = { title: "Settings · ACG roster" };

/** `result` is from the address: "saved" after a save, "days" after a save with no day ticked. */
function WorkDays({ result }: { result?: "saved" | "days" }) {
  const work = store().workDays();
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
      </div>
    </main>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  return <OfficeShell active="settings"><WorkDays result={error === "days" ? "days" : saved ? "saved" : undefined} /></OfficeShell>;
}

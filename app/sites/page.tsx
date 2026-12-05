import Link from "next/link";
import { longLabel, nextWorkDay, todayIso, WORK_TYPES } from "@/lib/roster";
import { store } from "@/lib/store";
import { archiveSite, saveSite } from "../actions";
import { OfficeShell } from "../office-shell";

function Sites({ editId }: { editId: number }) {
  const editing = store().sites().find((s) => s.id === editId);
  const v = editing ?? { name: "", address: "", work: WORK_TYPES[0], firstDay: nextWorkDay(todayIso()), days: 5, startTime: "7:00 am", shift: "day", note: "" };
  return (
    <main className="page">
      <div className="card-row">
        <form className="card" action={saveSite} key={editing?.id ?? "new"}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div>
            <h1>{editing ? "Change a site" : "Add a site"}</h1>
            <div className="sub">Only the name is needed. You can add the rest later.</div>
          </div>
          <div className="field">
            <label htmlFor="site-name">Site name</label>
            <input id="site-name" name="name" className="input" defaultValue={v.name} required autoFocus />
          </div>
          <div className="field">
            <label htmlFor="site-address">Address</label>
            <input id="site-address" name="address" className="input" placeholder="Type the street address" defaultValue={v.address} />
            <div className="muted small">The crew gets a map link from this.</div>
          </div>
          <fieldset className="field" style={{ border: 0, margin: 0, padding: 0 }}>
            <legend className="label" style={{ padding: 0, marginBottom: 6 }}>Type of work</legend>
            <div className="pills">
              {WORK_TYPES.map((work) => (
                <label key={work} className="pill"><input type="radio" name="work" value={work} defaultChecked={v.work === work} /><span>{work}</span></label>
              ))}
            </div>
          </fieldset>
          <div className="cols-3">
            <div className="field"><label htmlFor="first-day">First day</label><input id="first-day" name="firstDay" className="input" defaultValue={v.firstDay && longLabel(v.firstDay)} /></div>
            <div className="field"><label htmlFor="days">Days on site</label><input id="days" name="days" inputMode="numeric" className="input" defaultValue={v.days} /></div>
            <div className="field"><label htmlFor="start">Start time</label><input id="start" name="startTime" className="input" defaultValue={v.startTime} /></div>
          </div>
          <div className="cols-2" role="group" aria-label="Shift">
            <label className="pill"><input type="radio" name="shift" value="day" defaultChecked={v.shift !== "night"} /><span>Day shift</span></label>
            <label className="pill"><input type="radio" name="shift" value="night" defaultChecked={v.shift === "night"} /><span>Night shift</span></label>
          </div>
          <div className="field">
            <label htmlFor="site-note">Note for the crew <span className="optional">(optional)</span></label>
            <input id="site-note" name="note" className="input" placeholder="Park at the rear gate." defaultValue={v.note} />
          </div>
          {editing && (
            <div className="cols-2">
              <div className="field"><label htmlFor="site-bring">What to bring</label><input id="site-bring" name="bring" className="input" defaultValue={editing.bring} /></div>
              <div className="field"><label htmlFor="site-contact">Site contact</label><input id="site-contact" name="contact" className="input" defaultValue={editing.contact} /></div>
            </div>
          )}
          <div className="cols-2 push">
            <Link className="btn big" href="/">Cancel</Link>
            <button className="btn primary big">Save site</button>
          </div>
          {editing && <button className="btn danger" formAction={archiveSite}>Archive site</button>}
        </form>
      </div>
    </main>
  );
}

export default async function SitesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const editId = Number((await searchParams).edit);
  return <OfficeShell active="sites"><Sites editId={editId} /></OfficeShell>;
}

"use client";

import { Link } from "../link";
import { useActionState } from "react";
import { OTHER_WORK } from "@/lib/roster";
import type { SiteInput } from "@/lib/store";
import { archiveSite, saveSite } from "../actions";
import { ConfirmButton } from "../confirm-button";
import { SubmitButton } from "../submit-button";

/** The form to add a site (`editId` 0) or to change a site. `types` are the types of work of the office. `week` is the week of the board that the user came from, or "". */
export function SiteForm({ site, types, editId, week }: { site: SiteInput; types: string[]; editId: number; week: string }) {
  const [state, save] = useActionState(saveSite, undefined);
  // After an error, the fields show the values that the user typed.
  const v = state?.values ?? site;
  const editing = editId > 0;
  // A site can have a type that is not in the list now. The form shows that type too.
  const shown = v.work && !types.includes(v.work) ? [...types, v.work] : types;
  return (
    <form className="card split-form" action={save}>
      {editing && <input type="hidden" name="id" value={editId} />}
      {week && <input type="hidden" name="week" value={week} />}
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
      <fieldset className="field work-field" style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className="label" style={{ padding: 0, marginBottom: 6 }}>Type of work</legend>
        <div className="pills">
          {shown.map((work) => (
            <label key={work} className="pill"><input type="radio" name="work" value={work} defaultChecked={v.work === work} /><span>{work}</span></label>
          ))}
          <label className="pill"><input type="radio" name="work" value={OTHER_WORK} /><span>Other</span></label>
        </div>
        {/* The CSS shows this field only while "Other" is the choice. */}
        <div className="field other-work">
          <label htmlFor="other-work">Other type of work</label>
          <input id="other-work" name="otherWork" className="input" maxLength={40} placeholder="Type the work, for example Coating" />
          <div className="muted small">The next site form shows this type as a button. To change the buttons, open &quot;Settings&quot;.</div>
        </div>
      </fieldset>
      <div className="cols-3">
        <div className="field"><label htmlFor="first-day">First day</label><input id="first-day" name="firstDay" type="date" className="input" defaultValue={v.firstDay} /></div>
        <div className="field"><label htmlFor="days">Days on site</label><input id="days" name="days" type="number" min={1} inputMode="numeric" className="input" defaultValue={v.days} /></div>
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
      <div className="cols-2">
        <div className="field"><label htmlFor="site-bring">What to bring</label><input id="site-bring" name="bring" className="input" defaultValue={v.bring} /></div>
        <div className="field"><label htmlFor="site-contact">Site contact</label><input id="site-contact" name="contact" className="input" defaultValue={v.contact} /></div>
      </div>
      {state && <div className="form-error" role="alert">{state.error}</div>}
      <div className="cols-2 push">
        <Link className="btn big" href={week ? `/?week=${week}` : "/"}>Cancel</Link>
        <SubmitButton className="btn primary big">Save site</SubmitButton>
      </div>
      {editing && (
        // The archive does not need a correct form, so it skips the field checks.
        <ConfirmButton ask="Archive this site? It goes off all weeks. You can put it back from this page." yes="Yes, archive" formAction={archiveSite} formNoValidate>Archive site</ConfirmButton>
      )}
    </form>
  );
}

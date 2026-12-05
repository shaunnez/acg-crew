"use client";

import { useActionState, useState } from "react";
import { longLabel } from "@/lib/roster";
import type { Person } from "@/lib/store";
import { addPeopleList, addPerson, archivePerson, restorePerson, savePerson, type PersonResult } from "../actions";
import { ConfirmButton } from "../confirm-button";
import { SubmitButton } from "../submit-button";

const FIRST = 6;

/** The result of an action. After an error, `typed` is the form as the user sent it. Then the form shows the same text again. */
type State = PersonResult & { typed?: FormData };
const typed = (state: State, key: string, start = "") => String(state.typed?.get(key) ?? start);

/** The form to change one person. */
function EditPerson({ person: p, onClose }: { person: Person; onClose: () => void }) {
  const [saved, save] = useActionState(async (_before: State, form: FormData): Promise<State> => {
    const result = await savePerson(form);
    if (result.error) return { ...result, typed: form };
    onClose();
    return result;
  }, {});
  return (
    <form className="panel person-edit" style={{ marginBottom: 10 }} action={save}>
      <input type="hidden" name="id" value={p.id} />
      <div className="cols-2">
        <div className="field"><label htmlFor={`name-${p.id}`}>Name</label><input id={`name-${p.id}`} name="name" className="input" defaultValue={typed(saved, "name", p.name)} autoComplete="off" required /></div>
        <div className="field"><label htmlFor={`mobile-${p.id}`}>Mobile</label><input id={`mobile-${p.id}`} name="mobile" type="tel" className="input" defaultValue={typed(saved, "mobile", p.mobile)} autoComplete="off" /></div>
        <div className="field"><label htmlFor={`from-${p.id}`}>First day of leave</label><input id={`from-${p.id}`} name="leaveFrom" type="date" className="input" defaultValue={typed(saved, "leaveFrom", p.leaveFrom)} /></div>
        <div className="field"><label htmlFor={`leave-${p.id}`}>Last day of leave</label><input id={`leave-${p.id}`} name="leaveUntil" type="date" className="input" defaultValue={typed(saved, "leaveUntil", p.leaveUntil)} /></div>
      </div>
      {saved.error && <div className="form-error" role="alert">{saved.error}</div>}
      <div className="cols-3">
        <SubmitButton>Save</SubmitButton>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <ConfirmButton
          ask={`Remove ${p.name}? ${p.name} goes off all weeks. You can put ${p.name} back from this page.`} yes="Yes, remove"
          formAction={async (form) => { await archivePerson(form); onClose(); }}
        >
          Remove person
        </ConfirmButton>
      </div>
    </form>
  );
}

/** The people who were removed, with a button to put each person back. */
function RemovedPeople({ removed }: { removed: { id: number; name: string }[] }) {
  const [result, restore] = useActionState((_before: PersonResult, form: FormData) => restorePerson(form), {});
  return (
    <>
      <div className="label">Removed people</div>
      {result.error && <div className="form-error" role="alert">{result.error}</div>}
      <div>
        {removed.map((p) => (
          <form key={p.id} className="list-row" action={restore}>
            <input type="hidden" name="id" value={p.id} />
            <div className="grow name">{p.name}</div>
            <SubmitButton className="btn small" aria-label={`Put ${p.name} back`}>Put back</SubmitButton>
          </form>
        ))}
      </div>
    </>
  );
}

export function PeopleList({ people, removed, leaders, today }: { people: Person[]; removed: { id: number; name: string }[]; leaders: number[]; today: string }) {
  const [openId, setOpenId] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [paste, setPaste] = useState(false);
  // The form "Add person" and the form "Paste a list of names" share one result. The card shows one line, for the newest add.
  const [added, add] = useActionState(async (_before: State, form: FormData): Promise<State> => {
    const result = await (form.has("names") ? addPeopleList(form) : addPerson(form));
    if (!result.ok) return { ...result, typed: form };
    // A new person goes to the end of the list. The full list shows the new person.
    setShowAll(true);
    setPaste(false);
    return result;
  }, {});
  const shown = showAll ? people : people.slice(0, FIRST);

  return (
    <div className="split">
      <section className="card split-form">
        <div>
          <h1>Add a person</h1>
          <div className="sub">A name and a mobile number. That is all.</div>
        </div>
        <form action={add} className="stack">
          <div className="cols-2">
            <div className="field"><label htmlFor="p-name">Name</label><input id="p-name" name="name" className="input" placeholder="First name" defaultValue={typed(added, "name")} autoComplete="off" required /></div>
            <div className="field"><label htmlFor="p-mobile">Mobile</label><input id="p-mobile" name="mobile" type="tel" className="input" placeholder="021 000 0000" defaultValue={typed(added, "mobile")} autoComplete="off" /></div>
          </div>
          <div className="cols-2">
            <SubmitButton className="btn primary mid">Add person</SubmitButton>
            <button type="button" className="btn mid" aria-expanded={paste} onClick={() => setPaste(!paste)}>Paste a list of names</button>
          </div>
        </form>
        {added.ok && <div className="strip ok" role="status">{added.ok}</div>}
        {added.error && <div className="form-error" role="alert">{added.error}</div>}
        {paste && (
          <form className="stack" action={add}>
            <label htmlFor="p-names" className="label">Names, one on each line</label>
            <textarea id="p-names" name="names" className="input" defaultValue={typed(added, "names")} autoComplete="off" required />
            <SubmitButton>Add these names</SubmitButton>
          </form>
        )}
      </section>

      <section className="card split-list">
        <h2>People on the team · {people.length}</h2>
        <div>
          {people.length === 0 && <div className="list-row muted">No people yet. Add the first person with the form.</div>}
          {shown.map((p) => {
            const onLeave = p.leaveUntil >= today;
            return (
              <div key={p.id}>
                <div className="list-row">
                  <div className="grow">
                    <div className="name">{p.name}</div>
                    {onLeave ? <div className="detail warn">On leave {p.leaveFrom > today ? `from ${longLabel(p.leaveFrom)} ` : ""}to {longLabel(p.leaveUntil)}</div>
                      : !p.mobile ? <div className="detail warn">No mobile number. Messages cannot reach {p.name}.</div>
                      : <div className="detail">{p.mobile}{leaders.includes(p.id) ? " · Leading hand" : ""}</div>}
                  </div>
                  {!p.mobile && !onLeave ? (
                    <button className="btn dark small" onClick={() => setOpenId(p.id)}>Add mobile</button>
                  ) : (
                    <>
                      <button className="btn small" onClick={() => setOpenId(p.id)}>{onLeave ? "Change leave" : "Add leave"}</button>
                      <button className="btn small" aria-label={`Edit ${p.name}`} onClick={() => setOpenId(p.id)}>Edit</button>
                    </>
                  )}
                </div>
                {openId === p.id && <EditPerson person={p} onClose={() => setOpenId(0)} />}
              </div>
            );
          })}
        </div>
        {people.length > FIRST && (
          <button className="btn mid push" style={{ fontWeight: 700 }} onClick={() => setShowAll(!showAll)}>
            {showAll ? `Show the first ${FIRST} people` : `Show all ${people.length} people`}
          </button>
        )}
        {removed.length > 0 && <RemovedPeople removed={removed} />}
      </section>
    </div>
  );
}

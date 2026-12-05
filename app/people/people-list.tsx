"use client";

import { useState } from "react";
import { longLabel } from "@/lib/roster";
import type { Person } from "@/lib/store";
import { addPeopleList, addPerson, archivePerson, savePerson } from "../actions";

const FIRST = 6;

export function PeopleList({ people, leaders, today }: { people: Person[]; leaders: number[]; today: string }) {
  const [openId, setOpenId] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [paste, setPaste] = useState(false);
  const shown = showAll ? people : people.slice(0, FIRST);

  return (
    <section className="card">
      <div>
        <h1>People</h1>
        <div className="sub">A name and a mobile number. That is all.</div>
      </div>

      <div className="panel">
        <form action={addPerson} className="stack">
          <div className="cols-2">
            <div className="field"><label htmlFor="p-name">Name</label><input id="p-name" name="name" className="input" placeholder="First name" required /></div>
            <div className="field"><label htmlFor="p-mobile">Mobile</label><input id="p-mobile" name="mobile" type="tel" className="input" placeholder="021 000 0000" /></div>
          </div>
          <div className="cols-2">
            <button className="btn primary" style={{ height: 48, fontSize: 15 }}>Add person</button>
            <button type="button" className="btn" style={{ height: 48, fontSize: 15 }} aria-expanded={paste} onClick={() => setPaste(!paste)}>Paste a list of names</button>
          </div>
        </form>
        {paste && (
          <form className="stack" action={async (form) => { await addPeopleList(form); setPaste(false); }}>
            <label htmlFor="p-names" className="label">Names, one on each line</label>
            <textarea id="p-names" name="names" className="input" required />
            <button className="btn primary">Add these names</button>
          </form>
        )}
      </div>

      <div className="label">On the team</div>
      <div>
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
              {openId === p.id && (
                <form className="panel" style={{ marginBottom: 10 }} action={async (form) => { await savePerson(form); setOpenId(0); }}>
                  <input type="hidden" name="id" value={p.id} />
                  <div className="cols-2">
                    <div className="field"><label htmlFor={`name-${p.id}`}>Name</label><input id={`name-${p.id}`} name="name" className="input" defaultValue={p.name} required /></div>
                    <div className="field"><label htmlFor={`mobile-${p.id}`}>Mobile</label><input id={`mobile-${p.id}`} name="mobile" type="tel" className="input" defaultValue={p.mobile} /></div>
                    <div className="field"><label htmlFor={`from-${p.id}`}>First day of leave</label><input id={`from-${p.id}`} name="leaveFrom" type="date" className="input" defaultValue={p.leaveFrom} /></div>
                    <div className="field"><label htmlFor={`leave-${p.id}`}>Last day of leave</label><input id={`leave-${p.id}`} name="leaveUntil" type="date" className="input" defaultValue={p.leaveUntil} /></div>
                  </div>
                  <div className="cols-3">
                    <button className="btn primary">Save</button>
                    <button type="button" className="btn" onClick={() => setOpenId(0)}>Cancel</button>
                    <button className="btn danger" formAction={archivePerson}>Remove person</button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
      {people.length > FIRST && (
        <button className="btn push" style={{ height: 48, fontSize: 15, fontWeight: 700 }} onClick={() => setShowAll(!showAll)}>
          {showAll ? `Show the first ${FIRST} people` : `Show all ${people.length} people`}
        </button>
      )}
    </section>
  );
}

import { officeToken, origin } from "@/lib/auth";
import { store } from "@/lib/store";
import { makeNewLinks, removeDevice, saveCrewWords, textOfficeLink } from "../actions";
import { ConfirmButton } from "../confirm-button";
import { OfficeShell } from "../office-shell";
import { SubmitButton } from "../submit-button";
import { CrewLink } from "./copy-button";

export const metadata = { title: "Who can use it · ACG roster" };

/** `done` and `error` are the result of the last form, from the address. */
async function Access({ done, error }: { done?: string; error?: string }) {
  const s = store();
  const crewLink = `${await origin()}/c/${s.tokens().crew}`;
  const mine = await officeToken();
  const devices = s.devices();
  return (
    <main className="page">
      <div className="card-row">
        <section className="card access">
          <div>
            <h1>Who can use the board</h1>
            <div className="sub">No passwords. No accounts. Two links.</div>
          </div>
          {done === "links" && <div className="strip ok" role="status">New links are ready. Send the new crew link to the WhatsApp group.</div>}

          <div className="panel big">
            <div className="between"><h2>Crew link</h2><span className="badge look">Can look only</span></div>
            <div>For the WhatsApp group. Anyone with this link sees the board. They cannot change it.</div>
            <CrewLink link={crewLink} />
            {done === "words" && <div className="strip ok" role="status">The crew link has your words now. The old crew link stopped. Send the new crew link to the WhatsApp group.</div>}
            {error === "words" && <div className="strip warn" role="alert">Those words cannot be the crew link. Use 4 to 40 letters and numbers. You can put &quot;-&quot; between words, for example &quot;acg-crew-2027&quot;.</div>}
            <label htmlFor="crew-words" className="label" style={{ marginTop: 4 }}>Choose the words at the end of the crew link</label>
            <form className="link-row" action={saveCrewWords}>
              <input id="crew-words" name="words" className="input" placeholder="acg-crew-2027" autoComplete="off" autoCapitalize="none" spellCheck={false} minLength={4} maxLength={40} required />
              <SubmitButton className="btn mid">Change the link</SubmitButton>
            </form>
            <div className="muted small">The old crew link stops when you change it. A person who guesses the words can see the roster. Use words that are not easy to guess.</div>
          </div>

          <div className="panel big">
            <div className="between"><h2>Office link</h2><span className="badge warn">Can change the board</span></div>
            <div>Only for people who make the roster. Open it one time and press Yes. The phone or computer then stays signed in.</div>
            <form className="link-row" action={textOfficeLink}>
              <label htmlFor="office-mobile" className="sr-only">Mobile number</label>
              <input id="office-mobile" name="mobile" type="tel" className="input" placeholder="Mobile number" autoComplete="off" required />
              <SubmitButton className="btn primary mid">Text the link</SubmitButton>
            </form>
            <div className="label" style={{ marginTop: 4 }}>Can change the board now</div>
            <div className="devices">
              {devices.length === 0 && <div className="list-row muted" style={{ minHeight: 52 }}>No devices yet.</div>}
              {devices.map((d) => {
                // The label is "Sam · Mac · Chrome". An old label has no name.
                const [device, ...rest] = d.label.split(" · ");
                return (
                  <div key={d.id} className="list-row" style={{ minHeight: 52 }}>
                    <div className="grow"><strong>{device}</strong>{rest.length > 0 && ` · ${rest.join(" · ")}`}</div>
                    {d.token === mine ? <span className="muted small">You</span> : (
                      <form action={removeDevice}>
                        <input type="hidden" name="id" value={d.id} />
                        <ConfirmButton className="btn small" ask="Remove this device? This also makes a new office link." yes="Yes, remove">
                          Remove<span className="sr-only"> {d.label}</span>
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="muted small">When you remove a device, the app also makes a new office link.</div>
          </div>

          <div className="outline push">
            <div style={{ flex: "1 1 130px" }}>
              <div className="label">Did a link get out?</div>
              <div className="muted" style={{ fontSize: 14 }}>Make new links. The old links stop at once.</div>
            </div>
            <form action={makeNewLinks}>
              <ConfirmButton className="btn danger mid" ask="Make new links? The old crew link stops. All other devices are signed out." yes="Yes, make new links">Make new links</ConfirmButton>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const { done, error } = await searchParams;
  return <OfficeShell active="access"><Access done={done} error={error} /></OfficeShell>;
}

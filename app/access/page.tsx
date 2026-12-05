import { officeToken, origin } from "@/lib/auth";
import { store } from "@/lib/store";
import { makeNewLinks, removeDevice, textOfficeLink } from "../actions";
import { OfficeShell } from "../office-shell";
import { CopyButton } from "./copy-button";

async function Access() {
  const s = store();
  const crewLink = `${await origin()}/c/${s.tokens().crew}`;
  const mine = await officeToken();
  return (
    <main className="page">
      <div className="card-row">
        <section className="card">
          <div>
            <h1>Who can use the board</h1>
            <div className="sub">No passwords. No accounts. Two links.</div>
          </div>

          <div className="panel" style={{ borderRadius: 12, padding: 16 }}>
            <div className="between"><h2>Crew link</h2><span className="badge look">Can look only</span></div>
            <div>For the WhatsApp group. Anyone with this link sees the board. They cannot change it.</div>
            <div className="link-row">
              <label htmlFor="crew-link" className="sr-only">Crew link</label>
              <input id="crew-link" className="input" style={{ fontSize: 15 }} readOnly value={crewLink} />
              <CopyButton text={crewLink} />
            </div>
          </div>

          <div className="panel" style={{ borderRadius: 12, padding: 16 }}>
            <div className="between"><h2>Office link</h2><span className="badge warn">Can change the board</span></div>
            <div>Only for people who make the roster. Open it once. The phone or computer then stays signed in.</div>
            <form className="link-row" action={textOfficeLink}>
              <label htmlFor="office-mobile" className="sr-only">Mobile number</label>
              <input id="office-mobile" name="mobile" type="tel" className="input" style={{ fontSize: 15 }} placeholder="Mobile number" required />
              <button className="btn primary" style={{ height: 48, padding: "0 18px", fontSize: 15 }}>Text the link</button>
            </form>
            <div className="label" style={{ marginTop: 4 }}>Can change the board now</div>
            <div className="devices">
              {s.devices().map((d) => {
                const [device, ...rest] = d.label.split(" · ");
                return (
                  <div key={d.id} className="list-row" style={{ minHeight: 52 }}>
                    <div className="grow"><strong>{device}</strong> · {rest.join(" · ")}</div>
                    {d.token === mine ? <span className="muted small">You</span> : (
                      <form action={removeDevice}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="btn small" aria-label={`Remove ${d.label}`}>Remove</button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="outline push">
            <div style={{ flexGrow: 1 }}>
              <div className="label">Did a link get out?</div>
              <div className="muted" style={{ fontSize: 14 }}>Make new links. The old links stop at once.</div>
            </div>
            <form action={makeNewLinks}><button className="btn danger" style={{ height: 48, padding: "0 14px" }}>Make new links</button></form>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function AccessPage() {
  return <OfficeShell active="access"><Access /></OfficeShell>;
}

import { longLabel, todayIso } from "@/lib/roster";
import { store } from "@/lib/store";
import { Link } from "../link";
import { OfficeShell } from "../office-shell";

export const metadata = { title: "Days on site · ACG roster" };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** For each site: the days that have a crew, compared with "Days on site" from the site form. */
function Days() {
  const s = store();
  const today = todayIso();
  const sites = s.sites();
  const used = new Map(s.siteDays(today).map((d) => [d.siteId, d]));
  return (
    <main className="page">
      <div className="card-row">
        <section className="card">
          <div>
            <h1>Days on site</h1>
            <div className="sub">The days that each site has a crew, and the days that you planned. A person day is one person on site for one day.</div>
          </div>
          {sites.length === 0 && <div className="muted">No sites yet. <Link href="/sites">Add a site</Link></div>}
          {sites.map((site) => {
            const { done = 0, ahead = 0, personDays = 0 } = used.get(site.id) ?? {};
            const total = done + ahead;
            const most = Math.max(site.days, total);
            return (
              <div key={site.id} className="list-row site-days">
                <div className="between">
                  <Link className="name" href={`/sites?edit=${site.id}`}>{site.name}</Link>
                  <strong>{total} of {count(site.days, "day", "days")}</strong>
                </div>
                {/* Dark: days to today. Light: days after today. Empty: planned days with no crew. */}
                <div className="meter" aria-hidden>
                  <span className="done" style={{ width: `${(done / most) * 100}%` }} />
                  <span className="ahead" style={{ width: `${(ahead / most) * 100}%` }} />
                </div>
                <div className="detail">
                  {[
                    site.firstDay && `First day ${longLabel(site.firstDay)}`,
                    `${done} done`,
                    `${ahead} to come`,
                    count(personDays, "person day", "person days"),
                  ].filter(Boolean).join(" · ")}
                </div>
                {total > site.days ? <div className="detail warn">{count(total - site.days, "day", "days")} more than the plan.</div>
                  : total < site.days ? <div className="detail">{count(site.days - total, "planned day has", "planned days have")} no crew yet.</div>
                  : <div className="detail">All planned days have a crew.</div>}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

export default function DaysPage() {
  return <OfficeShell active="days"><Days /></OfficeShell>;
}

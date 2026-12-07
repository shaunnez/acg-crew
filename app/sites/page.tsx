import { Link } from "../link";
import { isIsoDate, longLabel, nextWorkDay, todayIso } from "@/lib/roster";
import { store, type SiteInput } from "@/lib/store";
import { restoreSite } from "../actions";
import { OfficeShell } from "../office-shell";
import { SubmitButton } from "../submit-button";
import { SiteForm } from "./site-form";

export const metadata = { title: "Sites · ACG roster" };

function Sites({ editId, week }: { editId: number; week: string }) {
  const s = store();
  const sites = s.sites();
  const archived = s.archivedSites();
  const editing = sites.find((s) => s.id === editId);
  const types = s.workTypes();
  const fresh: SiteInput = { name: "", address: "", work: types[0] ?? "", firstDay: nextWorkDay(todayIso(), s.workDays()), days: 5, startTime: "7:00 am", shift: "day", note: "", bring: "", contact: "" };
  return (
    <main className="page">
      <div className="split">
        <SiteForm key={editing?.id ?? "new"} site={editing ?? fresh} types={types} editId={editing?.id ?? 0} week={week} />
        <section className="card split-list">
          <h2>Sites</h2>
          {sites.length === 0 ? <div className="muted">No sites yet. Add the first site with the form.</div> : (
            <div>
              {sites.map((s) => (
                <div key={s.id} className={`list-row${s.id === editing?.id ? " editing" : ""}`}>
                  <div className="grow">
                    <div className="name">{s.name}</div>
                    <div className="detail">{[s.work, s.startTime, s.address].filter(Boolean).join(" · ")}</div>
                  </div>
                  {/* A wide screen has room for the dates. */}
                  <div className="facts">
                    {s.firstDay && <div>From {longLabel(s.firstDay)}</div>}
                    {s.days > 0 && <div>{s.days} {s.days === 1 ? "day" : "days"} planned</div>}
                  </div>
                  <Link className="btn small" href={`/sites?edit=${s.id}${week && `&week=${week}`}`} aria-label={`Edit ${s.name}`}>Edit</Link>
                </div>
              ))}
            </div>
          )}
          {archived.length > 0 && (
            <>
              <div className="label">Archived sites</div>
              <div>
                {archived.map((s) => (
                  <div key={s.id} className="list-row">
                    <div className="grow">
                      <div className="name">{s.name}</div>
                      <div className="detail">{s.address}</div>
                    </div>
                    <form action={restoreSite}>
                      <input type="hidden" name="id" value={s.id} />
                      <SubmitButton className="btn small" aria-label={`Put back ${s.name}`}>Put back</SubmitButton>
                    </form>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default async function SitesPage({ searchParams }: { searchParams: Promise<{ edit?: string; week?: string }> }) {
  const { edit, week } = await searchParams;
  return <OfficeShell active="sites"><Sites editId={Number(edit)} week={isIsoDate(week) ? week : ""} /></OfficeShell>;
}

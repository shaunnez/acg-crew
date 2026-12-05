import { OfficeShell } from "../office-shell";

export default function PlannerPage() {
  return (
    <OfficeShell active="planner">
      <main className="page">
        <div className="card-row">
          <section className="card">
            <h1>Two weeks by person</h1>
            <p>This screen is not in stage 1. Use &quot;Week by site&quot; for now.</p>
          </section>
        </div>
      </main>
    </OfficeShell>
  );
}

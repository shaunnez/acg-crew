import Link from "next/link";
import { isOffice } from "@/lib/auth";
import { addDays, longLabel } from "@/lib/roster";
import { store } from "@/lib/store";
import { copyLastWeek } from "./actions";

const TABS = [
  { key: "board", href: "/", label: "Week by site" },
  { key: "planner", href: "/planner", label: "Two weeks by person" },
  { key: "sites", href: "/sites", label: "Sites" },
  { key: "people", href: "/people", label: "People" },
  { key: "access", href: "/access", label: "Who can use it" },
];

export function NoAccess() {
  return (
    <main className="page">
      <div className="card-row">
        <div className="card">
          <h1>Open the office link</h1>
          <p>This page changes the roster. Open the office link on this device one time. Then this device stays signed in.</p>
          {process.env.NODE_ENV !== "production" && (
            <a className="btn primary big" href={`/o/${store().tokens().office}`}>Local test: open the office link</a>
          )}
        </div>
      </div>
    </main>
  );
}

/** Shows a page only on a device that opened the office link. With `active`, it adds the blue bar and the tabs. */
export async function OfficeShell(props: {
  /** The tab to mark. The setup pages are a card with no bar, so they do not set this. */
  active?: "board" | "planner";
  /** Set on the week board. Adds the week switch and the week buttons. */
  week?: string;
  children: React.ReactNode;
}) {
  if (!(await isOffice())) return <NoAccess />;
  const { active, week, children } = props;
  if (!active) return children;
  return (
    <>
      {/* The phone board has its own top row, as in the design. */}
      <div className={week ? "desktop-only" : undefined}>
        <header className="bar">
          <div className="bar-group bar-left">
            <h1>ACG roster</h1>
            {week && (
              <div className="week-switch">
                <Link className="btn ghost icon" aria-label="Previous week" href={`/?week=${addDays(week, -7)}`}>&lsaquo;</Link>
                <span>Week of {longLabel(week)}</span>
                <Link className="btn ghost icon" aria-label="Next week" href={`/?week=${addDays(week, 7)}`}>&rsaquo;</Link>
              </div>
            )}
          </div>
          {week && (
            <div className="bar-group">
              <form action={copyLastWeek}>
                <input type="hidden" name="week" value={week} />
                <button className="btn ghost">Copy last week</button>
              </form>
              <Link className="btn amber" href={`/send?week=${week}`}>Send to WhatsApp group</Link>
            </div>
          )}
        </header>
        <nav className="tabs">
          {TABS.map((tab) => (
            <Link key={tab.key} href={tab.href} className={tab.key === active ? "active" : undefined}>{tab.label}</Link>
          ))}
        </nav>
      </div>
      {children}
    </>
  );
}

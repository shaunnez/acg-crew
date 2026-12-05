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

/** Shows a page only on a device that opened the office link. It adds the blue bar and the tabs, so each page has a way to each other page. */
export async function OfficeShell(props: {
  /** The tab to mark. "Send to WhatsApp group" is not a tab, so it does not set this. */
  active?: "board" | "planner" | "sites" | "people" | "access";
  /** Set on the week board. Adds the week switch and the week buttons. */
  week?: string;
  /** More controls for the right side of the bar. */
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!(await isOffice())) return <NoAccess />;
  const { active, week, extra, children } = props;
  // The setup pages have their own main heading in the card.
  const Title = active === "board" || active === "planner" ? "h1" : "div";
  return (
    <>
      <div>
        {/* The phone board has its own top row, as in the design. The tabs stay, so a phone can reach each page. */}
        <header className={week ? "bar desktop-only" : "bar"}>
          <div className="bar-group bar-left">
            <Title className="brand">ACG roster</Title>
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
          {extra && <div className="bar-group">{extra}</div>}
        </header>
        <nav className="tabs" aria-label="Pages">
          {TABS.map((tab) => (
            <Link key={tab.key} href={tab.href} className={tab.key === active ? "active" : undefined} aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>
          ))}
        </nav>
      </div>
      {children}
    </>
  );
}

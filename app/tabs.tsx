"use client";

import { Link } from "./link";

const TABS = [
  { key: "board", href: "/", label: "Week by site" },
  { key: "planner", href: "/planner", label: "Two weeks by person" },
  { key: "days", href: "/days", label: "Days on site" },
  { key: "sites", href: "/sites", label: "Sites" },
  { key: "people", href: "/people", label: "People" },
  { key: "access", href: "/access", label: "Who can use it" },
  { key: "settings", href: "/settings", label: "Settings" },
  { key: "help", href: "/help", label: "Help" },
] as const;
export type Tab = (typeof TABS)[number]["key"];

/** The tabs of the office pages. On a phone they are one row that scrolls to the side. So the tab of this page moves into view. */
export function Tabs({ active }: { active?: Tab }) {
  return (
    <nav className="tabs" aria-label="Pages">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={tab.key === active ? "active" : undefined}
          aria-current={tab.key === active ? "page" : undefined}
          ref={tab.key === active ? (link) => { link?.scrollIntoView({ block: "nearest", inline: "center" }); } : undefined}
        >{tab.label}</Link>
      ))}
    </nav>
  );
}

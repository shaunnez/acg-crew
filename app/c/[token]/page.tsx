import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { origin } from "@/lib/auth";
import { addDays, isIsoDate, mondayOf, todayIso } from "@/lib/roster";
import { store } from "@/lib/store";
import { CrewView } from "./crew-view";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ week?: string; tab?: string; day?: string }> };

/** WhatsApp shows the picture of the board below a message that has the crew link. A link that stopped gets no picture. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const title = "Roster · ACG";
  const { token } = await props.params;
  if (token !== store().tokens().crew) return { title };
  const { week } = await props.searchParams;
  const description = "Who is on which site. Tap for the latest roster.";
  const picture = `${await origin()}/api/week/${token}${isIsoDate(week) ? `?week=${mondayOf(week)}` : ""}`;
  return { title, description, openGraph: { title, description, images: [picture] } };
}

/** The crew link. It shows the roster. It has no way to change data. */
export default async function CrewPage(props: Props) {
  const { token } = await props.params;
  const s = store();
  if (token !== s.tokens().crew) notFound();
  const asked = await props.searchParams;
  const today = todayIso();
  // An old WhatsApp message can ask for an old week. Then the page shows the current week. The crew can look 4 weeks ahead at most.
  const firstWeek = s.currentWeek(today);
  const lastWeek = addDays(firstWeek, 28);
  const want = isIsoDate(asked.week) ? mondayOf(asked.week) : firstWeek;
  const week = want < firstWeek ? firstWeek : want > lastWeek ? lastWeek : want;
  const crewWeek = s.crewWeek(week);
  const days = crewWeek.days;
  return (
    <CrewView
      week={crewWeek} days={days} today={today} token={token} firstWeek={firstWeek} lastWeek={lastWeek}
      tab={asked.tab === "all" || asked.tab === "mine" ? asked.tab : "week"} day={days.find((d) => d === asked.day)}
    />
  );
}

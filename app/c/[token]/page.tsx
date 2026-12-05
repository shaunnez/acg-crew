import { notFound } from "next/navigation";
import { addDays, isIsoDate, mondayOf, todayIso } from "@/lib/roster";
import { store } from "@/lib/store";
import { CrewView } from "./crew-view";

export const metadata = { title: "Roster · ACG" };

/** The crew link. It shows the roster. It has no way to change data. */
export default async function CrewPage(props: { params: Promise<{ token: string }>; searchParams: Promise<{ week?: string; tab?: string; day?: string }> }) {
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
      week={crewWeek} days={days} today={today} path={`/c/${token}`} firstWeek={firstWeek} lastWeek={lastWeek}
      tab={asked.tab === "mine" ? "mine" : "all"} day={days.find((d) => d === asked.day)}
    />
  );
}

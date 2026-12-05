import { notFound } from "next/navigation";
import { currentWeek, isIsoDate, mondayOf, todayIso, weekDays } from "@/lib/roster";
import { store } from "@/lib/store";
import { CrewView } from "./crew-view";

/** The crew link. It shows the roster. It has no way to change data. */
export default async function CrewPage(props: { params: Promise<{ token: string }>; searchParams: Promise<{ week?: string }> }) {
  const { token } = await props.params;
  const s = store();
  if (token !== s.tokens().crew) notFound();
  const asked = (await props.searchParams).week;
  const today = todayIso();
  const week = isIsoDate(asked) ? mondayOf(asked) : currentWeek(today);
  return <CrewView key={week} week={s.crewWeek(week)} days={weekDays(week)} today={today} />;
}

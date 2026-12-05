import { isIsoDate, mondayOf, todayIso, weekDays } from "@/lib/roster";
import { store } from "@/lib/store";
import { Board } from "./board";
import { OfficeShell } from "./office-shell";
import { PhoneBoard } from "./phone-board";

function WeekBoard({ week, day }: { week: string; day?: string }) {
  const s = store();
  const days = weekDays(week);
  const data = {
    days,
    initialDay: day && days.includes(day) ? day : days.includes(todayIso()) ? todayIso() : days[0],
    sites: s.sites(),
    // The board needs no mobile numbers, so they stay on the server.
    people: s.people().map(({ id, name, leaveUntil }) => ({ id, name, leaveUntil })),
    crews: s.crews(),
    assignments: s.assignments(week),
  };
  return (
    <>
      {/* The key resets the selected day when the week changes. */}
      <div className="desktop-only"><Board key={data.initialDay} {...data} /></div>
      <div className="phone-only"><PhoneBoard key={data.initialDay} {...data} /></div>
    </>
  );
}

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ week?: string; day?: string }> }) {
  const { week: asked, day } = await searchParams;
  const week = mondayOf(isIsoDate(asked) ? asked : todayIso());
  return (
    <OfficeShell active="board" week={week}>
      <WeekBoard week={week} day={day} />
    </OfficeShell>
  );
}

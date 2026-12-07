import type { Metadata } from "next";
import { activeDays, addDays, isIsoDate, mondayOf, nextWorkDay, previousWorkDay, todayIso, weekDays } from "@/lib/roster";
import { store } from "@/lib/store";
import { Board, type Note } from "./board";
import { OfficeShell } from "./office-shell";
import { PhoneBoard } from "./phone-board";

export const metadata: Metadata = { title: "Week by site · ACG roster" };

function WeekBoard({ week, day, copied }: { week: string; day?: string; copied?: string }) {
  const s = store();
  const work = s.workDays();
  const days = weekDays(week, work);
  const sites = s.sites();
  const worked = s.holidaysWorked();
  const data = {
    days,
    initialDay: day && days.includes(day) ? day : days.includes(todayIso()) ? todayIso() : days[0],
    sites,
    // The board needs no mobile numbers, so they stay on the server.
    people: s.who(),
    assignments: s.assignments(week),
    holidays: s.holidays(days),
    active: sites.flatMap((site) => activeDays(site, work, worked).filter((d) => days.includes(d)).map((d) => `${site.id}|${d}`)),
  };
  // "Copy last week" puts the number of new places in the address.
  const count = typeof copied === "string" && /^\d{1,4}$/.test(copied) ? Number(copied) : undefined;
  const note: Note | undefined = count === undefined ? undefined
    : count > 0 ? { ok: true, text: `Copied ${count} ${count === 1 ? "place" : "places"} from last week.` }
    : { ok: false, text: s.assignments(addDays(week, -7)).length === 0 ? "Last week has no people." : "Nothing to copy. The people of last week are already in this week." };
  return (
    <>
      {/* The board has no key. So the picked person stays when the week changes. */}
      <div className="desktop-only"><Board {...data} note={note} /></div>
      {/* The key resets the selected day when the week changes. */}
      <div className="phone-only">
        <PhoneBoard key={data.initialDay} {...data} crew={s.tokens().crew} dayBefore={previousWorkDay(data.initialDay, work)} dayAfter={nextWorkDay(data.initialDay, work)} />
      </div>
    </>
  );
}

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ week?: string; day?: string; copied?: string }> }) {
  const { week: asked, day, copied } = await searchParams;
  const week = isIsoDate(asked) ? mondayOf(asked) : store().currentWeek();
  return (
    <OfficeShell active="board" week={week} copied={copied}>
      <WeekBoard week={week} day={day} copied={copied} />
    </OfficeShell>
  );
}

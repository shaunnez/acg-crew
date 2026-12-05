import { todayIso } from "@/lib/roster";
import { store } from "@/lib/store";
import { OfficeShell } from "../office-shell";
import { PeopleList } from "./people-list";

export const metadata = { title: "People · ACG roster" };

function People() {
  const s = store();
  return (
    <main className="page">
      <div className="card-row">
        <PeopleList people={s.people()} removed={s.archivedPeople()} leaders={s.crews().map((c) => c.memberIds[0])} today={todayIso()} />
      </div>
    </main>
  );
}

export default function PeoplePage() {
  return <OfficeShell active="people"><People /></OfficeShell>;
}

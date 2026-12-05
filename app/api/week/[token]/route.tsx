import { ImageResponse } from "next/og";
import { dayLabel, isIsoDate, longLabel, mondayOf, SITE_COLORS, todayIso, weekDays } from "@/lib/roster";
import { store } from "@/lib/store";

/** The picture for the WhatsApp group: the board with names. It has no mobile numbers. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = store();
  if (!s.canRead(token)) return new Response("This link does not work now. Ask the office for the new link.", { status: 404 });

  const query = new URL(request.url).searchParams;
  const asked = query.get("week");
  const week = mondayOf(isIsoDate(asked) ? asked : todayIso());
  const oneDay = query.get("day");
  const days = oneDay && weekDays(week).includes(oneDay) ? [oneDay] : weekDays(week);
  const data = s.crewWeek(week);
  const nameOf = new Map(data.people.map((p) => [p.id, p.name]));
  const names = (siteId: number, date: string) => data.assignments.filter((a) => a.siteId === siteId && a.date === date).map((a) => nameOf.get(a.personId) ?? "");

  const width = days.length === 1 ? 720 : 1200;
  const perLine = days.length === 1 ? 5 : 2;
  const rows = data.sites.map((site) => {
    const cells = days.map((date) => names(site.id, date));
    return { site, cells, height: Math.max(64, 20 + Math.ceil(Math.max(...cells.map((c) => c.length)) / perLine) * 30) };
  });
  const height = 150 + rows.reduce((sum, r) => sum + r.height + 8, 0);
  const title = days.length === 1 ? `Roster · ${longLabel(days[0])}` : `Roster · week of ${longLabel(week)}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#EEEDE9", color: "#1A1C1E", fontSize: 18 }}>
        <div style={{ display: "flex", background: "#2A6F91", color: "#fff", padding: "18px 24px", fontSize: 30, fontWeight: 700 }}>{title}</div>
        <div style={{ display: "flex", flexDirection: "column", padding: "16px 24px" }}>
          <div style={{ display: "flex", marginBottom: 8 }}>
            <div style={{ display: "flex", width: 210 }} />
            {days.map((date) => (
              <div key={date} style={{ display: "flex", flex: 1, marginLeft: 8, padding: "6px 10px", background: "#fff", borderRadius: 8, fontWeight: 700 }}>{dayLabel(date)}</div>
            ))}
          </div>
          {rows.map(({ site, cells, height: rowHeight }) => (
            <div key={site.id} style={{ display: "flex", height: rowHeight, marginBottom: 8 }}>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 210, padding: "0 10px", background: "#fff", borderRadius: 8 }}>
                <div style={{ display: "flex", fontWeight: 700 }}>{site.name}</div>
                <div style={{ display: "flex", fontSize: 15, color: "#5B6066" }}>{site.startTime}</div>
              </div>
              {cells.map((cell, i) => (
                <div
                  key={days[i]}
                  style={{
                    display: "flex", flexWrap: "wrap", alignContent: "flex-start", flex: 1, marginLeft: 8, padding: 6, borderRadius: 8,
                    background: cell.length > 0 ? SITE_COLORS[site.color].tint : "#EEEDE9", border: cell.length > 0 ? "0" : "1px dashed #A8A49C",
                  }}
                >
                  {cell.map((name) => (
                    <div key={name} style={{ display: "flex", margin: 2, padding: "2px 8px", background: "#fff", borderRadius: 6, fontSize: 16, fontWeight: 700 }}>{name}</div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    ),
    { width, height },
  );
}

import { currentWeek, isIsoDate, mondayOf } from "@/lib/roster";
import { store } from "@/lib/store";
import { weekPicture } from "../../../week-picture";

/** The picture of the board as it is now. "Save the picture only" uses it. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = store();
  if (!s.canRead(token)) return new Response("This link does not work now. Ask the office for the new link.", { status: 404 });
  const query = new URL(request.url).searchParams;
  const asked = query.get("week");
  return weekPicture(s.crewWeek(isIsoDate(asked) ? mondayOf(asked) : currentWeek()), query.get("day"));
}

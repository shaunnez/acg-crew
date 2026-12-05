import { isOffice } from "@/lib/auth";
import { store } from "@/lib/store";

/** The picture of one message in the fake chat, as it was made at the time of the send. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Only an office device can see the fake chat, so only an office device gets its pictures.
  const picture = (await isOffice()) ? store().picture(Number((await params).id)) : null;
  if (!picture) return new Response("This picture does not exist.", { status: 404 });
  return new Response(Buffer.from(picture), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}

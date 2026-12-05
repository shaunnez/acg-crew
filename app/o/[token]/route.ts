import { redirect } from "next/navigation";
import { isOffice, signInDevice } from "@/lib/auth";
import { store } from "@/lib/store";

/** The office link. It signs in this device, then opens the board. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token !== store().tokens().office) {
    return new Response("This link does not work now. Ask the owner for the new office link.", { status: 404 });
  }
  if (!(await isOffice())) await signInDevice(request.headers.get("user-agent") ?? "");
  redirect("/");
}

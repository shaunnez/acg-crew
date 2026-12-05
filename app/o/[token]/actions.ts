"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isOffice, signInDevice } from "@/lib/auth";
import { store } from "@/lib/store";

/**
 * The button "Yes, use this device" on the office link page. It makes this device an office device, then opens the board.
 * It does not call `requireOffice`: a new device has no office cookie yet. The token of the office link is the permission.
 */
export async function signInThisDevice(token: string) {
  // The owner can make new links while the page is open. "/o/old" is never a token, so it shows "This link does not work now".
  if (token !== store().tokens().office) redirect("/o/old");
  if (!(await isOffice())) await signInDevice((await headers()).get("user-agent") ?? "");
  redirect("/");
}

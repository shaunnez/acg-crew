"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { deviceLabel, isOffice, signInDevice } from "@/lib/auth";
import { store } from "@/lib/store";

/**
 * The button "Yes, use this device" on the office link page. It makes this device an office device, then opens the board.
 * The name from the form tells 2 devices of one type apart in the list of devices.
 * It does not use `officeStore`: a new device has no office cookie yet. The token of the office link is the permission.
 */
export async function signInThisDevice(token: string, form: FormData) {
  // The owner can make new links while the page is open. "/o/old" is never a token, so it shows "This link does not work now".
  if (token !== store().tokens().office) redirect("/o/old");
  if (!(await isOffice())) {
    const name = String(form.get("name") ?? "").trim().slice(0, 30);
    const device = deviceLabel((await headers()).get("user-agent") ?? "");
    await signInDevice(name ? `${name} · ${device}` : device);
  }
  redirect("/");
}

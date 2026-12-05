import { cookies, headers } from "next/headers";
import { store } from "./store";

const OFFICE_COOKIE = "acg_office";

export async function officeToken(): Promise<string | undefined> {
  return (await cookies()).get(OFFICE_COOKIE)?.value;
}

export async function isOffice(): Promise<boolean> {
  return store().canWrite(await officeToken());
}

/** Every action that changes data calls this first. The crew link has no office cookie, so it cannot write. */
export async function requireOffice(): Promise<void> {
  if (!(await isOffice())) throw new Error("Open the office link on this device to change the roster.");
}

/** "Mac · Chrome", from the User-Agent header. Only a label for the device list. */
export function deviceLabel(userAgent: string): string {
  const device = /iPhone/.test(userAgent) ? "iPhone" : /iPad/.test(userAgent) ? "iPad" : /Android/.test(userAgent) ? "Android phone"
    : /Macintosh/.test(userAgent) ? "Mac" : /Windows/.test(userAgent) ? "Windows computer" : "Computer";
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Chrome\//.test(userAgent) ? "Chrome" : /Firefox\//.test(userAgent) ? "Firefox"
    : /Safari\//.test(userAgent) ? "Safari" : "browser";
  return `${device} · ${browser}`;
}

/** Remembers this device as an office device for one year. */
export async function signInDevice(userAgent: string): Promise<void> {
  const token = store().addDevice(deviceLabel(userAgent));
  (await cookies()).set(OFFICE_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/** "http://localhost:3000". The links on the screens and in the messages start with this. */
export async function origin(): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

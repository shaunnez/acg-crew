import { cookies, headers } from "next/headers";
import { store, type Store } from "./store";

const OFFICE_COOKIE = "acg_office";

export async function officeToken(): Promise<string | undefined> {
  return (await cookies()).get(OFFICE_COOKIE)?.value;
}

export async function isOffice(): Promise<boolean> {
  // Read the cookie first. Then a build does not open the database for a page that it cannot prerender.
  const token = await officeToken();
  return store().canWrite(token);
}

/**
 * The data, for an action that changes it. This is the only way that `app/actions.ts` gets the data.
 * The crew link has no office cookie, so it gets an error and cannot write.
 */
export async function officeStore(): Promise<Store> {
  if (!(await isOffice())) throw new Error("Open the office link on this device to change the roster.");
  return store();
}

/** "Mac · Chrome", from the User-Agent header. The device list shows it after the name of the person. */
export function deviceLabel(userAgent: string): string {
  const device = /iPhone/.test(userAgent) ? "iPhone" : /iPad/.test(userAgent) ? "iPad" : /Android/.test(userAgent) ? "Android phone"
    : /Macintosh/.test(userAgent) ? "Mac" : /Windows/.test(userAgent) ? "Windows computer" : "Computer";
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Chrome\//.test(userAgent) ? "Chrome" : /Firefox\//.test(userAgent) ? "Firefox"
    : /Safari\//.test(userAgent) ? "Safari" : "browser";
  return `${device} · ${browser}`;
}

/** Remembers this device as an office device for one year. The device list shows `label`, for example "Sam · Mac · Chrome". */
export async function signInDevice(label: string): Promise<void> {
  const token = store().addDevice(label);
  (await cookies()).set(OFFICE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/**
 * "http://localhost:3000". The links on the screens and in the messages start with this.
 * Behind a proxy, the request headers can hold an internal address. Then set APP_ORIGIN to the public address.
 */
export async function origin(): Promise<string> {
  if (process.env.APP_ORIGIN) return process.env.APP_ORIGIN;
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

import { beforeEach, describe, expect, it, vi } from "vitest";

// The action reads and sets the office cookie through Next.js. The test gives it a cookie jar that it controls.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined), set: (name: string, value: string) => jar.set(name, value) }),
  headers: async () => new Headers({ host: "localhost:3000", "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130.0 Safari/537.36" }),
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));

process.env.ROSTER_DB = ":memory:";
const { signInThisDevice } = await import("@/app/o/[token]/actions");
const { store } = await import("./store");

beforeEach(() => jar.clear());
const named = (name: string) => {
  const form = new FormData();
  form.set("name", name);
  return form;
};

describe("the button on the office link page", () => {
  it("adds no device for a wrong token or an old token", async () => {
    const old = store().tokens().office;
    await expect(signInThisDevice("wrong", named("Sam"))).rejects.toThrow("REDIRECT /o/old");
    await expect(signInThisDevice(store().tokens().crew, named("Sam"))).rejects.toThrow("REDIRECT /o/old");
    expect(store().devices()).toEqual([]);
    store().rotateTokens();
    await expect(signInThisDevice(old, named("Sam"))).rejects.toThrow("REDIRECT /o/old");
    expect(store().devices()).toEqual([]);
    expect(jar.size).toBe(0);
  });
  it("adds exactly 1 device for the right token, with the name of the person, sets the cookie, and opens the board", async () => {
    await expect(signInThisDevice(store().tokens().office, named(" Sam "))).rejects.toThrow(/REDIRECT \/$/);
    const devices = store().devices();
    expect(devices.map((d) => d.label)).toEqual(["Sam · Mac · Chrome"]);
    expect(jar.get("acg_office")).toBe(devices[0].token);
    expect(store().canWrite(jar.get("acg_office"))).toBe(true);
    // A second press on the same device adds no second device.
    await expect(signInThisDevice(store().tokens().office, named("Sam"))).rejects.toThrow(/REDIRECT \/$/);
    expect(store().devices().length).toBe(1);
  });
});

"use server";

import { store } from "@/lib/store";

/**
 * Gives the id of the person who has this PIN, or 0 if no person has it. The crew page asks this one time for each phone.
 * A server action is a public endpoint. So it answers only with the crew link, and it checks its inputs.
 */
export async function personOfPin(token: unknown, pin: unknown): Promise<number> {
  const s = store();
  if (token !== s.tokens().crew || typeof pin !== "string" || !/^\d{4}$/.test(pin)) return 0;
  return s.personOfPin(pin);
}

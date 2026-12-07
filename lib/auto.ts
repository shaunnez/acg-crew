import { addDays, hourOf, isWorkDay, todayIso } from "./roster";
import { store } from "./store";

/** The hour of the day before, when each person gets the job for the next day. 17 is 5:00 pm. */
export const SEND_HOUR = 17;
export const SEND_TIME = "5:00 pm";

/** From 5:00 pm, sends the jobs for the next day. A person gets the job one time only. A day that is not a work day or is a public holiday has no roster. */
export function sendDueJobs(now: Date): number {
  const tomorrow = addDays(todayIso(now), 1);
  const s = store();
  if (hourOf(now) < SEND_HOUR || !isWorkDay(tomorrow, s.workDays()) || s.holidays([tomorrow]).length > 0) return 0;
  const told = new Set(s.notices(tomorrow).map((n) => n.personId));
  // `sendJobs` sends again to people with no reply. The clock must not do that each minute.
  return told.size > 0 ? 0 : s.sendJobs(tomorrow);
}

const holder = globalThis as { rosterClock?: ReturnType<typeof setInterval> };

/** Checks the time each minute. `globalThis` keeps one clock across hot reloads in development. */
export function startAutoMessages() {
  holder.rosterClock ??= setInterval(() => {
    try {
      sendDueJobs(new Date());
    } catch (error) {
      // The clock must continue. The next minute tries again.
      console.error("The automatic job messages failed. Read this error, fix the cause, and restart the app.", error);
    }
  }, 60_000);
  holder.rosterClock.unref();
}

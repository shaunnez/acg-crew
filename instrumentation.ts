/** Runs one time when the server starts. It starts the clock for the automatic job messages. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startAutoMessages } = await import("./lib/auto");
  startAutoMessages();
  // A new database has no office device, and the pages do not show the office link. So the log of the server gives it one time.
  const { store } = await import("./lib/store");
  const s = store();
  if (s.devices().length === 0) console.log(`No device can change the roster yet. Open this link one time: ${process.env.APP_ORIGIN ?? ""}/o/${s.tokens().office}`);
}

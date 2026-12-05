/** Runs one time when the server starts. It starts the clock for the automatic job messages. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startAutoMessages } = await import("./lib/auto");
  startAutoMessages();
}

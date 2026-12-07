"use client";

import { useTransition } from "react";
import { waLink } from "@/lib/roster";
import { sendWeek } from "../actions";

/**
 * Opens WhatsApp with the message already typed. The user picks the group there and presses send.
 * It is a link, because a phone opens the WhatsApp app only from a link that the user presses.
 * The app also records the week as sent, so the page can show what changed after this send.
 */
export function WhatsAppButton({ text, week, day }: { text: string; week: string; day?: string }) {
  const [, startTransition] = useTransition();
  return (
    <a className="btn primary huge" href={waLink(text)} target="_blank" rel="noreferrer"
      onClick={() => startTransition(() => sendWeek(week, day))}>Open WhatsApp</a>
  );
}

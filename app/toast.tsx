"use client";

import { useEffect, useState } from "react";

/** The text of a toast. Give each new toast a new `id` as its key, so its clock starts again. */
export type ToastData = { id: number; text: string; error: boolean };

/** A short message at the bottom of the screen. It closes by itself. An error stays longer. */
export function Toast({ text, error }: Omit<ToastData, "id">) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const clock = setTimeout(() => setOpen(false), error ? 8000 : 4000);
    return () => clearTimeout(clock);
  }, [error]);
  if (!open) return null;
  return (
    <div className={`toast${error ? " error" : ""}`} role={error ? "alert" : "status"}>
      <span>{text}</span>
      <button aria-label="Close this message" onClick={() => setOpen(false)}>&times;</button>
    </div>
  );
}

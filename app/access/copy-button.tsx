"use client";

import { useRef, useState } from "react";

/** The crew link in a text box, with a button that copies it. */
export function CrewLink({ link }: { link: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<"" | "copied" | "selected">("");

  async function copy() {
    // On plain http from a different computer, the browser has no `navigator.clipboard`. A browser can also refuse to copy.
    const copied = await navigator.clipboard?.writeText(link).then(() => true, (error: unknown) => { console.error(error); return false; });
    if (copied) return setResult("copied");
    // Then the link is selected, and the user copies it from the menu of the browser.
    input.current?.focus();
    input.current?.select();
    setResult("selected");
  }

  return (
    <>
      <div className="link-row">
        <label htmlFor="crew-link" className="sr-only">Crew link</label>
        <input ref={input} id="crew-link" className="input" readOnly value={link} />
        <button type="button" className="btn primary mid" onClick={copy}>{result === "copied" ? "Copied" : "Copy"}</button>
      </div>
      {result === "selected" && <div className="strip warn" role="status">This browser cannot copy the link for you. The link is selected. Copy it from the menu.</div>}
    </>
  );
}

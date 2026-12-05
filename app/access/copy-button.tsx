"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="btn primary" style={{ height: 48, padding: "0 18px", fontSize: 15 }} onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

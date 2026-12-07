"use client";

import { useState } from "react";
import { waLink, waNumber } from "@/lib/roster";

/**
 * Sends the office link to one person. The user types the mobile number of that person. The button opens WhatsApp on the chat with that number,
 * with the message already typed. It is a link, because a phone opens the WhatsApp app only from a link that the user presses.
 */
export function OfficeLink({ link }: { link: string }) {
  const [mobile, setMobile] = useState("");
  const number = waNumber(mobile);
  return (
    <>
      <div className="link-row">
        <label htmlFor="office-mobile" className="sr-only">Mobile number</label>
        <input id="office-mobile" type="tel" className="input" placeholder="Mobile number" autoComplete="off" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        {number ? (
          <a className="btn primary mid" href={waLink(`Open this link and press Yes to change the ACG roster: ${link}`, number)} target="_blank" rel="noreferrer">Open WhatsApp</a>
        ) : (
          <button type="button" className="btn primary mid" disabled>Open WhatsApp</button>
        )}
      </div>
      <div className="muted small">
        {number ? "WhatsApp opens with the link in a message to that person. Press send there."
          : mobile.trim() ? "That is not a full mobile number. Type all the digits, for example 021 555 0101."
          : "Type the mobile number of the person. Then press \"Open WhatsApp\"."}
      </div>
    </>
  );
}

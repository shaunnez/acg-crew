"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type Props = {
  /** The question, with the result of the action. Example: "Archive this site? It goes off all weeks." */
  ask: string;
  /** The text of the button that does the action. Example: "Yes, archive". */
  yes: string;
} & React.ComponentProps<"button">;

/** A submit button for an action that is hard to undo. The first press asks a question. The second press does the action. */
export function ConfirmButton({ ask, yes, className = "btn danger", children, style, ...rest }: Props) {
  const [asked, setAsked] = useState(false);
  const { pending } = useFormStatus();
  if (!asked) return <button type="button" className={className} style={style} onClick={() => setAsked(true)}>{children}</button>;
  return (
    <span className="confirm" role="group" aria-label={ask}>
      <span className="ask">{ask}</span>
      <button type="button" className="btn" onClick={() => setAsked(false)}>No, go back</button>
      <button className="btn danger" disabled={pending} {...rest}>{yes}</button>
    </span>
  );
}

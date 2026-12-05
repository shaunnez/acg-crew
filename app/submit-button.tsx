"use client";

import { useFormStatus } from "react-dom";

/** A submit button that a user cannot press 2 times while the form is sent. */
export function SubmitButton({ className = "btn primary", children, ...rest }: React.ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} {...rest}>{children}</button>;
}

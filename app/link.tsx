"use client";

import NextLink, { useLinkStatus } from "next/link";

/** A line at the top of the screen while the page of the link loads. It shows only on a slow connection. */
function Loading() {
  const { pending } = useLinkStatus();
  return pending ? <span className="loading-line" role="status" aria-label="Loading" /> : null;
}

/** The link that all pages use. The old page stays on the screen until the new page is ready. */
export function Link({ children, ...props }: React.ComponentProps<typeof NextLink>) {
  return <NextLink {...props}>{children}<Loading /></NextLink>;
}

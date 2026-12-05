"use client"; // An error page must be a client component.

import { Link } from "./link";
import { useEffect } from "react";

/** Shows when a page or an action fails. In production, Next.js hides the message of the error. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="page">
      <div className="card-row">
        <div className="card">
          <h1>That did not work</h1>
          <p>Nothing was saved. Try again. If you see this page again, tell the person who looks after the roster app.</p>
          <div className="cols-2">
            <button className="btn primary big" onClick={() => retry()}>Try again</button>
            <Link className="btn big" href="/">Back to the board</Link>
          </div>
        </div>
      </div>
    </main>
  );
}

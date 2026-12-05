import { Link } from "./link";

/** An address that the app does not have. The crew link and the office link have their own pages for a link that stopped. */
export default function NotFound() {
  return (
    <main className="page">
      <div className="card-row">
        <div className="card">
          <h1>This page does not exist</h1>
          <p>The address is not correct, or the item was removed.</p>
          <Link className="btn primary big" href="/">Go to the board</Link>
        </div>
      </div>
    </main>
  );
}

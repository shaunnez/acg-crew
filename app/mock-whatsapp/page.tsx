import { Link } from "../link";
import { isOffice } from "@/lib/auth";
import { store } from "@/lib/store";
import { NoAccess } from "../office-shell";
import { Chat } from "./chat";

export const metadata = { title: "Mock WhatsApp group · ACG roster" };

/** A fake group chat for local use. No message leaves this computer. */
export default async function MockWhatsApp() {
  // The text messages hold the office link, so only an office device can see this page.
  if (!(await isOffice())) return <NoAccess />;
  return (
    <main className="phone">
      <header className="phone-head">
        <div className="over">Mock WhatsApp. No message leaves this computer.</div>
        <h1>ACG crew group</h1>
      </header>
      <Chat messages={store().messages()} group />
      <nav className="bottom-nav" style={{ gridTemplateColumns: "1fr" }}>
        <Link className="btn" style={{ margin: 8 }} href="/">Back to the board</Link>
      </nav>
    </main>
  );
}

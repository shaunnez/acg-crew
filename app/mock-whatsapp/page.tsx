import Link from "next/link";
import { isOffice } from "@/lib/auth";
import { store } from "@/lib/store";
import { NoAccess } from "../office-shell";

/** A fake group chat for local use. No message leaves this computer. */
export default async function MockWhatsApp() {
  // The text messages hold the office link, so only an office device can see this page.
  if (!(await isOffice())) return <NoAccess />;
  const messages = store().messages();
  // The pictures use the crew link that works now. They stay after "Make new links".
  const crew = store().tokens().crew;
  const time = (iso: string) => new Date(iso).toLocaleString("en-NZ", { weekday: "short", hour: "numeric", minute: "2-digit" });
  return (
    <main className="phone">
      <header className="phone-head">
        <div className="over">Mock WhatsApp. No message leaves this computer.</div>
        <h1>ACG crew group</h1>
      </header>
      <div className="chat">
        {messages.length === 0 && <div className="chat-day">No messages yet</div>}
        {messages.map((m) => (
          <div key={m.id} className="bubble">
            <strong>{m.channel === "sms" ? "Text message (mock)" : "ACG office"}</strong>
            {/* eslint-disable-next-line @next/next/no-img-element -- the picture is made for each request */}
            {m.image && <img src={`/api/week/${crew}${m.image}`} alt="Picture of the roster" />}
            <div className="pre">
              {m.body.split(/(https?:\/\/\S+)/).map((part, i) => (i % 2 === 1 ? <a key={i} href={part}>{part}</a> : part))}
            </div>
            <span className="time">{time(m.sentAt)}</span>
          </div>
        ))}
      </div>
      <nav className="bottom-nav" style={{ gridTemplateColumns: "1fr" }}>
        <Link className="btn" style={{ margin: 8 }} href="/">Back to the board</Link>
      </nav>
    </main>
  );
}

import { longLabel, todayIso } from "@/lib/roster";
import type { Message } from "@/lib/store";

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit" });
const dayOf = (m: Message) => todayIso(new Date(m.sentAt));

/** WhatsApp text: *word* shows as bold, and an address is a link. */
function Text({ body }: { body: string }) {
  return (
    <div className="pre">
      {body.split(/(https?:\/\/\S+|\*[^*\n]+\*)/).map((part, i) =>
        part.startsWith("http") ? (
          part.includes("google.com/maps") ? <a key={i} href={part} target="_blank" rel="noreferrer">Open in maps</a> : <a key={i} href={part}>{part}</a>
        ) : part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <strong key={i}>{part.slice(1, -1)}</strong> : part,
      )}
    </div>
  );
}

/** The messages of a fake chat, with a label for each day. `group` adds the name of the sender to each message. */
export function Chat({ messages, group = false }: { messages: Message[]; group?: boolean }) {
  return (
    <div className="chat">
      {messages.length === 0 && <div className="chat-day">No messages yet</div>}
      {messages.map((m, i) => (
        <div key={m.id} className="chat-item">
          {(i === 0 || dayOf(messages[i - 1]) !== dayOf(m)) && <div className="chat-day">{longLabel(dayOf(m))}</div>}
          <div className={`bubble${m.fromCrew ? " mine" : ""}`}>
            {group && <strong>{m.channel === "sms" ? "Text message (mock)" : "ACG office"}</strong>}
            {/* eslint-disable-next-line @next/next/no-img-element -- the picture comes from the database */}
            {m.hasPicture > 0 && <img src={`/api/picture/${m.id}`} alt="Picture of the roster" />}
            <Text body={m.body} />
            <span className="time">{time(m.sentAt)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

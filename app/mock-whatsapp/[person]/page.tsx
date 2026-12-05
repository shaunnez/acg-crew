import { Link } from "../../link";
import { notFound } from "next/navigation";
import { isOffice } from "@/lib/auth";
import { store } from "@/lib/store";
import { replyAs } from "../../actions";
import { NoAccess } from "../../office-shell";
import { SubmitButton } from "../../submit-button";
import { Chat } from "../chat";

export const metadata = { title: "Mock WhatsApp chat · ACG roster" };

/** The design "Stage 2 · Automatic message": the fake WhatsApp chat on the phone of one person. */
export default async function PersonChat({ params }: { params: Promise<{ person: string }> }) {
  if (!(await isOffice())) return <NoAccess />;
  const s = store();
  const { person: id } = await params;
  const person = s.people().find((p) => String(p.id) === id);
  if (!person) notFound();
  return (
    <main className="phone">
      <header className="phone-head">
        <Link className="back" href="/planner">&lsaquo; Back to the planner</Link>
        <div className="over">Mock WhatsApp on the phone of {person.name}. No message leaves this computer.</div>
        <h1>ACG roster</h1>
      </header>
      <Chat messages={s.chat(person.id)} />
      <form className="chat-send" action={replyAs}>
        <input type="hidden" name="person" value={person.id} />
        <label htmlFor="msg" className="sr-only">Message</label>
        <input id="msg" name="text" placeholder="Message" autoComplete="off" required />
        <SubmitButton className="">Send</SubmitButton>
      </form>
    </main>
  );
}

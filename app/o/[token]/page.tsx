import { notFound, redirect } from "next/navigation";
import { isOffice } from "@/lib/auth";
import { store } from "@/lib/store";
import { SubmitButton } from "../../submit-button";
import { signInThisDevice } from "./actions";

export const metadata = { title: "Office link · ACG roster" };

/**
 * The office link. The page changes no data: a chat app that shows a preview of the link also opens this page.
 * Only a press on the button makes this device an office device.
 */
export default async function OfficeLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token !== store().tokens().office) notFound();
  if (await isOffice()) redirect("/");
  return (
    <main className="page">
      <div className="card-row">
        <form className="card" action={signInThisDevice.bind(null, token)}>
          <h1>Use this device for the office?</h1>
          <p>After you press Yes, this phone or computer can change the roster.</p>
          <SubmitButton className="btn primary big">Yes, use this device</SubmitButton>
        </form>
      </div>
    </main>
  );
}

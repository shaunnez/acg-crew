import type { Metadata } from "next";
import { OfficeShell } from "../office-shell";

export const metadata: Metadata = { title: "Help · ACG roster" };

/** One part of the guide: a heading, the steps in order, and notes. */
function Part({ title, steps, children }: { title: string; steps?: string[]; children?: React.ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {steps && (
        <div className="steps">
          {steps.map((text, i) => <div key={text} className="step"><span className="n">{i + 1}</span><span className="t">{text}</span></div>)}
        </div>
      )}
      {children}
    </section>
  );
}

/** A guide for the office, in plain words. It uses the names of the pages and the buttons as the screens show them. */
export default function HelpPage() {
  return (
    <OfficeShell active="help">
      <main className="page">
        <div className="card-row">
          <section className="card">
            <div>
              <h1>How the roster works</h1>
              <div className="sub">A short guide for the office.</div>
            </div>
            <div>The roster shows who is on which site on each day. It replaces the whiteboard photo. The office makes the roster. The crew can only look at it.</div>
            <div className="panel">
              <strong>There are two links.</strong>
              <ul>
                <li>The <strong>office link</strong> is for the people who make the roster. It can change the roster.</li>
                <li>The <strong>crew link</strong> is for the WhatsApp group. It can only show the roster.</li>
              </ul>
              <div>The page &quot;Who can use it&quot; has the two links.</div>
            </div>
          </section>

          <Part title="1. Set up, one time" steps={[
            'Open "People". Type a name and a mobile number. Press "Add person". Do this for each person.',
            'Open "Sites". Type the site name, the address and the first day. Press "Save site". Do this for each site.',
            'Open "Settings". Tick the days that your team works. Press "Save work days".',
          ]} />

          <Part title="2. Make the roster on a computer" steps={[
            'Open "Week by site". Use the arrows at the top to change the week.',
            'Drag a name from the list "People" to a site and a day.',
            "To move a person, drag the name to a different site or a different day.",
            'To take a person off a site, click the name there. Then press "Take … off".',
            'If this week is almost the same as last week, press "Copy last week". Then change what is different.',
          ]}>
            <div className="panel">
              While you drag a name, a blue box shows where the person can go. A red box shows that the person is on leave or on a different site on that day.
              If you drop the name on a red box, nothing changes. A message at the bottom gives the reason.
            </div>
          </Part>

          <Part title="3. Make the roster on a phone" steps={[
            'Open "Week by site". The phone shows one day. Use the arrows to change the day.',
            "Press a site.",
            "Tick the people for that site on that day.",
            'Press "Save and notify".',
          ]} />

          <Part title="4. Send the roster to the crew" steps={[
            'Press "Send to WhatsApp group".',
            'Choose "Full week" or "Tomorrow only".',
            'Press "Open WhatsApp". WhatsApp opens with the message and the link.',
            "Pick your crew group. Press send.",
          ]}>
            <div className="panel">
              The link always shows the latest roster. If you change the roster later, the crew sees the change when they open the link again.
              To send the picture too, press &quot;Save the picture only&quot;. Then attach the picture in WhatsApp.
            </div>
          </Part>

          <Part title="5. What the crew sees">
            <div>The crew opens the link from the WhatsApp group. They do not sign in.</div>
            <ul>
              <li>&quot;All sites&quot; shows each site for a day, with the people and the start time.</li>
              <li>&quot;My week&quot; shows the jobs of one person. The person picks a name one time.</li>
              <li>Each site has a button that opens the address in a map.</li>
            </ul>
          </Part>

          <Part title="6. Leave, and people who go" steps={[
            'Open "People". Press "Edit" next to the person.',
            'For leave, set the first day and the last day of leave. Press "Save".',
            'For a person who left the company, press "Remove person".',
          ]}>
            <div className="panel">A person on leave cannot go on a site on those days. You can put a removed person back from the same page.</div>
          </Part>

          <Part title="7. Keep the links safe" steps={[
            'Open "Who can use it".',
            'To stop one phone or computer, press "Remove" next to it.',
            'If a link got to the wrong person, press "Make new links". The old links stop at once.',
            "Send the new crew link to the WhatsApp group.",
          ]}>
            <div className="panel">
              To let a second person change the roster, type a mobile number and press &quot;Text the link&quot;. A test page shows the message.
              Copy the link from that message and send it to the person yourself.
            </div>
          </Part>

          <Part title="8. The other pages">
            <ul>
              <li>&quot;Two weeks by person&quot; shows 2 weeks for each person. Use it to add a job of some days, or to add leave.</li>
              <li>&quot;Days on site&quot; compares the days that you planned for a site with the days that have people.</li>
            </ul>
          </Part>

          <Part title="Not real yet">
            <div className="strip warn">These parts are a test. They send no message to a phone.</div>
            <ul>
              <li>The job messages on &quot;Two weeks by person&quot;.</li>
              <li>&quot;Text the link&quot; on &quot;Who can use it&quot;.</li>
              <li>&quot;Save and notify&quot; on a phone. It saves the roster, but it sends no message.</li>
            </ul>
            <div>To tell the crew, use &quot;Send to WhatsApp group&quot;.</div>
          </Part>
        </div>
      </main>
    </OfficeShell>
  );
}

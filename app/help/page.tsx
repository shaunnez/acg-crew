import type { Metadata } from "next";
import { OfficeShell } from "../office-shell";

export const metadata: Metadata = { title: "Help · ACG roster" };

/** A picture of a screen with the sample names. The files are in `public/help`. `phone` is a picture of a phone screen. */
type Shot = { file: string; text: string; phone?: boolean };

/** One part of the guide: a heading, the steps in order, the pictures, and notes. */
function Part({ title, steps, shots, children }: { title: string; steps?: string[]; shots?: Shot[]; children?: React.ReactNode }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {steps && (
        <div className="steps">
          {steps.map((text, i) => <div key={text} className="step"><span className="n">{i + 1}</span><span className="t">{text}</span></div>)}
        </div>
      )}
      {children}
      {shots && (
        <div className="pictures">
          {shots.map(({ file, text, phone }) => (
            <figure key={file} className={phone ? "picture narrow" : "picture"}>
              {/* The picture opens at its full size, so a person can read the small text. */}
              <a href={`/help/${file}.webp`} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- the file is small and it is the right size already */}
                <img src={`/help/${file}.webp`} alt={text} loading="lazy" />
              </a>
              <figcaption>{text}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}

/** A guide for the office, in plain words. It uses the names of the pages and the buttons as the screens show them. */
export default function HelpPage() {
  return (
    <OfficeShell active="help">
      <main className="page">
        <div className="card-row guide">
          <section className="card">
            <div>
              <h1>How the roster works</h1>
              <div className="sub">A guide for the office. The pictures show sample names and sample sites. Press a picture to make it large.</div>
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
            <div className="panel">
              <strong>New in December 2026</strong>
              <ul>
                <li>The crew link opens on the whole week for all sites. The crew needs no PIN to see it.</li>
                <li>A person can be on 2 sites on one day.</li>
                <li>The days that a site needs a crew are in the colour of the site.</li>
                <li>Public holidays are days off. You can choose to work on one.</li>
                <li>Drag a name to a site name to fill the week. Drag a name along a row to fill more days.</li>
              </ul>
            </div>
          </section>

          <Part title="1. Set up, one time" steps={[
            'Open "People". Type a name and a mobile number. Press "Add person". Do this for each person.',
            'Open "Sites". Type the site name, the address and the first day. Choose the type of work. Press "Save site". Do this for each site.',
            'Open "Settings". Tick the days that your team works. Press "Save work days".',
            'In "Settings", the list "Public holidays" shows the holidays of the next 12 months. Nobody works on them. To work on a holiday, tick it and press "Save public holidays".',
          ]} shots={[
            { file: "people", text: 'The page "People". The form "Add a person" is on the right.' },
            { file: "sites", text: 'The page "Sites".' },
            { file: "settings-holidays", text: 'The list "Public holidays" on the page "Settings". A ticked holiday is a work day.' },
          ]}>
            <div className="panel">
              The app gives each person a PIN of 4 digits. No two people have the same PIN. Tell each person their PIN. The person types it one time on the crew link.
              To change a PIN, press &quot;Edit&quot; next to the person.
            </div>
            <div className="panel">
              If the type of work is not in the list, press &quot;Other&quot; and type it. The site form shows the new type as a button from then on.
              To change or remove the buttons, open &quot;Settings&quot; and change the list &quot;Types of work&quot;.
            </div>
            <div className="panel">
              The app knows the public holidays of New Zealand and Auckland Anniversary Day. You do not need to add them.
              A holiday on a Saturday or a Sunday also gives a weekday off, marked &quot;(moved)&quot;. For example, Boxing Day 2026 is on Saturday 26 December, so Monday 28 December is a day off too.
              If your crew works on the Saturday, tick the day that you work.
            </div>
            <div className="panel">
              Type a &quot;First day&quot; and &quot;Days on site&quot; for each site. The board uses them to show the days that the site needs a crew.
            </div>
          </Part>

          <Part title="2. Make the roster on a computer" steps={[
            'Open "Week by site". Use the arrows at the top to change the week.',
            'Drag a name from the list "People" above the board to a site and a day.',
            "To put a person on all the days of a site, drag the name to the site name on the left.",
            "To fill more days on one site, drag a name on the board along its row to the last day.",
            "To move a person to a different site, drag the name to that site.",
            'To take a person off a site, press the × next to the name. Then press "Yes, take off".',
            'If this week is almost the same as last week, press "Copy last week". Then change what is different.',
          ]} shots={[
            { file: "board", text: 'The page "Week by site". The list "People" is above the board. Each person has a colour. The days that a site needs a crew are in the colour of the site.' },
            { file: "board-pick", text: 'If you cannot drag, click a name in the list "People". Here, Dave is picked. Press "Put here" on a site and day.' },
            { file: "board-take-off", text: "The × next to a name asks one question before it takes the person off." },
          ]}>
            <div className="panel">
              While you drag a name, a blue box shows where the person can go. A red box shows that the person is on leave, is on 2 sites already, or that the day is a public holiday.
              If you drop the name on a red box, nothing changes. A message at the bottom gives the reason.
            </div>
            <div className="panel">
              A person can be on 2 sites on one day, for example a morning job and an afternoon job. Each site shows its own start time.
              The days that a site needs a crew are in the colour of the site. They come from &quot;First day&quot; and &quot;Days on site&quot; on the site form. An empty day that needs a crew says &quot;Needs crew&quot;.
            </div>
            <div className="panel">
              A public holiday is a grey column with the name of the holiday. Nobody can go on it. &quot;Copy last week&quot; does not copy people to it.
            </div>
            <div className="panel">
              Below each name in the list &quot;People&quot; there is one small box for each day. A green box shows a free day. A red box shows a day on a site. A grey box shows leave or a public holiday.
            </div>
          </Part>

          <Part title="3. Make the roster on a phone" steps={[
            'Open "Week by site". The phone shows one day. Use the arrows to change the day.',
            "Press a site.",
            "Tick the people for that site on that day.",
            'Press "Save and notify". The phone saves the crew.',
            'To tell the group, press "Open WhatsApp". Then pick the group and press send.',
          ]} shots={[
            { file: "phone-day", text: "One day on a phone, with the tick list of a site.", phone: true },
          ]}>
            <div className="panel">The phone does not stop you on a public holiday. Before you tick people, make sure that the day is not a holiday.</div>
          </Part>

          <Part title="4. Send the roster to the crew" steps={[
            'Press "Send to WhatsApp group".',
            'Choose "Full week" or "Tomorrow only".',
            'Press "Open WhatsApp". WhatsApp opens with the message and the link.',
            "In WhatsApp, press send.",
            'To send the picture of the board too, press "Send the picture" on a phone and pick WhatsApp. On a computer, the button is "Save the picture only".',
          ]} shots={[
            { file: "send", text: 'The page "Send to WhatsApp group". It shows the message that the group gets.' },
          ]}>
            <div className="panel">
              The link always shows the latest roster. If you change the roster later, the crew sees the change when they open the link again.
              WhatsApp shows a small picture of the board below the message. To send the large picture too, press &quot;Save the picture only&quot;. Then attach the picture in WhatsApp.
            </div>
          </Part>

          <Part title="5. What the crew sees" steps={[
            "The person opens the link from the WhatsApp group.",
            '"Week" shows first: all sites and all people for the whole week. It needs no PIN.',
            '"My week" shows the next shift and the other jobs of one person. The first time, the person types their PIN. The phone remembers the person.',
            '"All sites" shows each site for a day, with the people, the start time and the address.',
          ]} shots={[
            { file: "crew-week", text: '"Week": all sites for the whole week. No PIN.', phone: true },
            { file: "crew-pin", text: '"My week" the first time: the PIN.', phone: true },
            { file: "crew-mine", text: '"My week" for one person.', phone: true },
            { file: "crew-all", text: '"All sites" for one day.', phone: true },
          ]}>
            <div className="panel">
              The PIN of each person is on the page &quot;People&quot;. The PIN is only for &quot;My week&quot;: it tells the app which person looks.
              It hides nothing. &quot;Week&quot; and &quot;All sites&quot; show all people to each person who has the crew link.
            </div>
            <div>On &quot;Week&quot;, tap a day to see the addresses for that day. Each site on &quot;All sites&quot; has a button that opens the address in a map.</div>
          </Part>

          <Part title="6. Leave, and people who go" steps={[
            'Open "People". Press "Edit" next to the person.',
            'For leave, set the first day and the last day of leave. Press "Save".',
            'For a person who left the company, press "Remove person".',
          ]} shots={[
            { file: "people-edit", text: 'The form that "Edit" opens: the name, the mobile number, the leave and the PIN.' },
            { file: "planner-leave", text: '"Add leave" on the page "Two weeks by person" does the same work.' },
          ]}>
            <div className="panel">A person on leave cannot go on a site on those days. You can put a removed person back from the same page.</div>
          </Part>

          <Part title="7. Keep the links safe" steps={[
            'Open "Who can use it".',
            'To stop one phone or computer, press "Remove" next to it.',
            'If a link got to the wrong person, press "Make new links". The old links stop at once.',
            "Send the new crew link to the WhatsApp group.",
          ]} shots={[
            { file: "access", text: 'The page "Who can use it", with the crew link, the office link and the devices.' },
          ]}>
            <div className="panel">
              You can choose the words at the end of the crew link, for example &quot;acg-crew-2027&quot;. Type the words and press &quot;Change the link&quot;.
              The old crew link stops. A person who guesses the words can see the roster, so use words that are not easy to guess.
            </div>
            <div className="panel">
              To let a second person change the roster, type the mobile number of that person and press &quot;Open WhatsApp&quot;.
              WhatsApp opens with the office link in a message to that person. Press send there.
            </div>
          </Part>

          <Part title="8. The other pages">
            <ul>
              <li>&quot;Two weeks by person&quot; shows 2 weeks for each person. Use it to add a job of some days, or to add leave. While you drag a bar, a box shows where the drop goes. An amber bar &quot;2 sites&quot; shows a day that the person is on 2 sites.</li>
              <li>&quot;Days on site&quot; compares the days that you planned for a site with the days that have people.</li>
            </ul>
          </Part>

          <Part title="Not real yet">
            <div className="strip warn">This part is a test. It sends no message to a phone.</div>
            <ul>
              <li>The job messages on &quot;Two weeks by person&quot;.</li>
            </ul>
            <div>To tell the crew, use &quot;Send to WhatsApp group&quot;.</div>
          </Part>
        </div>
      </main>
    </OfficeShell>
  );
}

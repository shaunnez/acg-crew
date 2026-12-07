# ACG roster

A roster board for a concrete grinding company with about 15 people. It replaces the whiteboard photo that the office sent to the WhatsApp group.

- Live site: https://roster-production-4a61407d.up.railway.app
- The live site starts with no people and no sites. The office adds the real data.
- The page "Help" in the app has the guide below, with the same steps and with pictures of each screen.

## How the site works

The roster shows who is on which site on each day. The office makes the roster. The crew can only look at it.

There are two links. There are no passwords and no accounts.

| Link | Who it is for | What it can do |
| --- | --- | --- |
| Office link | The people who make the roster | Change the roster |
| Crew link | The WhatsApp group | Look at the roster |

### Set up, one time

1. Open "People". Add each person with a name and a mobile number.
2. Open "Sites". Add each site with a name, an address and a first day.
3. Open "Settings". Tick the days that the team works.
4. In "Settings", look at the list "Public holidays". Nobody works on a public holiday. Tick a holiday only if the team works on it.

The app knows the public holidays of New Zealand and Auckland Anniversary Day. A holiday on a weekend also gives a weekday off, marked "(moved)".

The app gives each person a PIN of 4 digits. No two people have the same PIN. "Edit" on the page "People" changes it. The person types the PIN one time on the crew link.

The site form has one button for each type of work. "Other" lets the user type a new type, which becomes a button. The list "Types of work" on the page "Settings" changes the buttons.

### Make the roster

1. Open "Week by site" on a computer.
2. Drag a name from the list "People" above the board to a site and a day.
3. To put a person on all the days of a site, drag the name to the site name.
4. To fill more days on one site, drag a name on the board along its row to the last day.
5. To move a person to a different site, drag the name to that site.
6. To take a person off a site, press the × next to the name. Then press "Yes, take off".
7. If this week is almost the same as last week, press "Copy last week". It does not copy to a public holiday.

Each person has a colour. Below each name in the list "People", a green box is a free day and a red box is a day on a site.
While you drag a name, a blue box shows where the person can go. A red box shows that the person is on leave, is on 2 sites already, or that the day is a public holiday. A drop on a red box changes nothing, and a message gives the reason.
A person can be on 2 sites on one day. The days that a site needs a crew ("First day" and "Days on site") are in the colour of the site.

On a phone, "Week by site" shows one day. Press a site, tick the people, then press "Save and notify". Then press "Open WhatsApp" to tell the group. The phone does not stop a tick on a public holiday.

### Send the roster to the crew

1. Press "Send to WhatsApp group".
2. Choose "Full week" or "Tomorrow only".
3. Press "Open WhatsApp". WhatsApp opens with the message and the crew link.
4. In WhatsApp, press send.

The crew link always shows the latest roster. It opens "Week": all sites and all people for the week, with no PIN. "All sites" shows one day with the addresses.
"My week" shows the jobs of one person. It asks for the PIN one time. The PIN tells the app which person looks. It hides nothing.
WhatsApp shows a small picture of the board below a message that has the crew link.

### Keep the links safe

The page "Who can use it" shows the crew link and the devices that can change the roster.
"Remove" stops one device. "Make new links" stops the old links and signs out all other devices.
The office can choose the words at the end of the crew link, for example `/c/acg-crew-2027`. A person who guesses the words can see the roster.

## What is real and what is a test

| Part | State |
| --- | --- |
| The roster, the sites, the people, leave | Real. The data is in one database file. |
| "Open WhatsApp" on the send page | Real. It opens WhatsApp with the message. The user picks the group. |
| The job messages to each person at 5:00 pm | Test. No message goes to a phone. The fake chat pages show the messages. |
| "Open WhatsApp" on "Who can use it" | Real. It opens WhatsApp with the office link in a message to the mobile number. |
| "Save and notify" on a phone | Real. It saves the roster. Then "Open WhatsApp" opens WhatsApp with the notice. The user picks the group. |
| "Send the picture" | Real. A phone opens its share window with the picture of the board. A computer saves the picture. |

Real job messages need the WhatsApp API of Meta, with a Meta business account for the company. That work is not started.

## Run it on your computer

Use Node 22 (22.16 or later). The file `.nvmrc` has the version.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Press "Local test: open the office link". Type a name, then press "Yes, use this device". The first button shows only in development.

To use a phone on the same Wi-Fi, open the "Network" address that `npm run dev` prints, for example `http://192.168.1.20:3000`.
If the address of the computer changes, start the app again. `next.config.ts` reads the address at the start.

To start again with new fake data, stop the app and delete `data/roster.db`.

## Hosting on Railway

The live site is the service `roster` in the Railway project `acg-roster`.

- Railway builds and deploys each push to the branch `main` of `shaunnez/acg-crew`.
- A volume is mounted at `/app/data`. The database file is on that volume, so a deploy does not erase the roster.
- The service has one instance. Do not add a second instance: the database is one file.

| Variable | Value on Railway |
| --- | --- |
| `ROSTER_DB` | `/app/data/roster.db` |
| `ROSTER_SEED` | `0`: an empty database stays empty |
| `APP_ORIGIN` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` |
| `PORT` | `8080` |

### Get the first office link

A new database has no office device. Then the server prints this line in the deploy log each time it starts:

```text
No device can change the roster yet. Open this link one time: https://…/o/…
```

Open that link, type a name and press "Yes, use this device". After that, the line does not show again.

### Erase all data and start again

This erases the roster, the people, the sites and the links. There is no way back.

1. In Railway, delete the volume of the service `roster`. Add a new volume at `/app/data`.
2. Deploy the service again.
3. Read the deploy log for the new office link.
4. Add the people and the sites.

### Limits to know

- The app has no database migrations. If `SCHEMA_VERSION` in `lib/db.ts` changes, the app refuses the old file. Plan how to move the data before you change the tables.
- A person who has the office link can change the roster. Send it only to the people who make the roster.
- Set up volume backups in Railway before the company uses the site with real data.

## Access, with no passwords

- Office link `/o/<token>`: asks for a name and one question, then keeps the device signed in. It can change data. The name shows in the list of devices.
- Crew link `/c/<token>`: shows the roster. It cannot change data and it shows no mobile numbers. The token is random, or it is the words that the office chose.
- The PIN on the crew link: the server checks it and gives the id of the person to the phone. The phone remembers the id. The page gets no PIN.
- "Make new links" on the "Who can use it" page stops the old links and signs out all other devices.
- "Remove" of one device also makes a new office link. The other devices stay signed in.

## Pages

| Page | Path |
| --- | --- |
| Week by site (phone: one day, with a tick list) | `/` |
| Two weeks by person, with the automatic job messages (test) | `/planner` |
| Days on site: planned days and days with people | `/days` |
| Sites | `/sites` |
| People | `/people` |
| Send to WhatsApp group | `/send` |
| Who can use it | `/access` |
| Settings: the work days of the week, the types of work and the public holidays | `/settings` |
| Help | `/help` |
| Crew link | `/c/<token>` |
| Fake group chat | `/mock-whatsapp` |
| Fake chat with one person | `/mock-whatsapp/<person id>` |

## Settings (environment variables)

| Name | Use |
| --- | --- |
| `ROSTER_DB` | The path of the database file. Default: `data/roster.db` in the start folder. |
| `ROSTER_SEED` | `1` makes fake data in an empty database. `0` makes none. Default: fake data in development, none in production. |
| `APP_ORIGIN` | The public address, for example `https://roster.example.co.nz`. The links in messages and in the log start with it. |

All dates and times use the Auckland time zone. The time zone of the server makes no difference.

## Checks

```bash
npm run check
```

This runs the type check, the lint, and the unit tests. `npm run build` makes a production build.

## Where things are

- `lib/roster.ts`: the rules and the date helpers. No database.
- `lib/store.ts` and `lib/db.ts`: the database code. Only these 2 files use `node:sqlite`, which is an experimental part of Node.
- `lib/auth.ts`: the office cookie.
- `lib/auto.ts`: the clock for the automatic job messages.
- `app/actions.ts`: the actions that change data. Each one gets the data from `officeStore` in `lib/auth.ts`, which checks the office cookie. `lib/actions.test.ts` proves this for each action.
- `app/board.tsx`: the week board for a computer, with the drag and drop.
- `app/phone-board.tsx`: the week board for a phone.
- `app/help/page.tsx`: the guide for the office. Its pictures are in `public/help`. They show the fake data at 1280px and at 390px. Take new pictures when a screen changes.
- `report/`: pictures from the first design check. The app does not use them.

## Not done yet

- Drag and drop on a phone. The week board uses HTML5 drag and drop, which does not work with touch.
- Real WhatsApp messages to each person.
- A real text message for the office link.

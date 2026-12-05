# ACG roster

A roster board for a concrete grinding crew. It replaces the whiteboard photo.
All data is fake. The database is the local file `data/roster.db`. WhatsApp and text messages are mocked.

## Run it

Use Node 22 (22.16 or later). The file `.nvmrc` has the version.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Press "Local test: open the office link". Type a name, then press "Yes, use this device". The first button shows only in development.

To use a phone on the same Wi-Fi, open the "Network" address that `npm run dev` prints, for example `http://192.168.4.134:3000`.
If the address of the computer changes, start the app again. `next.config.ts` reads the address at the start.

To start again with new fake data, stop the app and delete `data/roster.db`.
If the app says that the database is from a different version, do the same.

## Access, with no passwords

- Office link `/o/<token>`: asks for your name and one question, then keeps the device signed in. It can change data. The name shows in the list of devices.
- Crew link `/c/<token>`: shows the roster. It cannot change data and it shows no mobile numbers.
- "Make new links" on the "Who can use it" page stops the old links and signs out all other devices.
- "Remove" of one device also makes a new office link. The other devices stay signed in.

## Pages

| Page | Path |
| --- | --- |
| Week by site (phone: assign crew) | `/` |
| Two weeks by person, with the automatic job messages | `/planner` |
| Days on site: planned days and days with a crew | `/days` |
| Sites | `/sites` |
| People | `/people` |
| Send to WhatsApp group (mock) | `/send` |
| Who can use it | `/access` |
| Settings: the work days of the week | `/settings` |
| Crew link | `/c/<token>` |
| Fake group chat | `/mock-whatsapp` |
| Fake chat with one person | `/mock-whatsapp/<person id>` |

## Automatic job messages (mock)

At 5:00 pm Auckland time, each person on a site the next day gets the job in a fake WhatsApp chat.
A reply of `1` confirms. A reply of `2` reports a problem. The planner shows the reply of each person.
If the roster changes for a day that has messages, only the people whose job changed get a new message.
The clock starts with the server (`instrumentation.ts`). The button "Send these messages now" on the planner does the same at once.

## Settings (environment variables)

| Name | Use |
| --- | --- |
| `ROSTER_DB` | The path of the database file. Default: `data/roster.db` in the start folder. |
| `ROSTER_SEED` | `1` makes fake data in an empty database. `0` makes none. Default: fake data in development, none in production. |
| `APP_ORIGIN` | The public address, for example `https://roster.example.co.nz`. Set it behind a proxy, so the links in messages are correct. |

All dates and times use the Auckland time zone.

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

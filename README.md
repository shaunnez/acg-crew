# ACG roster (stage 1)

A roster board for a concrete grinding crew. It replaces the whiteboard photo.
All data is fake. The database is the local file `data/roster.db`. WhatsApp and text messages are mocked.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Press "Local test: open the office link". That button shows only in development.

To start again with new fake data, stop the app and delete `data/roster.db`.

## Access, with no passwords

- Office link `/o/<token>`: opens the board on a device and keeps the device signed in. It can change data.
- Crew link `/c/<token>`: shows the roster. It cannot change data and it shows no mobile numbers.
- "Make new links" on the "Who can use it" page stops the old links and signs out all other devices.

## Pages

| Page | Path |
| --- | --- |
| Week by site (phone: assign crew) | `/` |
| Sites | `/sites` |
| People | `/people` |
| Send to WhatsApp group (mock) | `/send` |
| Who can use it | `/access` |
| Crew link | `/c/<token>` |
| Fake group chat | `/mock-whatsapp` |

## Checks

```bash
npx vitest run
npx tsc --noEmit
npm run lint
```

The rules are in `lib/roster.ts`. The database code is in `lib/store.ts`. The actions that change data are in `app/actions.ts`.

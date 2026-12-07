# ACG roster: notes for Claude

@AGENTS.md

## What this is

A roster board for a concrete grinding company with about 15 people. Next.js 16 (App Router), React 19, TypeScript, and one SQLite file through `node:sqlite`. No other runtime dependencies. Read `README.md` for the pages, the hosting and the environment variables.

## Commands

- `npm run dev`: the app at http://localhost:3000.
- `npm run check`: type check, lint and unit tests. Run it before each commit.
- `npm run build`: a production build. Run it before a push to `main`.

## Rules of the owner

- Do not add a function and do not remove a function without the approval of the owner. Fix and test what is there. List new ideas as separate suggestions.
- Write the minimum code. Do not add a dependency if the platform can do the work.
- Write all text in Simplified Technical English: the screens, the comments, the commits and the docs. Use short sentences, the active voice, and one word for one thing.
- The users are not technical. Each screen must say what to do next in plain words.
- Keep the tests in `lib/*.test.ts`.

## Rules of the code

- **Access:** each exported function in `app/actions.ts` gets the data from `officeStore()`. Add each new action to `CALLS` in `lib/actions.test.ts`. That test fails if an action is missing.
- **Crew link:** `app/c/[token]/pin.ts` has the one action of the crew link. It only reads: it gives the person of a PIN. Do not send a PIN or a mobile number to the crew page.
- **Database:** only `lib/store.ts` and `lib/db.ts` use `node:sqlite`. There are no migrations. A change to `SCHEMA_VERSION` makes the app refuse an old file, so do not change the tables without a plan for the live data.
- **Dates:** a date is a `YYYY-MM-DD` string in Auckland time. Use the helpers in `lib/roster.ts`. Do not use `new Date()` to get a calendar date.
- **Board drop rule:** `placeProblems` in `lib/roster.ts` decides if a person can go on a site and day. The board refuses a drop that has a problem. The server actions stay permissive.
- **Phone:** an input must have a font size of 16px or more, or the phone zooms in. A button must be 44px high or more.
- **Navigation:** the Back and Forward buttons of the browser must work. Put the week, the day and the open form in the address.
- **Layout:** `.desktop-only` must not set `display`. That rule broke the flex header before.
- **Help pictures:** the files in `public/help` show the fake data of a local run. Take new pictures when a screen in the guide changes.

## What is a test

The job messages to each person go only to the fake chat pages under `/mock-whatsapp`. Each "Open WhatsApp" button is real: it opens `wa.me` with the message. "Send the picture" is real: it opens the share window of the phone with the picture.

## Git and deploy

- The remote is `shaunnez/acg-crew`. A push to `main` deploys to Railway (project `acg-roster`, service `roster`).
- The repository is public. Commit with the GitHub no-reply address that the local git config has. Do not commit real names, real mobile numbers or the database file.
- The local git config has a credential helper that pushes as the GitHub account `shaunnez`.
- After a push, read the deployment state in Railway before you say that the site is updated.

## Verify a change to a screen

1. Run `npm run check`.
2. Look at the screen in a browser at 1440px and at 375px.
3. Make sure that the page does not scroll to the side.
4. For the week board, test a drag with the mouse: a valid drop, a drop on leave, a second site on a day (it goes), a third site on a day (it is refused), a drop on a public holiday, a drop on a site name, and a drag along a row.

## Open work

- Touch drag and drop for the week board on a phone. The owner does this work.

# Technical architecture

## In short

One Next.js application and one SQLite database. Pages read through server functions and changes go through Server Actions. The rules that matter (scoring, habits, recurrence, points) are plain functions with no database or framework in them, so they can be tested on their own.

## Stack

| Choice | Why | Considered instead |
|---|---|---|
| **Next.js 16**, React 19, TypeScript | Pages and server code in one project, one command to run | Separate API and client: two things to deploy for one user |
| **SQLite** through libSQL | One file, no server to install, simple backup. The same driver speaks to Turso if it is ever hosted | PostgreSQL: better for many writers, but someone has to run it |
| **Drizzle** | Typed queries close to SQL, plain SQL migrations | Prisma: heavier, own query engine |
| **Zod** | One schema checks input and gives its type | |
| **Tailwind CSS 4** | Colours and sizes live in one file, `globals.css` | A component library: harder to keep dense and quiet |
| **Own SVG charts** | Bars and meters are all that is needed, about 100 lines | A chart library: large download for two shapes |

## Layout

```
src/domain/       Rules as pure functions, each with tests. Imports nothing from below.
src/db/           Schema, connection, queue for local writes
src/server/       Services: everything that touches the database. Take a Ctx.
src/app/actions.ts  Every change the browser can ask for
src/app/(app)/    Pages
src/components/   Shared interface parts
phone/            The Android app: the same pages and services, built with Vite and Capacitor
scripts/          Setup, migrations, backup, desktop icon
drizzle/          SQL migrations
e2e/              Browser tests, and a year of made-up data for checking charts
```

## How a request works

**Reading.** A page calls `getCtx()`. It checks that the request is meant for this computer, finds the owner (or creates one on the first start), loads settings, works out the user's local day, and settles any finished days that have no stored score. The page then calls services with that `Ctx`.

**Changing.** The browser calls a Server Action. `action(schema, run)` does the same four things every time: load the owner, check the input, run the service, refresh the page data. It returns `{ ok: true }` or `{ ok: false, error }`.

There is no separate REST API, because nothing else would call it. Two small routes exist: `/api/export` for downloads, and `/api/news`, which tells an open window that the phone brought something.

## The phone

The phone app is the same code, not a second app. `phone/vite.config.ts` swaps the few parts that need a server for small stand-ins in `phone/src/`: the router, the database driver (SQLite on the phone), and the session. Actions and services run on the phone itself, so nothing in it needs a connection.

**Reminders.** After every change the app hands Android a list of what is due (`src/server/upcoming.ts`). `Alarms.java` keeps one exact alarm for the next one, sets it again after a restart or a change of clock, and shows late what was missed while the phone was off. `Fetch.java` asks the computer for a newer list about every 15 minutes while the app is closed.

**Keeping two copies the same** (`src/server/sync.ts`):

- Triggers in the database note when each field was last changed, and on which device. No service has to remember to do it.
- To swap, each side sends the rows that changed since last time. For every field the later change wins, so different edits to one task are both kept. Deleted rows leave a mark, so they do not come back.
- What the app does by itself at midnight counts as older than anything a person did. A task ticked on the phone at night stays ticked, even if the computer had already marked it as missed.
- Some places can hold only one thing: a rank in the top three, a running timer, a name. Both sides then come to the same answer by the same rule.
- After each swap the two compare a short summary of what they know. If it differs, they compare everything.

## Whose data

Services take `Ctx`, never a user id from the browser, and every query filters on `ctx.userId`. Ids that arrive in input, such as a goal on a task, are checked to belong to the same user before use. A test tries to reach one user's data as another through each kind of id.

## Time

Two kinds are stored and never mixed: **instants** in UTC, and **local days** as `YYYY-MM-DD` in the user's calendar.

- A day runs from midnight to midnight. Settings can move its start up to 8am.
- The time zone is the one of the device. The open page compares its clock with the stored zone and updates it when they differ, so nothing needs to be set when travelling.
- A local day is fixed when written. Changing time zone later does not move history.
- Dates are calculated on calendar days, not by adding 24 hours, so clock changes cannot skip or repeat one.

## Scores and points

- Committing a plan **copies** importance, estimate and top-three slots into `plan_items`. Scoring reads the copy, so editing or deleting a task cannot rewrite a day.
- A finished day is stored with its inputs, weights and algorithm version. A correction adds a revision, and a database trigger refuses updates.
- Points are a ledger. Each deed has a unique key such as `task:<id>`, so a double click or a retry cannot pay twice.

There is no scheduled job. Days are settled on the next visit, however long that takes. The same step puts the tasks scheduled for the new day on its plan, once, so one that is taken off stays off.

## Writing at the same time

SQLite allows one writer. For a local file, writes wait in a queue inside the app (`src/db/serialize.ts`), and other processes wait up to 5 seconds. Changes that touch several tables run in one transaction. Unique indexes back up the rules that matter: one plan entry per task and day, one task per top slot, one habit entry per day, one running timer.

The queue lives in one process. Several servers sharing one database need Turso, not a file.

## Errors

- `UserError` carries a sentence for the user, such as "That day is sealed."
- Anything else is logged on the server, and the user sees "Something went wrong and nothing was saved."
- A page that fails shows a retry button. Unknown addresses and ids give a 404.
- Ticks appear at once and are undone if the server refuses.

## Security

| Risk | What is done |
|---|---|
| Other people opening it | There is no sign-in. The server listens on `127.0.0.1` only, so nothing else on the network can connect |
| Strangers on the Wi-Fi, once a phone is connected | A separate small server on port 3211 (`src/server/phone.ts`) answers only messages sealed with the key from the code (AES-256-GCM, `src/lib/seal.ts`). Everyone else gets a page with the phone app, or nothing |
| A website pointing its own name at this computer | Requests under any name other than `localhost` or `127.0.0.1` are refused |
| Requests from other sites | Next.js checks the origin of every Server Action. Reading answers across sites is blocked by the browser |
| Scripts in text | User text is never rendered as HTML. A content security policy limits scripts to the app's own |
| Injection | Parameterised queries throughout |
| Formula injection in CSV | Cells starting with `=`, `+`, `-` or `@` are defused |

**Accepted for now.** The content policy allows inline scripts, because Next.js needs them unless every request gets a nonce. The database file is not encrypted, so anyone with access to the computer can read it.

## Privacy

No analytics and no outside requests. Fonts are served by the app. The phone and the computer speak only to each other. The database file, backups, `.env` and the signing key of the phone app are excluded from version control.

## Trade-offs worth knowing

| Decision | Cost |
|---|---|
| Every page is built per request, nothing is cached | More work per page. Measured under 80 ms with a year of data |
| Settling on visit, not on a schedule | The first visit after a long break does more work |
| Analytics are computed from raw rows | Fine for years of one person's data. Would need summary tables for many users |
| Two full copies instead of one server | The phone works anywhere, but the two must agree afterwards. That is the hardest code in the app, so random edits on three devices are part of the tests |
| The computer has the last word on the score of a finished day | Two devices would settle a day from different knowledge. A phone away for days shows its own number until they meet |

# Kept

A personal app for planning a day, keeping habits, and seeing honestly how it went.

Each morning you pick up to three tasks that matter and commit to a plan. At night you close the day and get a score you can take apart line by line. Tasks, habits, focus time, goals, a journal and weekly reviews sit around that loop.

It runs on your own computer, with your data in one file. No paid service, no tracking, no AI.

## Start

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000> and create your account. The first run also creates `.env` with a random secret and `data/kept.db`, your database.

### For everyday use

**With an icon (Windows).** After the first build, `npm run shortcut` puts a Kept icon on your desktop. Clicking it starts the app and opens it in its own window. Closing the window stops it. It uses port 3210 and can be reached from this computer only. Run `npm run shortcut` again if you move this folder.

**From a terminal:**

```bash
npm run setup   # first time only, and before the first build
npm run build
npm start
```

Run `npm run build` again after changing the code. Once your account exists, set `ALLOW_SIGNUP=false` in `.env`: other devices on your network can reach the app while it runs.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server, updating the database first |
| `npm run setup` | Creates `.env` and updates the database. Safe to repeat |
| `npm run build` / `npm start` | Production build, then run it |
| `npm run shortcut` | Puts the Kept icon on the desktop (Windows) |
| `npm run db:backup` | Saves a copy to `backups/`, even while the app is running |
| `npm run password:reset -- you@example.com` | Prints a new password and signs out every device |
| `npm run db:generate` | Writes a migration after a change to `src/db/schema.ts` |
| `npm run db:migrate` | Applies migrations |
| `npm test` | Unit and integration tests |
| `npm run build && npm run test:e2e` | Browser tests. Needs Google Chrome |
| `npm run typecheck`, `npm run lint` | Static checks |

## Settings in `.env`

| Name | Needed | Meaning |
|---|---|---|
| `DATABASE_URL` | Yes | `file:./data/kept.db`, or a Turso address |
| `DATABASE_AUTH_TOKEN` | Turso only | Access token |
| `BETTER_AUTH_SECRET` | Yes | Signs session cookies. The app refuses to serve pages without it |
| `BETTER_AUTH_URL` | Yes | The address you open the app at |
| `ALLOW_SIGNUP` | No | `false` stops new accounts |
| `TRUSTED_ORIGINS` | No | Other addresses you sign in from, separated by commas |

**On your phone at home:** add `http://<your computer's IP>:3000` to `TRUSTED_ORIGINS`, run the built version with `npm start`, and open that address on the same Wi-Fi. `npm run dev` does not work from other devices, because Next.js blocks them. Browser notifications don't work there either: browsers allow them on `localhost` and `https` only.

## Backup and restore

`npm run db:backup` writes a dated copy to `backups/`. To restore, stop the app, copy it over `data/kept.db`, and delete `data/kept.db-wal` and `data/kept.db-shm` if they exist. Settings also has a full export as JSON and tasks as CSV. There is no import.

## Putting it online

> These steps follow from the design but have **not been tried**. Everything verified so far ran on one Windows computer with a local file.

1. Create a [Turso](https://turso.tech) database and note its address and token.
2. Apply the schema from your computer, with `DATABASE_URL` and `DATABASE_AUTH_TOKEN` set to those values: `npm run db:migrate`.
3. Deploy to a Node.js host such as Vercel with `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, a new `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` set to the public `https://` address. The build command is `npm run build`; use `npx next start` instead of `npm start` if the host asks for one.
4. Create your account, set `ALLOW_SIGNUP=false`, and redeploy.

On your own server with a local file, `npm start` is enough. Put it behind HTTPS, and have the proxy set `X-Forwarded-For` itself, because sign-in limits are counted per address.

## Known limits

- Reminders and timer alerts work only while the app is open in a tab. There is no push service.
- No calendar sync, no email, and so no "forgot password" link. Use `password:reset`.
- It needs its server running. There is no offline mode.
- No import from other apps.
- `npm audit` lists 4 moderate issues in `drizzle-kit`'s copy of esbuild. It is a development tool and is not part of the running app.

## Documents

- [User guide](docs/USER_GUIDE.md)
- [How scoring works](architecture/SCORING_ALGORITHM.md)
- [Technical architecture](architecture/TECHNICAL_ARCHITECTURE.md) and [database](architecture/DATABASE_SCHEMA.md)
- [Competitive analysis](research/COMPETITIVE_ANALYSIS.md) and [feature decisions](research/FEATURE_RECOMMENDATIONS.md)
- [Roadmap](docs/DEVELOPMENT_ROADMAP.md) and [testing report](docs/TESTING_REPORT.md)
- [Product](PRODUCT.md) and [design](DESIGN.md)

The name appears in one place in the code: `src/lib/app.ts`.

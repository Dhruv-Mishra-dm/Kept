# Kept

A personal app for planning a day, keeping habits, and seeing honestly how it went.

Each morning you pick up to three tasks that matter and commit to a plan. At night you close the day and get a score you can take apart line by line. A calendar lets you plan the whole year ahead, and each day fills itself from it. Habits, focus time, goals, a journal and weekly reviews sit around that loop.

It runs on your own computer and your Android phone. The phone works without internet, reminds you at the exact time, and swaps changes with the computer over your own Wi-Fi. No account, no sign-in, no paid service, no tracking, no AI.

## Start

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. There is nothing to sign up for. The first run creates `.env` and `data/kept.db`, your database.

### For everyday use

**With an icon (Windows).** After the first build, `npm run shortcut` puts a Kept icon on your desktop. Clicking it starts the app and opens it in its own window. Closing the window stops it. It uses port 3210. Run `npm run shortcut` again if you move this folder.

**On your phone (Android 8 or newer).** Once, on the computer: `npm run phone` builds the app and puts it at `data/kept.apk`. This needs Android Studio. Then, in Kept, open Settings, then Phone, press **Connect a phone** and scan the code with the phone's camera. The [user guide](docs/USER_GUIDE.md#on-your-phone) has the steps.

Keep a copy of `data/phone-signing.jks` and `data/phone-signing.properties`. Android accepts a newer version of the app only if it is signed with the same key. Never put them in the repository.

**From a terminal:**

```bash
npm run setup   # first time only, and before the first build
npm run build
npm start
```

Run `npm run build` again after changing the code.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server, updating the database first |
| `npm run setup` | Creates `.env` and updates the database. Safe to repeat |
| `npm run build` / `npm start` | Production build, then run it |
| `npm run shortcut` | Puts the Kept icon on the desktop (Windows) |
| `npm run phone` | Builds the phone app |
| `npm run db:backup` | Saves a copy to `backups/`, even while the app is running |
| `npm run db:generate` | Writes a migration after a change to `src/db/schema.ts` |
| `npm run db:migrate` | Applies migrations |
| `npm test` | Unit and integration tests |
| `npm run build && npm run test:e2e` | Browser tests. Needs Google Chrome |
| `npx playwright test -c phone/playwright.config.ts` | The same browser tests on the phone app. Needs `npm run phone` first |
| `npm run typecheck`, `npm run lint` | Static checks |

## Who can open it

There is no sign-in, so the app only listens on the computer it runs on. Other devices on your network cannot open it, and it refuses requests that arrive under any other name than `localhost` or `127.0.0.1`. Anyone who can use your Windows account can open it, as with any other program.

After you press **Connect a phone**, a second, much smaller door opens on port 3211 for your own Wi-Fi. Without the secret from the code it gives out only a page with the phone app. Everything the phone and the computer say to each other is encrypted with that secret. **Disconnect** closes the door and forgets the secret.

The page with the app itself comes over plain Wi-Fi, so connect the phone at home and not on a public network.

Do not put it on a public server as it is. It would be open to everyone.

Settings in `.env`: `DATABASE_URL`, the place of the database file, and, if you need another one, `PHONE_PORT`.

## Backup and restore

`npm run db:backup` writes a dated copy to `backups/`. To restore, stop the app, copy it over `data/kept.db`, and delete `data/kept.db-wal` and `data/kept.db-shm` if they exist. Settings also has a full export as JSON and tasks as CSV. There is no import.

## Known limits

- On the computer, reminders and timer alerts work only while Kept is open. On the phone they ring with the app closed.
- The phone and the computer swap changes only on the same Wi-Fi and while Kept is open on the computer. Away from it, both keep working and catch up later.
- While its app is closed, the phone asks the computer for new reminders about every 15 minutes. Something added on the computer for the next few minutes may not ring on the phone.
- If you count up the same habit on both devices while they are apart, the later number wins. They are not added together.
- One computer and one phone. No iPhone version, and no Google Calendar yet.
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

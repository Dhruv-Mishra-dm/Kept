# Testing report

Run on 31 December 2026 and 1 January 2027, on one Windows 11 computer with Node.js 24 and Google Chrome, and on a simulated phone with Android 15. The first real phone, a Samsung, found the last two problems listed below.

## Results

| Check | Result |
|---|---|
| Lint and types | Clean |
| Unit and integration tests | **205 of 205** |
| The tests from before the phone app, with the computer set to UTC, India, New York and Kiritimati | 173 of 173 in each |
| Browser tests on the production build | **19 of 19** |
| The same browser tests on the phone app, where they apply | **17 of 17** |
| Three devices making 220 random changes each time, mostly out of reach of each other | **300 of 300** cases ended with the same data and scores on all of them |
| Every page with a year of made-up data: desktop light, desktop dark, phone | 54 page loads, no errors, no sideways scrolling |
| Slowest page with 1,677 tasks, 500 of them planned ahead, and 342 scored days | 80 ms (Today). The calendar takes 25 ms |
| Accessibility scan (axe-core, WCAG 2.2 AA) of every page, both themes, two sizes | One finding, explained below. Today, Calendar, Tasks and Settings were scanned again after the calendar was added: none |
| Clean copy: `npm ci`, setup, build, start | Works |
| Database update on a copy of a real file from before | Only the four sign-in tables are gone, integrity check passes |
| Desktop icon on Windows 11 | Opens in about 2 seconds, three quick clicks give one window, closing the window stops the app, and a port in use gives a readable message |
| Design checker (Impeccable) | No findings |

Repeat with `npm test`, then `npm run build && npm run test:e2e`, then `npx playwright test -c phone/playwright.config.ts`. For more random cases: `SYNC_SEEDS=300 npx vitest run src/server/sync.test.ts`.

## On the simulated phone

| Tried | Result |
|---|---|
| The Connect button on the page in Chrome, with the app closed and with it open | The app asks, connects and copies everything. In version 1.0 it only opened, see below |
| A reminder with the app closed, in flight mode | Rang 1 second after the minute |
| A reminder after a restart of the phone, without opening the app | Rang on time |
| A reminder that came due while the phone was off | Shown 8 seconds after it was on again |
| Both apps left open over midnight | Both moved to the new day by themselves within 10 seconds, with the same plan |
| A task added on the computer while the phone app is closed | Fetched by the background job and rang on time, also after the app was opened away from the computer. The job was started by hand for this |
| Changes on both sides without a connection | Merged when it came back. All tables the same |
| A copy of a real database | Connected in 1 to 2 seconds, all tables the same, also after changes on both sides |
| A year of made-up data (2,800 tasks) | Connected in 12 seconds. Pages open in 0.2 to 0.5 seconds |
| The app stopped by force within a fraction of a second after adding a task, five times | All five tasks there, file intact |
| Writing the evening review while a change arrives | The text stays, on both sides |
| Notifications refused | The app says that reminders can't ring and opens the right Android setting |
| Small screen, text at 150%, dark mode | No sideways scrolling, nothing cut off |
| Disconnecting on either side | The door closes, the key is gone, both keep their data |

## What is covered

| Area | Checked |
|---|---|
| Scoring | Each of the eight requirements in the brief, the calibration table, band edges, 2,000 random days staying within 0 to 100, stored scores recomputed from their inputs, and the total shown on the page always leading to the score |
| Plan | A missed task that is dropped, moved, downgraded or deleted does not help. Drafts are not scored. Late work rescues half at most |
| History | Corrections add a revision. Older days are sealed. New settings do not change old days |
| Points | Eight completions at the same moment pay once. Undo and redo does not get past the caps |
| Habits | Weekly habits, amounts, limits, reserve days, streaks, strength |
| Repeats | One per date, no pile-up, month ends, stop and delete |
| Time | Work after midnight, clock changes, time zones, following the device to another zone |
| Planning ahead | Tasks appear on their own day, in order of time, and only once. A change of date or time moves them. Repeats are drawn for the whole year. A list is saved completely or not at all |
| Owner | Created on the first start, once. Data from before the sign-in was removed is taken over |
| Browser | A whole day from plan to close, tasks, repeats, habits with a reminder, editing habits, focus, goals, theme, export, planning a day, a repeat and a pasted list in the calendar, every link with nothing in the app, a tab left open overnight, and the end of a focus session seen from another page |

## Security checks

| Tried | Answer |
|---|---|
| Opening a page or the export under another name than `localhost` or `127.0.0.1` | Refused, no data |
| Opening the app from another device | Not possible: the server listens on `127.0.0.1` only |
| The door for the phone, before one is connected | Closed |
| The door without the key: other pages, the database file, the export, broken and random messages | 403 or 404, nothing about the data, and it stays up |
| A message with the wrong key, or for another purpose | 403 |
| An answer recorded and played back to another question | Does not open |
| 33 MB in one message | Refused |
| The old key after disconnecting and connecting again | 403 |
| A backup taken while running | Opens, passes SQLite's integrity check |

## Problems found and fixed

Found by tests, by looking at every screen, or in review:

- Plans that were never committed were scored as zero.
- Ticking and then unticking a task outside the plan left it on the plan.
- Correcting yesterday used settings changed since then.
- A focus session under a minute ended on the server but stayed on screen.
- The weekly review judged a running week as if it were over.
- In a tab that stayed visible overnight, the first tick of the morning would have been saved to yesterday. The page now moves to the new day by itself, but waits while you are typing.
- The end of a focus session was announced only on the Focus page.
- Clicking the desktop icon again while it was starting made two copies collide: 37 seconds and a false error. Only one start runs at a time now.
- With more than 200 open tasks, the list was cut before it was sorted, so an urgent older one could be missing.
- Today listed the same task under the plan and under deadlines.
- The day page could show "81.5" next to a score of 81.
- "every week" was not understood in quick add.
- Dates in the middle of a sentence lost their capital: "28 dec".
- The build failed on a fresh copy, because the data folder did not exist yet.
- Some side areas had no name for screen readers, and one scrolling area could not be reached by keyboard.

Found in the bug hunt after the phone app was built:

- Typing "Dentist tomorrow" on Today also put it on today's plan.
- Unticking "Put it on today's plan" once stayed that way for every later task.
- The add box opened with the cursor on its close button, so the first typed space closed it.
- The same finished day could have a different score on the phone and the computer.
- A repeat that was stopped on one device while the other was offline could stay open on one and skipped on the other for good. The same went for a rest day that only one of them knew about.
- Deleting a habit on the phone changed old scores on the computer.
- A page of a repeating task gave "not found" on the computer.
- A reminder fetched in the background was lost when the app was opened away from the computer.
- Scanning the code a second time replaced changes that had not been sent yet.
- A computer restored from an old backup did not get the newer changes back from the phone.
- Android's Back button changed the page behind an open box instead of closing it.
- Version 1.0, built from a fresh copy, lacked the part that hears the Connect button, so a phone could not connect. Found on the first real phone. The build now includes it.
- Long task names made Today twice as wide as a phone, so it had to be slid sideways. The tests only had short names. Every page is now also checked with very long ones.
- The time box in the calendar was blank on Android, without a hint what it is for.
- Taking in a year of data when a phone connects was slow. It is eight times faster now.

## The open accessibility finding

On a phone, the habit month scrolls sideways under the column of names, so the day at the edge can be partly covered and smaller than 24 px. Scrolling uncovers it.

## Not tested

- **A real phone over time.** One has connected and copied its data. Everything else above comes from a simulated one. Not proven: the battery savers of phone brands, a phone in deep sleep overnight, and a connection through a real router.
- **The 15 minutes** between two background visits to the computer. Android decides the exact moment.
- **Finding the computer again after its address changed.** If that fails, scanning the code again helps, and nothing is lost.
- **Two people typing in the same field within a sixtieth of a second.** Either one may win.
- **Other browsers.** Only Chrome. No Safari or Firefox.
- **A screen reader.** The automatic scan does not replace one.
- **Real use over time.** The year of data was generated. Whether the weights feel right is something only daily use can show.
- **Many users at once.** It is built for one person.
- The scan of every page at three sizes was run before the calendar was added. Everything else was run after it.
- `npm audit` lists 4 moderate issues in a development tool (`drizzle-kit`). They are not in the running app and are not fixed.

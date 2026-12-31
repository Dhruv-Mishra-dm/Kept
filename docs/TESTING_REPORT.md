# Testing report

Run on 31 December 2026, on one Windows 11 computer with Node.js 24 and Google Chrome, against the finished code.

## Results

| Check | Result |
|---|---|
| Lint and types | Clean |
| Unit and integration tests | **173 of 173** |
| The same tests with the computer set to UTC, India, New York and Kiritimati | 173 of 173 in each |
| Browser tests on the production build | **16 of 16** |
| Every page with a year of made-up data: desktop light, desktop dark, phone | 54 page loads, no errors, no sideways scrolling |
| Slowest page with 1,677 tasks, 500 of them planned ahead, and 342 scored days | 80 ms (Today). The calendar takes 25 ms |
| Accessibility scan (axe-core, WCAG 2.2 AA) of every page, both themes, two sizes | One finding, explained below. Today, Calendar, Tasks and Settings were scanned again after the calendar was added: none |
| Clean copy: `npm ci`, setup, build, start | Works |
| Database update on a copy of a real file from before | Only the four sign-in tables are gone, integrity check passes |
| Desktop icon on Windows 11 | Opens in about 2 seconds, three quick clicks give one window, closing the window stops the app, and a port in use gives a readable message |
| Design checker (Impeccable) | No findings |

Repeat with `npm test`, then `npm run build && npm run test:e2e`.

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
| Connecting from another device | Not possible: the server listens on `127.0.0.1` only |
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

## The open accessibility finding

On a phone, the habit month scrolls sideways under the column of names, so the day at the edge can be partly covered and smaller than 24 px. Scrolling uncovers it.

## Not tested

- **Other browsers.** Only Chrome. No Safari, Firefox or a real phone: phone results come from Chrome imitating one.
- **A screen reader.** The automatic scan does not replace one.
- **Real use over time.** The year of data was generated. Whether the weights feel right is something only daily use can show.
- **Many users at once.** It is built for one person.
- The scan of every page at three sizes was run before the calendar was added. Everything else was run after it.
- `npm audit` lists 4 moderate issues in a development tool (`drizzle-kit`). They are not in the running app and are not fixed.

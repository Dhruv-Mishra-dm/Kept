# Testing report

Run on 31 December 2026, on one Windows 11 computer with Node.js 24 and Google Chrome, against the finished code.

## Results

| Check | Result |
|---|---|
| Lint and types | Clean |
| Unit and integration tests | **153 of 153** |
| The same tests with the computer set to UTC, India, New York and Kiritimati | 153 of 153 in each |
| Browser tests on the production build | **12 of 12** |
| Every page with a year of made-up data: desktop light, desktop dark, phone | 54 page loads, no errors, no sideways scrolling |
| Slowest server response in that run (1,170 tasks, 342 scored days) | 74 ms |
| Accessibility scan (axe-core, WCAG 2.2 AA) of every page, both themes, two sizes | One finding, explained below |
| Clean copy: `npm ci`, setup, build, start | Works |
| `npm run dev`, signing up and opening every section | Works, no console errors |
| `npm start` through the computer's network address, phone-sized | Works with `TRUSTED_ORIGINS` set |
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
| Time | Work after midnight, clock changes, time zones |
| Accounts | One user cannot read or change another's data. Export has only your own rows. Deleting an account leaves nothing |
| Browser | A whole day from plan to close, tasks, repeats, habits with a reminder, focus, goals, theme, password change, sign out, export, account deletion, every link on an empty account, a tab left open overnight, and the end of a focus session seen from another page |

## Security checks by hand

On a production copy with rate limits on:

| Tried | Answer |
|---|---|
| Any page signed out | Sent to sign in |
| Export signed out | 401 |
| 11 wrong passwords in a row | 401 for the first 8, then 429 |
| A sign-in request from another site, with and without a session cookie | 403 |
| A 9-character password | Refused. 10 characters are accepted |
| Running without a secret | The app refuses to serve pages |
| Old password after a reset | Refused, and the new one works |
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
- The day page could show "81.5" next to a score of 81.
- "every week" was not understood in quick add.
- Dates in the middle of a sentence lost their capital: "28 dec".
- The build failed on a fresh copy, because the data folder did not exist yet.
- Some side areas had no name for screen readers, and one scrolling area could not be reached by keyboard.

## The open accessibility finding

On a phone, the habit month scrolls sideways under the column of names, so the day at the edge can be partly covered and smaller than 24 px. Scrolling uncovers it.

## Not tested

- **Hosting.** Turso, Vercel and HTTPS have not been tried.
- **Other browsers.** Only Chrome. No Safari, Firefox or a real phone: phone results come from Chrome imitating one.
- **A screen reader.** The automatic scan does not replace one.
- **Real use over time.** The year of data was generated. Whether the weights feel right is something only daily use can show.
- **Many users at once.** It is built for one person.
- The page scan, timings and accessibility scan were run just before two of the fixes above (the open tab and the focus alert), which add nothing visible. All other tests were run after them.
- `npm audit` lists 4 moderate issues in a development tool (`drizzle-kit`). They are not in the running app and are not fixed.

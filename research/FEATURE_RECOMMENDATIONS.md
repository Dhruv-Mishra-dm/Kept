# Feature recommendations

What gets built, what does not, and why. Evidence is in `COMPETITIVE_ANALYSIS.md`.

## Where this departs from the brief

| Brief | Decision | Reason |
|---|---|---|
| Overview and My Day as two screens | One screen, **Today** | Both answer "what now?". Two screens means checking two places every morning. All eight dashboard items in the brief are on Today |
| Priority *and* importance on a task | Importance is set by hand; priority is **worked out** from importance and deadline | Two similar dropdowns get filled in carelessly. People already over-weight urgency (Zhu et al. 2018) |
| Goal → Milestone → Project → Task → Action | Goal → Milestone → Task → Step, and goals can sit under goals | Five levels is filing, not planning. A monthly goal under a long-term goal does a project's job |
| "Poor Execution" | "Off day" | The label describes the day, not the person |
| Weights 30/20/15/15/10/10 | 30/20/20/15/10/5, with priorities first | The brief's first rule is that small tasks must not make up for important ones. See the scoring document |
| Missed-day reset | Strength, reserve days, rest days | One miss does not undo a habit (Lally et al. 2010) |
| Notifications table | Left out | Without a push service it would be an empty promise. Reminders fire while the app is open and the interface says so |

## Added because of the paper tracker

Not in the written brief, but the app cannot replace the paper without them: **daily numbers** (weight, sleep hours, anything else), **one memorable moment a day**, and a **month grid** of habits by day. None are scored.

## Ideas evaluated

Scale: value and usefulness 1–5; build cost S / M / L. Everything marked MVP, Phase 2 or Phase 3 is built. "Later" and "No" are not.

| # | Idea | Value | Build | Running cost | Privacy | Long-term use | Decision |
|---|---|---|---|---|---|---|---|
| 1 | Score receipt: open any score into its inputs | 5 | S | None | Local | 5 | **MVP** |
| 2 | Weekly review from the week's own data | 5 | M | None | Local | 5 | **Phase 2** |
| 3 | Reality check: usual finished minutes vs today's plan | 5 | S | None | Local | 5 | **Phase 2**, shown while planning |
| 4 | Left-over triage: today, later or drop | 5 | S | None | Local | 5 | **MVP** |
| 5 | Kept rate (discipline index) | 4 | S | None | Local | 5 | **Phase 2** |
| 6 | Postponement patterns by task and category | 4 | S | None | Local | 4 | **Phase 3** |
| 7 | Productivity debt: open commitments and their age | 3 | S | None | Local | 3 | **Phase 3**, folded into 6 |
| 8 | Reserve days for habits | 5 | S | None | Local | 5 | **MVP** |
| 9 | Rest days | 5 | S | None | Local | 5 | **MVP** |
| 10 | Quantity habits ("5 pages") with partial credit | 4 | S | None | Local | 5 | **MVP** |
| 11 | Daily numbers, never scored | 4 | S | None | Health-like data, local | 5 | **MVP** |
| 12 | One-line quick add | 5 | M | None | Local | 5 | **MVP** |
| 13 | Automatic prioritisation | 4 | S | None | Local | 4 | **MVP** |
| 14 | Energy-based planning | 3 | S | None | Local | 3 | **Phase 3**, as a suggestion |
| 15 | Best focus hours from session history | 3 | S | None | Local | 4 | **Phase 3** |
| 16 | Distraction log inside a focus session | 3 | S | None | Local | 3 | **Phase 2** |
| 17 | 30-day challenge | 3 | S | None | Local | 3 | **Phase 2**, as a habit with an end date |
| 18 | Estimate calibration: "you take 1.4× as long on Coding" | 4 | S | None | Local | 5 | **Phase 3** |
| 19 | Late-night day boundary (a day starts at 4am) | 4 | S | None | Local | 5 | **MVP** |
| 20 | Habit cue ("after I…") | 3 | S | None | Local | 4 | **MVP** |
| 21 | Journal of moments and lessons, searchable | 4 | S | None | Sensitive text | 5 | **MVP** close-the-day, Phase 2 search |
| 22 | Full export | 4 | S | None | User-triggered | 5 | **MVP** |
| 23 | Calendar sync (Google) | 4 | L | None | Third-party access | 4 | **Later**: needs OAuth and a public address |
| 24 | Push reminders | 4 | M | Needs hosting | Device tokens | 4 | **Later** |
| 25 | AI planning or summaries | 3 | M | Per use | Sends journal text out | 3 | **Later**, opt-in only |
| 26 | Correlations ("sleep vs score") | 2 | S | None | Health-like | 3 | **Later**: needs months of data to be honest |
| 27 | Friends, leaderboards | 1 | L | Hosting | High | 1 | **No** |
| 28 | Money stakes | 1 | L | Payments | High | 1 | **No** |

## Prioritisation method

| Method | Strength | Weakness here |
|---|---|---|
| Eisenhower matrix | Separates urgent from important | Four boxes, no order inside a box |
| ABC | Simple | Everything becomes an A |
| Impact vs effort | Good for projects | Two guesses per task |
| Earliest deadline first | Never late | Rewards urgency |

**Chosen: importance first, deadline second.** You set importance. The deadline can move a task up *within reach* of the next level, never past it: a low-importance task due today still ranks below a high-importance task with no deadline. Eisenhower's insight, produced as a sorted list and without a second dropdown.

`rank = importance × 10 + urgency`, where urgency is 0–9 from days left (overdue or today 9, tomorrow 7, within 3 days 5, within a week 3, later 1, none 0).

## Navigation

Today · Tasks · Habits · Focus · Goals · Insights · Journal, with Settings at the foot. Weekly review lives in Insights. On a phone: Today, Tasks, Habits, Focus and More.

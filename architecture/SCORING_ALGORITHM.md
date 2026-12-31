# Scoring algorithm

Version **1**. Code: `src/domain/scoring.ts`. Tests: `src/domain/scoring.test.ts`.

> The score describes how closely a **day** matched what you said it would be. It says nothing about your worth, and a low score is often just a bad plan.

Research supports the *mechanisms* below. No study gives the exact weights or band edges: those are design judgements, and the weights can be changed in Settings.

## The score in one paragraph

Six parts, each from 0 to 100%. A part that does not apply today is left out and the others share its weight. Your most important tasks then set a ceiling on the total. The result is stored with everything needed to compute it again.

## The six parts

| Part | Weight | How it is measured | Left out when |
|---|---|---|---|
| **Top three** | 30 | Finished share of your most important tasks. Slots count 50/30/20, or 60/40 for two | Nothing of medium importance or above is planned |
| **Plan** | 20 | Finished share of the plan, weighted by importance | No plan |
| **Habits** | 20 | Average credit across the habits due today | None due |
| **Focus** | 15 | Focus minutes ÷ your daily target, up to 100% | Target is off |
| **Goals** | 10 | Did anything move a goal forward? | No active goals |
| **Estimates** | 5 | How close actual time was to the estimate | No finished task has both |

### Why these differ from the starting hypothesis

The brief suggested Task 30, Priority 20, Habit 15, Focus 15, Time 10, Goal 10.

- **Priority and Task swapped.** With tasks at 30 and priorities at 20, finishing many small things beats finishing the important ones, which the brief's own first rule forbids.
- **Habits up to 20.** Repetition is what makes a habit form (Lally et al. 2010), and it is the part most in your control on a bad day.
- **Time management down to 5.** Almost everybody underestimates (Buehler et al. 1994). Weighing it heavily punishes honesty and rewards padding the estimate. It is more useful as feedback, so it also feeds the reality check.

## Rules

**Importance values.** Low 1 · Medium 3 · High 6 · Critical 10.

**Commit.** Committing the plan takes a snapshot: importance, estimate and top-three slots. Later edits, postponing, dropping or deleting a task do not change the snapshot. If you never press commit, the plan commits itself when you finish the first task on it. A plan that was neither committed nor started is a draft: once the day is over it is not scored, so putting a task on Saturday and never opening the app does not store a zero.

**Top three.** Only tasks of medium importance or above can hold a slot. If you did not choose any, the most important planned tasks stand in, so skipping the choice is not a way around it.

**Plan.** Counts your most important items up to the daily task limit (default 6). Items past the limit are a bonus: finished or not, they change nothing.

- *Small tasks can lower this part, never raise it.* `plan = important × (0.85 + 0.15 × small)`, where `important` is the weighted completion of medium-and-above items and `small` is the completed share of low items.
- *Late additions can rescue, never inflate.* Work added after committing makes up for at most **half** of the weight you missed. Late low-importance tasks count for nothing.

**Habits.** Kept = 1. Quantity habits earn partial credit (3 of 5 pages = 60%). Limits ("at most 30 minutes") lose credit as you go over, reaching 0 at twice the limit. A habit you do *N* times a week is only a miss once the week no longer has room for it. Reserve days are left out entirely.

**Focus.** Stops at the target. Six hours against a two-hour target scores the same as two.

**Goals.** A finished task of medium importance or above linked to an active goal earns full marks. A linked habit, or 25 minutes of focus on a linked task, earns half each.

**Estimates.** `min(estimate, actual) ÷ max(estimate, actual)`, averaged; within 20% counts as perfect. Uses the estimate from the snapshot.

**Ceiling.** `55 + 45 × top three`. Miss all of them and the best the day can be is 55, whatever else you did. If nothing on the plan is important, the ceiling is 70.

**Total.** `min(ceiling, Σ weight × part ÷ Σ weights that apply)`, rounded to one decimal and then to a whole number. The day page shows the one-decimal figure, so the score always follows from what you can see.

## Day types

| Type | When | Shown as | In averages |
|---|---|---|---|
| Scored | There was a plan | Number and band | Yes |
| Partial | No plan, but habits or focus were logged | Number marked "partial" | No |
| Rest | You marked a rest day | "Rest" | No |
| No record | Nothing logged | Empty | No |

Partial days are kept out of averages so that skipping the plan on a hard day cannot protect the number. The count of planned days is always shown next to the average.

## Bands

| Score | Band |
|---|---|
| 90–100 | Exceptional |
| 75–89 | Strong |
| 60–74 | Solid |
| 40–59 | Uneven |
| 0–39 | Off day |

Lower edges than the brief's example. Only about 30% of students in Buehler's study finished when they predicted, so finishing everything is not a normal day. Calibration against typical days, asserted in the tests:

| Day | Top three | Plan | Habits | Focus | Goals | Est. | Score |
|---|---|---|---|---|---|---|---|
| Everything done | 100% | 100% | 100% | 100% | 100% | 100% | 100 Exceptional |
| All three, most of the rest | 100% | 80% | 80% | 90% | 100% | 80% | 90 Exceptional |
| Two of three | 80% | 65% | 70% | 70% | 100% | 70% | 75 Strong |
| One of three | 50% | 45% | 60% | 50% | 50% | 60% | 52 Uneven |
| Busy, nothing important | 0% | 20% | 100% | 100% | 0% | 100% | 44 Uneven |

**Today is provisional.** Until the day is closed the app shows points earned so far, with no band. Otherwise every morning would open on "Off day".

## Closing, sealing and reproducing

1. **Live.** Today's score is computed from current data.
2. **Closed.** You close the day, or it is closed for you on your next visit. A row is written with the inputs, weights, algorithm version, breakdown and score.
3. **Correctable.** Yesterday can still be corrected, since people forget to tick things. A changed score writes a **new revision**. Nothing is overwritten.
4. **Sealed.** Older days cannot change. Their habits can still be filled in for the record, which updates habit statistics and not the score.

A test recomputes every stored score from its stored inputs. A database trigger refuses updates to stored scores.

## Kept rate

The long-run discipline measure. It is not an average of daily scores: it ignores how much you planned, how long you focused and how good your estimates were. It asks only *when you made a promise, did you keep it?*

Over the last 30 days, leaving out rest days and reserve days:

| Promise | Share |
|---|---|
| Top-three tasks finished on the day | 40% |
| Due habits fully kept | 40% |
| Days that had a plan | 20% |

A person with small honest plans can have a high kept rate and modest daily scores. It appears after 7 days of use; before that the app says how many days are left.

## Habit strength

`strength = strength × m + credit × (1 − m)` for each time the habit was due, with `m = 0.5^(1 / (13 × √f))` and `f` the times per day it is due (daily 1, weekly 1/7). This is Loop Habit Tracker's published formula, restated per opportunity instead of per calendar day. A perfect daily habit reaches 80% in a month; one miss after that costs about four points.

Each habit has **two reserve days a month**, spent by hand. Rest days are free. Neither breaks a streak or lowers strength.

## XP

XP records effort over months. It never affects the score and is never taken away for missing something.

| Source | XP |
|---|---|
| Task: low / medium / high / critical | 2 / 10 / 20 / 30 |
| Hard task | +5 |
| Top-three task | +10 |
| Habit: easy / medium / hard | 3 / 5 / 8 |
| Focus | 1 per 5 minutes, up to the daily target |
| Closing the day | 10 |
| Milestone / goal | 30 / 100 |
| A week with five or more closed days | 50 |

Low-importance tasks earn XP five times a day at most, and all tasks together stop at 120 a day. Level *n* starts at `50 × n × (n − 1)` XP: level 2 at 100, level 5 at 1,000, level 10 at 4,500.

**No duplicates.** Each award has a unique key per user, such as `task:<id>`, `habit:<id>:<date>` or `close:<date>`, enforced by the database. Undoing a completion marks the award as revoked; doing it again restores the same award at the same value. Repeated or simultaneous requests cannot create a second one.

## Known limits

- **It believes what you tell it.** Call trivial work "high" and it counts as high. The task limit and ceiling bound the damage; they cannot detect it.
- **A small plan, fully kept, scores well.** Deliberate: rewarding bigger plans rewards overwork.
- **Focus only knows about sessions you ran or logged.**

# User guide

## Opening Kept

Double-click the **Kept** icon on the desktop. A small "Opening Kept…" sign appears, and the window opens after about two seconds. The first time after switching the computer on can take longer. Closing it stops the app, and everything is already saved. A running focus timer carries on counting, but reminders need the window open. To keep it handy, pin the desktop icon rather than the open window, because only the icon starts the app.

There is no account and nothing to set up. Your data stays on this computer.

## Planning the year

Open **Calendar**, pick a month at the top and tap a day. Type a task and press Enter. The box stays ready for the next one, so a week takes a minute.

- **Time and repeat** sit under the box. You can also type them: `Gym every mon, wed 6am`.
- **Paste a list** to add many at once, one task a line. A line can name its own day: `Physics exam 15 mar 2027 10am`. Lines without a date go on the day you picked.
- **Repeats** show on every coming date with a dashed box. Each becomes a real task when its day comes.
- Planned tasks stay out of the way until their day. Then they are already on Today, earliest first.
- To change a date or time, click the task. The menu beside it skips one date or stops the repeat.

## The daily loop

**Morning, about two minutes.** Open Today.

1. What you planned for today in the calendar is already there. If something was left over from before, choose **today**, **another day** or **drop** for each one.
2. Add tasks from the list below the plan, or press **Q** to write a new one.
3. Mark up to three with the highlighter. They decide how high the day can score.
4. Compare the total with what you usually finish, then **Commit to this plan**. If you skip this, ticking the first task does it for you.

**During the day.** Tick tasks and habits as you go. If a task had an estimate, type how long it took. Anything you add after committing is marked "Added later".

**Night.** The day ends by itself at midnight and its score is stored. If you like, press **Close the day** first to write a few words about it. You can still correct things until the end of the next day.

A day runs from midnight to midnight by the clock where you are, and it follows you to another time zone. If you often work past midnight, Settings can start the day later.

## Quick add

Press **Q** (or Ctrl+K) anywhere and write one line:

`Finish lab report fri 90m !high #academics`

| Write | Meaning |
|---|---|
| `today`, `tomorrow`, `fri`, `12 mar`, `15 mar 2027` | Date |
| `7am`, `18:30` | Time |
| `45m`, `1h30m` | Estimate |
| `!low` `!medium` `!high` `!critical` | Importance |
| `#academics` | Category if one matches, otherwise a tag |
| `every day`, `every mon`, `every weekday`, `every week`, `every month` | Repeat |

The line below the box shows what was understood. Put words in "quotes" to keep them as they are.

## Tasks

- You set **importance**. The order also takes the deadline into account, but a deadline never lifts a small task above an important one.
- **Hide until** keeps a task out of the way until that date.
- **Repeating tasks** create one copy on each date. If you miss some, only the latest appears and the rest are recorded as skipped.
- **Steps** split a task into small actions.
- **Archive** hides a task. **Delete** is permanent, but days you already committed keep their record.

## Habits

- **Edit habits**, on Today and on the Habits page, lists them all: click a name to change it, remove one, or add another. **Details** has the days, reminder and target. Removed habits wait under Archived.
- **Do it** habits are kept by doing them, **avoid** habits by staying at or under a limit.
- Count an amount and you get partial credit: 5 of 10 pages is 50%.
- **Reserve days:** two a month for each habit. They protect the streak and are left out of the score.
- **Strength** rises each time you keep a habit and dips when you miss. One bad day costs a little.
- In the month grid you can fill in any past day. Days before yesterday keep the score they had.

## Focus

Choose a task and a length, then start. The timer keeps running if you close the tab or change device. One session runs at a time. If you leave it running, time stops counting 15 minutes after the planned end. Writing down a distraction never affects the score.

Focus stops adding to the score at your daily target, so there is nothing to gain from overworking.

## Goals

Measure a goal by **milestones and tasks**, or by **a number** such as 200 problems. Link tasks and habits to it, and put smaller goals under bigger ones.

## Insights

- **Overview:** scores, tasks, focus, deadlines and habits, filtered by dates, category, importance, goal or habit.
- **Weekly review:** built from your own week, with room for your words. A running week is compared with the same days of the week before.
- **Patterns:** how long things really take you, when you focus best, what keeps being postponed. Each waits until there is enough data.
- **Progress:** level, achievements and records.

Click any day in the Journal to see exactly how its score adds up.

## The score

| Part | Weight |
|---|---|
| Top three | 30 |
| Plan | 20 |
| Habits | 20 |
| Focus | 15 |
| Goals | 10 |
| Estimates | 5 |

Parts that don't apply are left out and the others share their weight. Missing all three top tasks caps the day at 55. You can change the weights in Settings; stored days keep the ones they had.

A **rest day** has no score and does not count in averages. **Points and levels** are separate: they never go down for a bad day and never change the score.

## Settings worth a look

- **Daily numbers:** sleep, weight or anything else you measure once a day. Never scored. Type past values straight into the Journal.
- **Weekly rest days**
- **Export:** everything as JSON, or tasks as CSV.

## When something is off

| Problem | Fix |
|---|---|
| The icon says something went wrong | Details are in `errors.log` in the folder `%LOCALAPPDATA%\Kept` |
| The icon stopped working after moving the folder | Run `npm run shortcut` in the new place |
| No reminders | Turn on notifications in Settings and keep the Kept window open |
| Wrong day or time | Kept uses the clock and time zone of the computer. Check them in the Windows settings |

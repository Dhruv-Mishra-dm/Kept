# Database

SQLite. Defined in `src/db/schema.ts`; migrations are in `drizzle/`. Every table below except the two for syncing belongs to a user, directly or through its parent, and deleting the user deletes all of it.

## Relationships

```mermaid
erDiagram
  user ||--|| settings : has
  user ||--o{ goals : owns
  goals ||--o{ goals : "part of"
  goals ||--o{ milestones : has
  goals ||--o{ goal_logs : "number progress"
  goals |o--o{ tasks : serves
  goals |o--o{ habits : serves
  milestones |o--o{ tasks : groups
  categories |o--o{ tasks : labels
  series |o--o{ tasks : repeats
  tasks ||--o{ subtasks : steps
  tasks }o--o{ tags : task_tags
  days ||--o{ plan_items : plans
  tasks |o--o{ plan_items : "copied into"
  tasks |o--o{ focus_sessions : "worked on"
  focus_sessions |o--o{ distractions : during
  habits ||--o{ habit_logs : logs
  metrics ||--o{ metric_logs : logs
  user ||--o{ daily_scores : "one per day and revision"
  user ||--o{ xp_events : ledger
  user ||--o{ achievements : earned
  user ||--o{ weekly_reviews : writes
```

`days` and `plan_items` share `user_id` and `day`. That link is by value, without a foreign key.

## Tables

| Table | One row is | Worth knowing |
|---|---|---|
| `user` | The one owner | Every other row hangs off it. Name and email are not used. Its columns must not change: SQLite would rebuild the table and delete everything linked to it |
| `settings` | A user's preferences | `settled_through` is the last day whose score is stored |
| `categories`, `tags` | A label | Names are unique per user. Categories are archived, not deleted |
| `goals`, `milestones`, `goal_logs` | A goal, a step in it, an amount logged | `progress_mode` is `work` or `number` |
| `series` | The rule of a repeating task | Occurrences are ordinary tasks |
| `tasks` | A task, or one occurrence | `start_min` is the time, in minutes after midnight. `missed` is only for a repeat overtaken by the next one |
| `subtasks`, `task_tags` | A step, a tag on a task | |
| `days` | A day the user touched | Commit and close times, rest, mood, energy, journal text |
| `plan_items` | A task on a day's plan | Holds a **copy** of title, importance, estimate and slot. Scoring reads this copy |
| `habits`, `habit_logs` | A habit, one day of it | State is `done`, `missed` or `reserve` |
| `focus_sessions`, `distractions` | A timer run, an interruption | `ended_at` is empty while running |
| `metrics`, `metric_logs` | A daily number, one value | Never scored |
| `daily_scores` | One stored score | **Append-only**, with inputs, weights and version |
| `xp_events` | One deed that paid points | Undoing sets `revoked_at` |
| `achievements`, `weekly_reviews` | | |
| `sync_cells` | When one field was last changed, and on which device | Written by triggers. `*` stands for the whole row when it was added, `-` for its deletion |
| `sync_state` | This device | Its id, its clock and the phone or computer it is connected to, with the secret they share |

## Rules the database enforces

| Rule | How |
|---|---|
| Points are paid once for each deed | Unique `(user_id, key)` on `xp_events` |
| Stored scores never change | Trigger `daily_scores_immutable` refuses updates |
| One revision number per day | Unique `(user_id, day, revision)` |
| A task is on a day's plan once | Unique `(user_id, day, task_id)` |
| One task per top slot, slots 1 to 3 | Unique `(user_id, day, top_rank)` and a check |
| One entry per habit and day | Unique `(habit_id, day)` |
| One occurrence per repeat and date | Unique `(series_id, occurrence_date)` |
| One running timer | Unique `user_id` where `ended_at` is null |
| Values in range | Checks on importance, difficulty, energy, mood and times a week |

## Deleting

- **User:** everything goes.
- **Goal:** milestones and logged amounts go. Tasks and habits stay, unlinked.
- **Task:** steps and tags go. Plan entries and focus sessions stay, so past days keep their record.
- **Habit:** its entries go. Archiving keeps them.

## Types

Ids are random UUIDs. Instants (`*_at`) are UTC milliseconds. Local days (`day`, `*_date`) are `YYYY-MM-DD` text. Lists and rules are JSON.

## Changing the schema

1. Edit `src/db/schema.ts`.
2. `npm run db:generate`, then read the SQL it wrote.
3. `npm run db:backup`.
4. `npm run dev` or `npm start` applies it.

## Backup

`npm run db:backup` uses SQLite's `VACUUM INTO`, which gives a consistent copy while the app is running. Copying `kept.db` by hand while it runs can miss recent changes held in `kept.db-wal`.

/**
 * Two kinds of time are stored, and never mixed:
 *  - instants (`*_at`): UTC milliseconds
 *  - local days (`day`, `*_date`): "YYYY-MM-DD" in the user's own calendar,
 *    fixed when written. Changing time zone later never moves history.
 */
import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { ScoreInputs, ScoreResult, ScoreWeights } from "@/domain/scoring";
import type { RecurrenceRule } from "@/domain/recurrence";

const at = (name: string) => integer(name, { mode: "timestamp_ms" });

/**
 * The one person the app belongs to. There is no sign-in, so the name and email are never used.
 * Do not change these columns: SQLite would rebuild the table, and every other table is deleted along with it.
 */
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: at("created_at").notNull(),
  updatedAt: at("updated_at").notNull(),
});

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
const createdAt = () =>
  at("created_at")
    .notNull()
    .$defaultFn(() => new Date());

export const settings = sqliteTable("settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull(),
  dayStartHour: integer("day_start_hour").notNull().default(4),
  weekStartsOn: integer("week_starts_on").notNull().default(1),
  focusTargetMin: integer("focus_target_min").notNull().default(120),
  taskLimit: integer("task_limit").notNull().default(6),
  restWeekdays: text("rest_weekdays", { mode: "json" }).$type<number[]>().notNull().default([]),
  weights: text("weights", { mode: "json" }).$type<ScoreWeights>(),
  focusMin: integer("focus_min").notNull().default(25),
  shortBreakMin: integer("short_break_min").notNull().default(5),
  longBreakMin: integer("long_break_min").notNull().default(15),
  /** Last day whose score has been stored. Everything up to here is settled. */
  settledThrough: text("settled_through").notNull(),
  createdAt: createdAt(),
});

export const categories = sqliteTable(
  "categories",
  {
    id: id(),
    userId: owner(),
    name: text("name").notNull(),
    color: integer("color").notNull().default(0),
    sort: integer("sort").notNull().default(0),
    archivedAt: at("archived_at"),
  },
  (t) => [uniqueIndex("categories_user_name").on(t.userId, t.name)],
);

export const tags = sqliteTable(
  "tags",
  { id: id(), userId: owner(), name: text("name").notNull() },
  (t) => [uniqueIndex("tags_user_name").on(t.userId, t.name)],
);

export const goals = sqliteTable(
  "goals",
  {
    id: id(),
    userId: owner(),
    parentId: text("parent_id").references((): AnySQLiteColumn => goals.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    why: text("why").notNull().default(""),
    horizon: text("horizon", { enum: ["long", "month", "week"] }).notNull().default("month"),
    /** `work`: progress comes from milestones and linked tasks. `number`: from logged amounts. */
    progressMode: text("progress_mode", { enum: ["work", "number"] }).notNull().default("work"),
    unit: text("unit").notNull().default(""),
    targetValue: real("target_value"),
    status: text("status", { enum: ["active", "done", "archived"] }).notNull().default("active"),
    dueDate: text("due_date"),
    completedAt: at("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [index("goals_user_status").on(t.userId, t.status)],
);

export const milestones = sqliteTable(
  "milestones",
  {
    id: id(),
    userId: owner(),
    goalId: text("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    dueDate: text("due_date"),
    completedAt: at("completed_at"),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("milestones_goal").on(t.goalId)],
);

export const goalLogs = sqliteTable(
  "goal_logs",
  {
    id: id(),
    userId: owner(),
    goalId: text("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    amount: real("amount").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("goal_logs_goal_day").on(t.goalId, t.day)],
);

/** Template for a repeating task. Each occurrence is its own row in `tasks`. */
export const series = sqliteTable(
  "series",
  {
    id: id(),
    userId: owner(),
    rule: text("rule", { mode: "json" }).$type<RecurrenceRule>().notNull(),
    startDate: text("start_date").notNull(),
    endedAt: at("ended_at"),
  },
  (t) => [index("series_user").on(t.userId)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    userId: owner(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    notes: text("notes").notNull().default(""),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    milestoneId: text("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    seriesId: text("series_id").references(() => series.id, { onDelete: "set null" }),
    occurrenceDate: text("occurrence_date"),
    importance: integer("importance").notNull().default(2),
    difficulty: integer("difficulty").notNull().default(2),
    energy: integer("energy").notNull().default(2),
    estimateMin: integer("estimate_min"),
    actualMin: integer("actual_min"),
    startDate: text("start_date"),
    dueDate: text("due_date"),
    /** Minutes after midnight, when the task has a time. */
    startMin: integer("start_min"),
    /** `missed` is used only for a repeat whose next occurrence arrived first. */
    status: text("status", { enum: ["open", "done", "missed", "archived"] }).notNull().default("open"),
    postponeCount: integer("postpone_count").notNull().default(0),
    completedAt: at("completed_at"),
    completedDay: text("completed_day"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("tasks_series_occurrence").on(t.seriesId, t.occurrenceDate),
    index("tasks_user_status_due").on(t.userId, t.status, t.dueDate),
    index("tasks_user_completed_day").on(t.userId, t.completedDay),
    index("tasks_goal").on(t.goalId),
    index("tasks_milestone").on(t.milestoneId),
    check("tasks_importance", sql`${t.importance} between 1 and 4`),
    check("tasks_difficulty", sql`${t.difficulty} between 1 and 3`),
    check("tasks_energy", sql`${t.energy} between 1 and 3`),
  ],
);

export const taskTags = sqliteTable(
  "task_tags",
  {
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.tagId] }), index("task_tags_tag").on(t.tagId)],
);

export const subtasks = sqliteTable(
  "subtasks",
  {
    id: id(),
    userId: owner(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("subtasks_task").on(t.taskId)],
);

/** One row per day the user touched: plan state, rest, and the close-the-day review. */
export const days = sqliteTable(
  "days",
  {
    userId: owner(),
    day: text("day").notNull(),
    /** Null means "follow the weekly rest days in settings". Fixed when the day is settled. */
    rest: integer("rest", { mode: "boolean" }),
    committedAt: at("committed_at"),
    closedAt: at("closed_at"),
    mood: integer("mood"),
    energy: integer("energy"),
    moment: text("moment").notNull().default(""),
    wentWell: text("went_well").notNull().default(""),
    gotInWay: text("got_in_way").notNull().default(""),
    lesson: text("lesson").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("days_mood", sql`${t.mood} is null or ${t.mood} between 1 and 5`),
    check("days_energy", sql`${t.energy} is null or ${t.energy} between 1 and 5`),
  ],
);

/**
 * A task on a day's plan. The snapshot columns are what scoring reads, so later
 * edits, postponing or deleting the task cannot change a day already committed.
 */
export const planItems = sqliteTable(
  "plan_items",
  {
    id: id(),
    userId: owner(),
    day: text("day").notNull(),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    importance: integer("importance").notNull(),
    estimateMin: integer("estimate_min"),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    /** 1, 2 or 3 for a most important task. */
    topRank: integer("top_rank"),
    /** Minutes after midnight, when time-blocked. */
    startMin: integer("start_min"),
    sort: real("sort").notNull().default(0),
    late: integer("late", { mode: "boolean" }).notNull().default(false),
    outcome: text("outcome", { enum: ["open", "done", "moved", "dropped"] }).notNull().default("open"),
    actualMin: integer("actual_min"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("plan_items_day_task").on(t.userId, t.day, t.taskId),
    uniqueIndex("plan_items_day_rank").on(t.userId, t.day, t.topRank),
    index("plan_items_task").on(t.taskId),
    check("plan_items_rank", sql`${t.topRank} is null or ${t.topRank} between 1 and 3`),
  ],
);

export const habits = sqliteTable(
  "habits",
  {
    id: id(),
    userId: owner(),
    title: text("title").notNull(),
    cue: text("cue").notNull().default(""),
    kind: text("kind", { enum: ["build", "avoid"] }).notNull().default("build"),
    /** `days`: due on `weekdays`. `weekly`: due `timesPerWeek` times, any day. */
    schedule: text("schedule", { enum: ["days", "weekly"] }).notNull().default("days"),
    weekdays: text("weekdays", { mode: "json" }).$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    timesPerWeek: integer("times_per_week").notNull().default(3),
    /** Null for a yes/no habit. For `avoid`, the most that still counts as kept. */
    target: real("target"),
    unit: text("unit").notNull().default(""),
    difficulty: integer("difficulty").notNull().default(2),
    /** Heading on the habits page, such as "Morning". */
    grouping: text("grouping").notNull().default(""),
    reminder: text("reminder"),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    goalId: text("goal_id").references(() => goals.id, { onDelete: "set null" }),
    startDate: text("start_date").notNull(),
    /** Set for a fixed-length challenge. */
    endDate: text("end_date"),
    sort: integer("sort").notNull().default(0),
    archivedAt: at("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("habits_user").on(t.userId, t.archivedAt),
    check("habits_difficulty", sql`${t.difficulty} between 1 and 3`),
    check("habits_times", sql`${t.timesPerWeek} between 1 and 7`),
  ],
);

export const habitLogs = sqliteTable(
  "habit_logs",
  {
    id: id(),
    userId: owner(),
    habitId: text("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    /** `reserve` spends one of the month's reserve days. */
    state: text("state", { enum: ["done", "missed", "reserve"] }).notNull(),
    value: real("value"),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("habit_logs_habit_day").on(t.habitId, t.day),
    index("habit_logs_user_day").on(t.userId, t.day),
  ],
);

export const focusSessions = sqliteTable(
  "focus_sessions",
  {
    id: id(),
    userId: owner(),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    day: text("day").notNull(),
    startedAt: at("started_at").notNull(),
    plannedMin: integer("planned_min").notNull(),
    /** Paused time is accumulated here; a running pause started at `pausedAt`. */
    pausedMs: integer("paused_ms").notNull().default(0),
    pausedAt: at("paused_at"),
    endedAt: at("ended_at"),
    minutes: integer("minutes").notNull().default(0),
    accomplished: text("accomplished").notNull().default(""),
    manual: integer("manual", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [
    index("focus_user_day").on(t.userId, t.day),
    index("focus_task").on(t.taskId),
    // At most one session can be running, whatever the client sends.
    uniqueIndex("focus_one_running").on(t.userId).where(sql`${t.endedAt} is null`),
  ],
);

export const distractions = sqliteTable(
  "distractions",
  {
    id: id(),
    userId: owner(),
    sessionId: text("session_id").references(() => focusSessions.id, { onDelete: "set null" }),
    day: text("day").notNull(),
    label: text("label").notNull(),
    minutes: integer("minutes").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("distractions_user_day").on(t.userId, t.day)],
);

/** Daily numbers such as weight or hours of sleep. Never scored. */
export const metrics = sqliteTable(
  "metrics",
  {
    id: id(),
    userId: owner(),
    name: text("name").notNull(),
    unit: text("unit").notNull().default(""),
    sort: integer("sort").notNull().default(0),
    archivedAt: at("archived_at"),
  },
  (t) => [uniqueIndex("metrics_user_name").on(t.userId, t.name)],
);

export const metricLogs = sqliteTable(
  "metric_logs",
  {
    userId: owner(),
    metricId: text("metric_id")
      .notNull()
      .references(() => metrics.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    value: real("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.metricId, t.day] }), index("metric_logs_user_day").on(t.userId, t.day)],
);

/** Append-only. A correction is a new revision; a trigger refuses updates. */
export const dailyScores = sqliteTable(
  "daily_scores",
  {
    id: id(),
    userId: owner(),
    day: text("day").notNull(),
    revision: integer("revision").notNull(),
    kind: text("kind", { enum: ["scored", "partial", "rest"] }).notNull(),
    score: integer("score"),
    algorithm: integer("algorithm").notNull(),
    inputs: text("inputs", { mode: "json" }).$type<ScoreInputs>().notNull(),
    result: text("result", { mode: "json" }).$type<ScoreResult>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("daily_scores_revision").on(t.userId, t.day, t.revision)],
);

/** Ledger. `key` identifies the deed, so repeating a request cannot pay twice. */
export const xpEvents = sqliteTable(
  "xp_events",
  {
    id: id(),
    userId: owner(),
    key: text("key").notNull(),
    kind: text("kind", { enum: ["task", "habit", "focus", "close", "milestone", "goal", "week"] }).notNull(),
    day: text("day").notNull(),
    amount: integer("amount").notNull(),
    label: text("label").notNull(),
    revokedAt: at("revoked_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("xp_user_key").on(t.userId, t.key), index("xp_user_day").on(t.userId, t.day)],
);

export const achievements = sqliteTable(
  "achievements",
  { userId: owner(), key: text("key").notNull(), day: text("day").notNull(), createdAt: createdAt() },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

export const weeklyReviews = sqliteTable(
  "weekly_reviews",
  {
    userId: owner(),
    weekStart: text("week_start").notNull(),
    reflection: text("reflection").notNull().default(""),
    nextFocus: text("next_focus").notNull().default(""),
    updatedAt: at("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })],
);

/** One row about this copy of the database. See src/server/sync.ts. */
export const syncState = sqliteTable("sync_state", {
  id: integer("id").primaryKey(),
  /** Names this copy. Decides who wins when two edits carry the same time. */
  device: text("device").notNull(),
  /** 0: a person's edit. 1: the app's own work at the start of a day. 2: taking in changes from another device. */
  mode: integer("mode").notNull().default(0),
  /** The latest time given to an edit, in ms. Never goes back, even if the clock does. */
  clock: integer("clock").notNull().default(0),
  /** How to reach the other device, and how far the two have got. */
  peer: text("peer", { mode: "json" }).$type<Peer>(),
});
export interface Peer {
  key: string;
  /** Where the other device was last found. */
  urls?: string[];
  /** Up to where the other device's changes have been taken in, and its scores. */
  since?: number;
  scoresSince?: number;
  /** Up to where this device's own changes have been handed over. */
  sent?: number;
  /** When the two last spoke, in ms. */
  last?: number;
}

/** When each field was last changed, and where. Written by triggers. */
export const syncCells = sqliteTable(
  "sync_cells",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    tbl: text("tbl").notNull(),
    pk: text("pk").notNull(),
    /** A column, `*` for the whole row when it was added, or `-` when it was deleted. */
    col: text("col").notNull(),
    at: integer("at").notNull(),
    by: text("by").notNull(),
  },
  (t) => [uniqueIndex("sync_cells_cell").on(t.tbl, t.pk, t.col)],
);

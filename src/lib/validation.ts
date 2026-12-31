import { z } from "zod";
import { isDay, isTimezone } from "@/domain/dates";

export const zId = z.string().min(1).max(64);
export const zDay = z.string().refine(isDay, "Pick a real date.");
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
const title = text(200).min(1, "Give it a title.");
const optional = <T extends z.ZodType>(schema: T) => schema.nullable().optional();
const zMinutes = z.number().int().min(1, "Use at least 1 minute.").max(1440, "A day only has 1440 minutes.");
const weekdays = z.array(z.number().int().min(0).max(6)).max(7).transform((d) => [...new Set(d)].sort());

export const zRule = z.discriminatedUnion("type", [
  z.object({ type: z.literal("daily"), every: z.number().int().min(1).max(365) }),
  z.object({ type: z.literal("weekly"), weekdays: weekdays.refine((d) => d.length > 0, "Pick at least one day.") }),
  z.object({ type: z.literal("monthly"), day: z.number().int().min(1).max(31) }),
]);

export const zTask = z
  .object({
    title,
    description: text(5000).optional(),
    notes: text(5000).optional(),
    categoryId: optional(zId),
    goalId: optional(zId),
    milestoneId: optional(zId),
    importance: z.number().int().min(1).max(4).optional(),
    difficulty: z.number().int().min(1).max(3).optional(),
    energy: z.number().int().min(1).max(3).optional(),
    estimateMin: optional(zMinutes),
    startDate: optional(zDay),
    dueDate: optional(zDay),
    tags: z.array(text(30).min(1)).max(10).optional(),
    rule: optional(zRule),
  })
  .refine((t) => !t.startDate || !t.dueDate || t.startDate <= t.dueDate, {
    message: "The start date is after the deadline.",
    path: ["startDate"],
  });
export type TaskInput = z.infer<typeof zTask>;

export const zHabit = z
  .object({
    title,
    cue: text(200).optional(),
    kind: z.enum(["build", "avoid"]),
    schedule: z.enum(["days", "weekly"]),
    weekdays: weekdays.optional(),
    timesPerWeek: z.number().int().min(1).max(7).optional(),
    target: optional(z.number().positive("Use a number above zero.").max(100_000)),
    unit: text(20).optional(),
    difficulty: z.number().int().min(1).max(3).optional(),
    grouping: text(40).optional(),
    reminder: optional(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 07:30.")),
    categoryId: optional(zId),
    goalId: optional(zId),
    endDate: optional(zDay),
  })
  .refine((h) => h.schedule !== "days" || (h.weekdays?.length ?? 7) > 0, {
    message: "Pick at least one day.",
    path: ["weekdays"],
  });
export type HabitInput = z.infer<typeof zHabit>;

export const zGoal = z
  .object({
    title,
    why: text(1000).optional(),
    horizon: z.enum(["long", "month", "week"]),
    parentId: optional(zId),
    progressMode: z.enum(["work", "number"]),
    unit: text(30).optional(),
    targetValue: optional(z.number().positive("Use a number above zero.").max(1_000_000_000)),
    dueDate: optional(zDay),
  })
  .refine((g) => g.progressMode !== "number" || !!g.targetValue, {
    message: "Set the number you are aiming for.",
    path: ["targetValue"],
  });
export type GoalInput = z.infer<typeof zGoal>;

export const zReview = z.object({
  day: zDay,
  mood: optional(z.number().int().min(1).max(5)),
  energy: optional(z.number().int().min(1).max(5)),
  moment: text(500).optional(),
  wentWell: text(2000).optional(),
  gotInWay: text(2000).optional(),
  lesson: text(2000).optional(),
});

export const zSettings = z.object({
  timezone: z.string().refine(isTimezone, "Pick a time zone from the list."),
  dayStartHour: z.number().int().min(0).max(8),
  weekStartsOn: z.union([z.literal(0), z.literal(1), z.literal(6)]),
  focusTargetMin: z.number().int().min(0).max(360, "Six hours of focus a day is the most the app will aim for."),
  taskLimit: z.number().int().min(3).max(12),
  restWeekdays: weekdays,
  focusMin: z.number().int().min(5).max(180),
  shortBreakMin: z.number().int().min(1).max(60),
  longBreakMin: z.number().int().min(1).max(120),
});
const weight = z.number().int().min(0).max(100);
export const zWeights = z
  .object({ priorities: weight, plan: weight, habits: weight, focus: weight, goals: weight, estimates: weight })
  .refine((w) => w.priorities >= w.plan, {
    message: "Top three must weigh at least as much as the plan. Otherwise small tasks could outweigh important ones.",
    path: ["priorities"],
  })
  .refine((w) => Object.values(w).some((v) => v > 0), { message: "At least one part needs a weight." });

CREATE TABLE `achievements` (
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `key`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`color` integer DEFAULT 0 NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_user_name` ON `categories` (`user_id`,`name`);--> statement-breakpoint
CREATE TABLE `daily_scores` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`revision` integer NOT NULL,
	`kind` text NOT NULL,
	`score` integer,
	`algorithm` integer NOT NULL,
	`inputs` text NOT NULL,
	`result` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_scores_revision` ON `daily_scores` (`user_id`,`day`,`revision`);--> statement-breakpoint
CREATE TABLE `days` (
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`rest` integer,
	`committed_at` integer,
	`closed_at` integer,
	`mood` integer,
	`energy` integer,
	`moment` text DEFAULT '' NOT NULL,
	`went_well` text DEFAULT '' NOT NULL,
	`got_in_way` text DEFAULT '' NOT NULL,
	`lesson` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`user_id`, `day`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "days_mood" CHECK("days"."mood" is null or "days"."mood" between 1 and 5),
	CONSTRAINT "days_energy" CHECK("days"."energy" is null or "days"."energy" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE `distractions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`session_id` text,
	`day` text NOT NULL,
	`label` text NOT NULL,
	`minutes` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `focus_sessions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `distractions_user_day` ON `distractions` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `focus_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`task_id` text,
	`day` text NOT NULL,
	`started_at` integer NOT NULL,
	`planned_min` integer NOT NULL,
	`paused_ms` integer DEFAULT 0 NOT NULL,
	`paused_at` integer,
	`ended_at` integer,
	`minutes` integer DEFAULT 0 NOT NULL,
	`accomplished` text DEFAULT '' NOT NULL,
	`manual` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `focus_user_day` ON `focus_sessions` (`user_id`,`day`);--> statement-breakpoint
CREATE INDEX `focus_task` ON `focus_sessions` (`task_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `focus_one_running` ON `focus_sessions` (`user_id`) WHERE "focus_sessions"."ended_at" is null;--> statement-breakpoint
CREATE TABLE `goal_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`day` text NOT NULL,
	`amount` real NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `goal_logs_goal_day` ON `goal_logs` (`goal_id`,`day`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`parent_id` text,
	`title` text NOT NULL,
	`why` text DEFAULT '' NOT NULL,
	`horizon` text DEFAULT 'month' NOT NULL,
	`progress_mode` text DEFAULT 'work' NOT NULL,
	`unit` text DEFAULT '' NOT NULL,
	`target_value` real,
	`status` text DEFAULT 'active' NOT NULL,
	`due_date` text,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`parent_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `goals_user_status` ON `goals` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `habit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`habit_id` text NOT NULL,
	`day` text NOT NULL,
	`state` text NOT NULL,
	`value` real,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habit_logs_habit_day` ON `habit_logs` (`habit_id`,`day`);--> statement-breakpoint
CREATE INDEX `habit_logs_user_day` ON `habit_logs` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `habits` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`cue` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'build' NOT NULL,
	`schedule` text DEFAULT 'days' NOT NULL,
	`weekdays` text DEFAULT '[0,1,2,3,4,5,6]' NOT NULL,
	`times_per_week` integer DEFAULT 3 NOT NULL,
	`target` real,
	`unit` text DEFAULT '' NOT NULL,
	`difficulty` integer DEFAULT 2 NOT NULL,
	`grouping` text DEFAULT '' NOT NULL,
	`reminder` text,
	`category_id` text,
	`goal_id` text,
	`start_date` text NOT NULL,
	`end_date` text,
	`sort` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "habits_difficulty" CHECK("habits"."difficulty" between 1 and 3),
	CONSTRAINT "habits_times" CHECK("habits"."times_per_week" between 1 and 7)
);
--> statement-breakpoint
CREATE INDEX `habits_user` ON `habits` (`user_id`,`archived_at`);--> statement-breakpoint
CREATE TABLE `metric_logs` (
	`user_id` text NOT NULL,
	`metric_id` text NOT NULL,
	`day` text NOT NULL,
	`value` real NOT NULL,
	PRIMARY KEY(`metric_id`, `day`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`metric_id`) REFERENCES `metrics`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `metric_logs_user_day` ON `metric_logs` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`unit` text DEFAULT '' NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`archived_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `metrics_user_name` ON `metrics` (`user_id`,`name`);--> statement-breakpoint
CREATE TABLE `milestones` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`goal_id` text NOT NULL,
	`title` text NOT NULL,
	`due_date` text,
	`completed_at` integer,
	`sort` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `milestones_goal` ON `milestones` (`goal_id`);--> statement-breakpoint
CREATE TABLE `plan_items` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`day` text NOT NULL,
	`task_id` text,
	`title` text NOT NULL,
	`importance` integer NOT NULL,
	`estimate_min` integer,
	`category_id` text,
	`goal_id` text,
	`top_rank` integer,
	`start_min` integer,
	`sort` real DEFAULT 0 NOT NULL,
	`late` integer DEFAULT false NOT NULL,
	`outcome` text DEFAULT 'open' NOT NULL,
	`actual_min` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "plan_items_rank" CHECK("plan_items"."top_rank" is null or "plan_items"."top_rank" between 1 and 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_items_day_task` ON `plan_items` (`user_id`,`day`,`task_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `plan_items_day_rank` ON `plan_items` (`user_id`,`day`,`top_rank`);--> statement-breakpoint
CREATE INDEX `plan_items_task` ON `plan_items` (`task_id`);--> statement-breakpoint
CREATE TABLE `series` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rule` text NOT NULL,
	`start_date` text NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `series_user` ON `series` (`user_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`timezone` text NOT NULL,
	`day_start_hour` integer DEFAULT 4 NOT NULL,
	`week_starts_on` integer DEFAULT 1 NOT NULL,
	`focus_target_min` integer DEFAULT 120 NOT NULL,
	`task_limit` integer DEFAULT 6 NOT NULL,
	`rest_weekdays` text DEFAULT '[]' NOT NULL,
	`weights` text,
	`focus_min` integer DEFAULT 25 NOT NULL,
	`short_break_min` integer DEFAULT 5 NOT NULL,
	`long_break_min` integer DEFAULT 15 NOT NULL,
	`settled_through` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `subtasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`task_id` text NOT NULL,
	`title` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `subtasks_task` ON `subtasks` (`task_id`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_user_name` ON `tags` (`user_id`,`name`);--> statement-breakpoint
CREATE TABLE `task_tags` (
	`task_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`task_id`, `tag_id`),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `task_tags_tag` ON `task_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`category_id` text,
	`goal_id` text,
	`milestone_id` text,
	`series_id` text,
	`occurrence_date` text,
	`importance` integer DEFAULT 2 NOT NULL,
	`difficulty` integer DEFAULT 2 NOT NULL,
	`energy` integer DEFAULT 2 NOT NULL,
	`estimate_min` integer,
	`actual_min` integer,
	`start_date` text,
	`due_date` text,
	`status` text DEFAULT 'open' NOT NULL,
	`postpone_count` integer DEFAULT 0 NOT NULL,
	`completed_at` integer,
	`completed_day` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`goal_id`) REFERENCES `goals`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`milestone_id`) REFERENCES `milestones`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`series_id`) REFERENCES `series`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "tasks_importance" CHECK("tasks"."importance" between 1 and 4),
	CONSTRAINT "tasks_difficulty" CHECK("tasks"."difficulty" between 1 and 3),
	CONSTRAINT "tasks_energy" CHECK("tasks"."energy" between 1 and 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_series_occurrence` ON `tasks` (`series_id`,`occurrence_date`);--> statement-breakpoint
CREATE INDEX `tasks_user_status_due` ON `tasks` (`user_id`,`status`,`due_date`);--> statement-breakpoint
CREATE INDEX `tasks_user_completed_day` ON `tasks` (`user_id`,`completed_day`);--> statement-breakpoint
CREATE INDEX `tasks_goal` ON `tasks` (`goal_id`);--> statement-breakpoint
CREATE INDEX `tasks_milestone` ON `tasks` (`milestone_id`);--> statement-breakpoint
CREATE TABLE `weekly_reviews` (
	`user_id` text NOT NULL,
	`week_start` text NOT NULL,
	`reflection` text DEFAULT '' NOT NULL,
	`next_focus` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `week_start`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `xp_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`day` text NOT NULL,
	`amount` integer NOT NULL,
	`label` text NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `xp_user_key` ON `xp_events` (`user_id`,`key`);--> statement-breakpoint
CREATE INDEX `xp_user_day` ON `xp_events` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_user_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rate_limit_key_unique` ON `rate_limit` (`key`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expires_at` integer NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_user_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);
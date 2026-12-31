CREATE TABLE `sync_cells` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tbl` text NOT NULL,
	`pk` text NOT NULL,
	`col` text NOT NULL,
	`at` integer NOT NULL,
	`by` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sync_cells_cell` ON `sync_cells` (`tbl`,`pk`,`col`);--> statement-breakpoint
CREATE TABLE `sync_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`device` text NOT NULL,
	`mode` integer DEFAULT 0 NOT NULL,
	`clock` integer DEFAULT 0 NOT NULL,
	`peer` text
);

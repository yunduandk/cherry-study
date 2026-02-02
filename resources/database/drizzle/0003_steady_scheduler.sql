--> statement-breakpoint
CREATE TABLE `schedules` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`interval_seconds` integer NOT NULL,
	`status` text NOT NULL,
	`next_fire_at` integer NOT NULL,
	`last_fire_at` integer,
	`config` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE TABLE `runs` (
	`id` text PRIMARY KEY NOT NULL,
	`schedule_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`error` text,
	`session_id` text,
	`metadata` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);

CREATE INDEX `idx_schedules_agent_id` ON `schedules` (`agent_id`);
CREATE INDEX `idx_schedules_status` ON `schedules` (`status`);
CREATE INDEX `idx_schedules_next_fire_at` ON `schedules` (`next_fire_at`);

CREATE INDEX `idx_runs_schedule_id` ON `runs` (`schedule_id`);
CREATE INDEX `idx_runs_agent_id` ON `runs` (`agent_id`);
CREATE INDEX `idx_runs_status` ON `runs` (`status`);
CREATE INDEX `idx_runs_started_at` ON `runs` (`started_at`);

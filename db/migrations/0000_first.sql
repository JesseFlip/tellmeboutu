CREATE TABLE `answers` (
	`player_id` text NOT NULL,
	`date` text NOT NULL,
	`value` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`player_id`, `date`),
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "answers_value" CHECK("answers"."value" between 0 and 100 and typeof("answers"."value") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `crews` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`creator_id` text NOT NULL,
	`timezone` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`creator_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `crews_code_unique` ON `crews` (`code`);--> statement-breakpoint
CREATE TABLE `placements` (
	`crew_id` text NOT NULL,
	`date` text NOT NULL,
	`from_player_id` text NOT NULL,
	`to_seat_id` text NOT NULL,
	`value` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`crew_id`, `date`, `from_player_id`, `to_seat_id`),
	FOREIGN KEY (`crew_id`) REFERENCES `crews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_seat_id`) REFERENCES `seats`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "placements_value" CHECK("placements"."value" between 0 and 100 and typeof("placements"."value") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`token_hash` text NOT NULL,
	`email_hash` text,
	`age_passed` integer NOT NULL,
	`origin_crew_id` text,
	`created_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	FOREIGN KEY (`origin_crew_id`) REFERENCES `crews`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "players_age_passed" CHECK("players"."age_passed" = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_token_hash_unique` ON `players` (`token_hash`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`text` text NOT NULL,
	`short_label` text NOT NULL,
	`low_label` text NOT NULL,
	`high_label` text NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`crew_id` text NOT NULL,
	`seat_id` text,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`crew_id`) REFERENCES `crews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`seat_id`) REFERENCES `seats`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `retry_keys` (
	`key_hash` text PRIMARY KEY NOT NULL,
	`request_hash` text NOT NULL,
	`player_id` text NOT NULL,
	`created_player` integer NOT NULL,
	`created_at` integer NOT NULL,
	`crew_code` text,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `retry_keys_by_age` ON `retry_keys` (`created_at`);--> statement-breakpoint
CREATE TABLE `schedule` (
	`day_number` integer PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`question_id` text NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `schedule_date_unique` ON `schedule` (`date`);--> statement-breakpoint
CREATE TABLE `seats` (
	`id` text PRIMARY KEY NOT NULL,
	`crew_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`player_id` text,
	`created_by` text NOT NULL,
	`claimed_at` integer,
	`removed_at` integer,
	FOREIGN KEY (`crew_id`) REFERENCES `crews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `seats_active_name` ON `seats` (`crew_id`,`name_key`) WHERE "seats"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `seats_active_player` ON `seats` (`crew_id`,`player_id`) WHERE "seats"."removed_at" is null and "seats"."player_id" is not null;--> statement-breakpoint
CREATE INDEX `seats_by_player` ON `seats` (`player_id`);--> statement-breakpoint
CREATE TABLE `world_guesses` (
	`player_id` text NOT NULL,
	`date` text NOT NULL,
	`value` integer NOT NULL,
	PRIMARY KEY(`player_id`, `date`),
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "world_guesses_value" CHECK("world_guesses"."value" between 0 and 100 and typeof("world_guesses"."value") = 'integer')
);

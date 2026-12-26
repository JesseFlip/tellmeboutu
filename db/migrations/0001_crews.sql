CREATE TABLE `limits` (
	`key_hash` text PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `seats` ADD `created_at` integer DEFAULT 0 NOT NULL;
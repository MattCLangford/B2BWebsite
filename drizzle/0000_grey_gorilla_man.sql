CREATE TABLE `enquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`business` text NOT NULL,
	`tools` text NOT NULL,
	`workflow` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `enquiries_time` ON `enquiries` (`created_at`);
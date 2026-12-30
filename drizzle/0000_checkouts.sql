CREATE TABLE `checkouts` (
	`fingerprint` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`owner` text NOT NULL,
	`channel` text NOT NULL,
	`mode` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`expires` integer NOT NULL,
	`binding` text NOT NULL,
	`summary` text NOT NULL,
	`remote` text,
	`receipt` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checkouts_id_unique` ON `checkouts` (`id`);
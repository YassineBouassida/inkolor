-- Explicit InnoDB: transactions and foreign keys, whatever the server's default engine.
CREATE TABLE `order_proofs` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`order_id` int unsigned NOT NULL,
	`upload_id` varchar(36) NOT NULL,
	`version` smallint unsigned NOT NULL,
	`note` text,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`comment` text,
	`decided_at` datetime(3),
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `order_proofs_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB;
--> statement-breakpoint
ALTER TABLE `cart_items` ADD `reorder_of` varchar(20);--> statement-breakpoint
ALTER TABLE `uploads` ADD `replaced_at` datetime(3);--> statement-breakpoint
ALTER TABLE `order_proofs` ADD CONSTRAINT `order_proofs_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_proofs` ADD CONSTRAINT `order_proofs_upload_id_uploads_id_fk` FOREIGN KEY (`upload_id`) REFERENCES `uploads`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_proofs` ADD CONSTRAINT `order_proofs_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `order_proofs_order_idx` ON `order_proofs` (`order_id`);
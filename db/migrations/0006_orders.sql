-- Explicit InnoDB: transactions and foreign keys, whatever the server's default engine.
CREATE TABLE `cart_items` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`cart_id` varchar(36) NOT NULL,
	`product_id` int unsigned NOT NULL,
	`product_version` int unsigned NOT NULL,
	`values` json NOT NULL,
	`artwork` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `cart_items_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB;
--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`order_id` int unsigned NOT NULL,
	`position` smallint unsigned NOT NULL DEFAULT 0,
	`product_id` int unsigned,
	`product_version` int unsigned,
	`config` json,
	`designation` varchar(500) NOT NULL,
	`summary` json NOT NULL,
	`quantity` int unsigned NOT NULL,
	`total_ht_millimes` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB;
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`reference` varchar(20) NOT NULL,
	`status` enum('new','file_check','proof_sent','proof_approved','production','ready','shipped','delivered','cancelled') NOT NULL DEFAULT 'new',
	`quote_request_id` int unsigned,
	`name` varchar(150) NOT NULL,
	`company` varchar(150),
	`tax_id` varchar(30),
	`phone` varchar(16) NOT NULL,
	`email` varchar(255) NOT NULL,
	`fulfilment` enum('pickup','delivery') NOT NULL,
	`city` varchar(100),
	`address` text,
	`payment_method` enum('cash','transfer','d17') NOT NULL,
	`payment_status` enum('pending','proof_received','deposit_paid','paid') NOT NULL DEFAULT 'pending',
	`total_ht_millimes` int unsigned NOT NULL,
	`vat_millimes` int unsigned NOT NULL,
	`total_ttc_millimes` int unsigned NOT NULL,
	`vat_basis_points` smallint unsigned NOT NULL,
	`deposit_basis_points` smallint unsigned,
	`deposit_millimes` int unsigned,
	`message` text,
	`locale` enum('fr','ar') NOT NULL DEFAULT 'fr',
	`customer_id` varchar(36),
	`internal_notes` text,
	`archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_reference_unique` UNIQUE(`reference`),
	CONSTRAINT `orders_quote_request_id_unique` UNIQUE(`quote_request_id`)
) ENGINE=InnoDB;
--> statement-breakpoint
ALTER TABLE `uploads` MODIFY COLUMN `purpose` enum('artwork','photo','snapshot','dieline','quote_pdf','bat','payment_proof') NOT NULL;--> statement-breakpoint
ALTER TABLE `uploads` ADD `order_id` int unsigned;--> statement-breakpoint
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_quote_request_id_quote_requests_id_fk` FOREIGN KEY (`quote_request_id`) REFERENCES `quote_requests`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_customer_id_users_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `cart_items_cart_idx` ON `cart_items` (`cart_id`);--> statement-breakpoint
CREATE INDEX `order_items_order_idx` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`);--> statement-breakpoint
CREATE INDEX `orders_created_at_idx` ON `orders` (`created_at`);--> statement-breakpoint
CREATE INDEX `orders_email_idx` ON `orders` (`email`);--> statement-breakpoint
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `uploads_order_idx` ON `uploads` (`order_id`);
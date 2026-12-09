CREATE TABLE `audit_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`user_id` varchar(36),
	`action` varchar(50) NOT NULL,
	`entity_type` varchar(50) NOT NULL,
	`entity_id` varchar(50) NOT NULL,
	`data` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `config_models` (
	`id` varchar(50) NOT NULL,
	`type` enum('box','display') NOT NULL,
	`name` json NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	`version` int unsigned NOT NULL DEFAULT 1,
	`options` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `config_models_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `config_settings` (
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	`updated_by` varchar(36),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `config_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `config_sizes` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`model_id` varchar(50) NOT NULL,
	`length_mm` int unsigned NOT NULL,
	`width_mm` int unsigned NOT NULL,
	`height_mm` int unsigned NOT NULL,
	`activities` json NOT NULL,
	`hint` json,
	`white_available` boolean NOT NULL DEFAULT false,
	`price_brown_millimes` int unsigned,
	`price_white_millimes` int unsigned,
	`archived` boolean NOT NULL DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `config_sizes_id` PRIMARY KEY(`id`),
	CONSTRAINT `config_sizes_model_dims_idx` UNIQUE(`model_id`,`length_mm`,`width_mm`,`height_mm`)
);
--> statement-breakpoint
CREATE TABLE `portfolio_items` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`file` varchar(255) NOT NULL,
	`category` varchar(50) NOT NULL,
	`title` json NOT NULL,
	`caption` json,
	`alt` json NOT NULL,
	`client` varchar(150),
	`client_approved` boolean NOT NULL DEFAULT false,
	`featured` boolean NOT NULL DEFAULT false,
	`width` int unsigned NOT NULL,
	`height` int unsigned NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `portfolio_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `portfolio_items_file_unique` UNIQUE(`file`)
);
--> statement-breakpoint
CREATE TABLE `product_prices` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`product_id` int unsigned NOT NULL,
	`kind` enum('grid','area','addon') NOT NULL,
	`combo` varchar(255) NOT NULL,
	`quantity` int unsigned NOT NULL DEFAULT 0,
	`unit` enum('tier','piece','order','m2','linear_m','percent') NOT NULL,
	`amount` int NOT NULL,
	`updated_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `product_prices_id` PRIMARY KEY(`id`),
	CONSTRAINT `product_prices_cell_idx` UNIQUE(`product_id`,`kind`,`combo`,`quantity`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(100) NOT NULL,
	`category` varchar(50) NOT NULL,
	`kind` enum('2d','quote') NOT NULL,
	`enabled` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	`version` int unsigned NOT NULL DEFAULT 1,
	`schema` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `products_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `quote_lines` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`quote_request_id` int unsigned NOT NULL,
	`position` smallint unsigned NOT NULL DEFAULT 0,
	`designation` varchar(500) NOT NULL,
	`quantity` int unsigned NOT NULL DEFAULT 1,
	`unit_price_millimes` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `quote_lines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `quote_requests` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`reference` varchar(20) NOT NULL,
	`source` enum('product','box','display','custom','contact') NOT NULL,
	`product_id` int unsigned,
	`model_id` varchar(50),
	`model_version` int unsigned,
	`config` json,
	`quantity` int unsigned,
	`indicative_total_millimes` int unsigned,
	`name` varchar(150) NOT NULL,
	`company` varchar(150),
	`phone` varchar(16) NOT NULL,
	`email` varchar(255),
	`city` varchar(100),
	`address` text,
	`message` text,
	`locale` enum('fr','ar') NOT NULL DEFAULT 'fr',
	`customer_id` varchar(36),
	`status` enum('new','studying','quote_sent','accepted','proof','production','delivered','refused','dropped') NOT NULL DEFAULT 'new',
	`assigned_to` varchar(36),
	`internal_notes` text,
	`archived` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `quote_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `quote_requests_reference_unique` UNIQUE(`reference`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	`updated_by` varchar(36),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `uploads` (
	`id` varchar(36) NOT NULL,
	`storage_key` varchar(512) NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`mime_type` varchar(100) NOT NULL,
	`size_bytes` int unsigned NOT NULL,
	`purpose` enum('artwork','photo','snapshot','dieline','quote_pdf','bat') NOT NULL,
	`status` enum('pending','uploaded') NOT NULL DEFAULT 'pending',
	`owner_id` varchar(36),
	`quote_request_id` int unsigned,
	`face` varchar(30),
	`checks` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `uploads_id` PRIMARY KEY(`id`),
	CONSTRAINT `uploads_storage_key_unique` UNIQUE(`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`name` varchar(150) NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`role` enum('admin','staff','customer') NOT NULL DEFAULT 'customer',
	`phone` varchar(16),
	`active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `config_settings` ADD CONSTRAINT `config_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `config_sizes` ADD CONSTRAINT `config_sizes_model_id_config_models_id_fk` FOREIGN KEY (`model_id`) REFERENCES `config_models`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_prices` ADD CONSTRAINT `product_prices_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `product_prices` ADD CONSTRAINT `product_prices_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_lines` ADD CONSTRAINT `quote_lines_quote_request_id_quote_requests_id_fk` FOREIGN KEY (`quote_request_id`) REFERENCES `quote_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_model_id_config_models_id_fk` FOREIGN KEY (`model_id`) REFERENCES `config_models`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_customer_id_users_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `quote_requests` ADD CONSTRAINT `quote_requests_assigned_to_users_id_fk` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `settings` ADD CONSTRAINT `settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_quote_request_id_quote_requests_id_fk` FOREIGN KEY (`quote_request_id`) REFERENCES `quote_requests`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_created_at_idx` ON `audit_log` (`created_at`);--> statement-breakpoint
CREATE INDEX `portfolio_items_category_idx` ON `portfolio_items` (`category`);--> statement-breakpoint
CREATE INDEX `products_category_idx` ON `products` (`category`);--> statement-breakpoint
CREATE INDEX `quote_lines_quote_request_idx` ON `quote_lines` (`quote_request_id`);--> statement-breakpoint
CREATE INDEX `quote_requests_status_idx` ON `quote_requests` (`status`);--> statement-breakpoint
CREATE INDEX `quote_requests_created_at_idx` ON `quote_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `quote_requests_phone_idx` ON `quote_requests` (`phone`);--> statement-breakpoint
CREATE INDEX `quote_requests_email_idx` ON `quote_requests` (`email`);--> statement-breakpoint
CREATE INDEX `uploads_quote_request_idx` ON `uploads` (`quote_request_id`);
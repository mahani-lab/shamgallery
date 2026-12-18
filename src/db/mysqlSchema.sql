-- SHAM GALLERY — Complete MySQL / MariaDB Schema for cPanel (phpMyAdmin / MySQL)
-- Charset: utf8mb4_unicode_ci (Full Persian & Emoji support)

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `sham_categories` (
  `id` VARCHAR(128) NOT NULL,
  `slug` VARCHAR(128) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT,
  `image` VARCHAR(512) DEFAULT '',
  `parent_id` VARCHAR(128) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `seo_title` VARCHAR(255) DEFAULT '',
  `seo_description` TEXT,
  `raw_json` LONGTEXT,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sham_cat_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_products` (
  `id` VARCHAR(128) NOT NULL,
  `sku` VARCHAR(128) NULL,
  `slug` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `subtitle` VARCHAR(512) DEFAULT '',
  `category` VARCHAR(128) NOT NULL,
  `category_label` VARCHAR(255) DEFAULT '',
  `price` BIGINT NOT NULL DEFAULT 0,
  `original_price` BIGINT NULL,
  `in_stock` TINYINT(1) NOT NULL DEFAULT 1,
  `publish_status` VARCHAR(32) NOT NULL DEFAULT 'published',
  `sales_count` INT NOT NULL DEFAULT 0,
  `view_count` INT NOT NULL DEFAULT 0,
  `buy_cost_price` BIGINT NULL,
  `image` VARCHAR(512) DEFAULT '',
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sham_prod_category` (`category`),
  KEY `idx_sham_prod_status` (`publish_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_product_reviews` (
  `id` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) NOT NULL,
  `product_name` VARCHAR(255) DEFAULT '',
  `author` VARCHAR(255) NOT NULL,
  `review_date` VARCHAR(128) DEFAULT '',
  `rating` TINYINT NOT NULL DEFAULT 5,
  `comment` TEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
  `is_read_by_admin` TINYINT(1) NOT NULL DEFAULT 0,
  `admin_reply` TEXT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sham_rev_product` (`product_id`),
  KEY `idx_sham_rev_read` (`is_read_by_admin`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_users` (
  `id` VARCHAR(128) NOT NULL,
  `username` VARCHAR(128) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) DEFAULT '',
  `phone` VARCHAR(32) NOT NULL,
  `role` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'active',
  `customer_segment` VARCHAR(32) NULL,
  `loyalty_points` INT NOT NULL DEFAULT 0,
  `internal_note` TEXT NULL,
  `created_at` VARCHAR(128) DEFAULT '',
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sham_user_phone` (`phone`),
  KEY `idx_sham_user_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_user_addresses` (
  `id` VARCHAR(128) NOT NULL,
  `user_id` VARCHAR(128) NULL,
  `title` VARCHAR(128) NOT NULL,
  `recipient` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `province` VARCHAR(128) NOT NULL,
  `city` VARCHAR(128) NOT NULL,
  `full_address` TEXT NOT NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_sham_addr_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_orders` (
  `id` VARCHAR(128) NOT NULL,
  `tracking_code` VARCHAR(128) NOT NULL,
  `postal_tracking_code` VARCHAR(128) NULL,
  `order_date` VARCHAR(128) NOT NULL,
  `created_at_iso` VARCHAR(64) NULL,
  `status` VARCHAR(32) NOT NULL,
  `status_label` VARCHAR(128) NOT NULL,
  `payment_status` VARCHAR(32) NULL,
  `payment_method` VARCHAR(128) NOT NULL,
  `card_review_status` VARCHAR(32) NULL,
  `card_receipt_image_url` VARCHAR(512) NULL,
  `card_receipt_text` TEXT NULL,
  `total` BIGINT NOT NULL DEFAULT 0,
  `buyer_user_id` VARCHAR(128) NULL,
  `buyer_name` VARCHAR(255) DEFAULT '',
  `buyer_phone` VARCHAR(32) DEFAULT '',
  `shipping_address` TEXT,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sham_ord_status` (`status`),
  KEY `idx_sham_ord_buyer` (`buyer_phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_order_items` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `order_id` VARCHAR(128) NOT NULL,
  `product_id` VARCHAR(128) NOT NULL,
  `product_name` VARCHAR(255) NOT NULL,
  `color_label` VARCHAR(128) DEFAULT '',
  `size` VARCHAR(64) DEFAULT '',
  `quantity` INT NOT NULL DEFAULT 1,
  `price` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_sham_oi_order` (`order_id`),
  KEY `idx_sham_oi_product` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_tickets` (
  `id` VARCHAR(128) NOT NULL,
  `user_id` VARCHAR(128) NULL,
  `subject` VARCHAR(255) NOT NULL,
  `order_tracking_code` VARCHAR(128) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `status_label` VARCHAR(128) NOT NULL,
  `user_name` VARCHAR(255) NOT NULL,
  `user_email` VARCHAR(255) DEFAULT '',
  `user_phone` VARCHAR(32) DEFAULT '',
  `created_at` VARCHAR(128) NOT NULL,
  `updated_at` VARCHAR(128) NOT NULL,
  `archived_at` VARCHAR(128) NULL,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sham_tkt_status` (`status`),
  KEY `idx_sham_tkt_phone` (`user_phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_payment_gateways` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `provider_code` VARCHAR(64) NOT NULL,
  `gateway_type` VARCHAR(32) NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `card_number` VARCHAR(64) NULL,
  `card_holder` VARCHAR(255) NULL,
  `bank_name` VARCHAR(128) NULL,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_shipping_methods` (
  `id` VARCHAR(128) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `carrier` VARCHAR(255) NOT NULL,
  `pricing_type` VARCHAR(64) NOT NULL,
  `base_cost` BIGINT NOT NULL DEFAULT 0,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_coupons` (
  `id` VARCHAR(128) NOT NULL,
  `code` VARCHAR(128) NOT NULL,
  `campaign_name` VARCHAR(255) NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `value` BIGINT NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sham_coupon_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_gift_cards` (
  `id` VARCHAR(128) NOT NULL,
  `code` VARCHAR(128) NOT NULL,
  `balance` BIGINT NOT NULL DEFAULT 0,
  `initial_balance` BIGINT NOT NULL DEFAULT 0,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sham_gc_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_expenses` (
  `id` VARCHAR(128) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(64) NOT NULL,
  `amount` BIGINT NOT NULL DEFAULT 0,
  `expense_date` VARCHAR(128) NOT NULL,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_cms_pages` (
  `id` VARCHAR(128) NOT NULL,
  `slug` VARCHAR(255) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `page_type` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'published',
  `updated_at` VARCHAR(128) NOT NULL,
  `raw_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_sham_cms_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sham_site_kv` (
  `kv_key` VARCHAR(128) NOT NULL,
  `kv_value` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`kv_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

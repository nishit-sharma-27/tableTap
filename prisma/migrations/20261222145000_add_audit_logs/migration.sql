CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` CHAR(36) NOT NULL,
  `restaurant_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `entity_type` VARCHAR(40) NOT NULL,
  `entity_id` CHAR(36) NOT NULL,
  `action` VARCHAR(40) NOT NULL,
  `reason` TEXT NOT NULL,
  `amount_before` DECIMAL(10, 2) NULL,
  `amount_after` DECIMAL(10, 2) NULL,
  `created_at` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_logs_restaurant_created` (`restaurant_id`, `created_at`),
  INDEX `idx_audit_logs_user` (`user_id`),
  CONSTRAINT `fk_audit_logs_restaurant`
    FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `fk_audit_logs_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

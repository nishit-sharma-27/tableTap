-- Additive migration: per-dish item_modifiers table and order_items.selected_modifiers snapshot
-- Does not alter existing menu_items or order_items values.

CREATE TABLE IF NOT EXISTS `item_modifiers` (
  `id` CHAR(36) NOT NULL,
  `menu_item_id` CHAR(36) NOT NULL,
  `label` VARCHAR(60) NOT NULL,
  `extra_price` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id`),
  INDEX `idx_item_modifiers_menu_sort` (`menu_item_id`, `sort_order`),
  CONSTRAINT `fk_item_modifiers_menu`
    FOREIGN KEY (`menu_item_id`) REFERENCES `menu_items` (`id`)
    ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `order_items`
  ADD COLUMN `selected_modifiers` JSON NULL;

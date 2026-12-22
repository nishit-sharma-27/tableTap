-- Additive migration: optional daily plate stock tracking on menu_items
-- NULL = unlimited (all existing menu items remain unlimited by default).

ALTER TABLE `menu_items`
  ADD COLUMN `daily_stock_limit` INT NULL,
  ADD COLUMN `daily_stock_remaining` INT NULL,
  ADD COLUMN `stock_reset_at` DATE NULL;

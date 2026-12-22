-- Additive migration: add order_type, token_no, and vehicle_no to table_sessions
-- Existing dine_in rows default to 'dine_in' and keep full unique-active-table protection.

ALTER TABLE `table_sessions`
  ADD COLUMN `order_type` VARCHAR(20) NOT NULL DEFAULT 'dine_in',
  ADD COLUMN `token_no` VARCHAR(20) NULL,
  ADD COLUMN `vehicle_no` VARCHAR(20) NULL,
  ADD CONSTRAINT `chk_sessions_order_type`
    CHECK (`order_type` IN ('dine_in', 'takeaway', 'car_dine_in'));

-- Ensure active_table_lock only locks dine_in tables so unlimited concurrent
-- takeaway / car_dine_in sessions referencing the system COUNTER table record
-- evaluate to NULL and do not collide on uq_one_active_session_per_table.
ALTER TABLE `table_sessions`
  DROP INDEX `uq_one_active_session_per_table`;

ALTER TABLE `table_sessions`
  MODIFY COLUMN `active_table_lock` CHAR(36) COLLATE utf8mb4_unicode_ci
    GENERATED ALWAYS AS (
      IF((`order_type` = _utf8mb4'dine_in' AND `status` IN (_utf8mb4'active', _utf8mb4'bill_requested')), `table_id`, NULL)
    ) STORED,
  ADD UNIQUE KEY `uq_one_active_session_per_table` (`active_table_lock`),
  ADD INDEX `idx_sessions_restaurant_type_started` (`restaurant_id`, `order_type`, `started_at`);

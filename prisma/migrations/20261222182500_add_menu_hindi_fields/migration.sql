-- Add optional bilingual Hindi / regional script columns to menu_items
ALTER TABLE `menu_items`
  ADD COLUMN `name_hi` VARCHAR(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL AFTER `name`,
  ADD COLUMN `category_hi` VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL AFTER `category`,
  ADD COLUMN `description_hi` TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL AFTER `description`;

ALTER TABLE `users`
  ADD COLUMN `restaurant_id` CHAR(36) NULL;

CREATE INDEX `idx_users_restaurant` ON `users` (`restaurant_id`);

ALTER TABLE `users`
  ADD CONSTRAINT `fk_users_restaurant`
  FOREIGN KEY (`restaurant_id`) REFERENCES `restaurants` (`id`)
  ON DELETE SET NULL ON UPDATE NO ACTION;

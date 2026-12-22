-- Владелец персонажа (этап 23): несколько персонажей на одной учётной записи
ALTER TABLE `avatar` ADD COLUMN IF NOT EXISTS `user_id` INT UNSIGNED NULL AFTER `id`;

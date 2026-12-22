-- Когда персонажем играли в последний раз (сортировка списка персонажей)
ALTER TABLE `avatar` ADD COLUMN IF NOT EXISTS `last_played_at` DATETIME NULL AFTER `archived_at`;

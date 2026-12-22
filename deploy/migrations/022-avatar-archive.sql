-- Архив персонажа (этап 23): удаление без потери данных, бессрочно, можно восстановить
ALTER TABLE `avatar` ADD COLUMN IF NOT EXISTS `archived_at` DATETIME NULL AFTER `potions`;

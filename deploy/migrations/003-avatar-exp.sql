-- Опыт героя. Пока NULL: по нему 004 находит героев, которых еще не сбросили
ALTER TABLE `avatar` ADD COLUMN IF NOT EXISTS `exp` INT NULL AFTER `score`;

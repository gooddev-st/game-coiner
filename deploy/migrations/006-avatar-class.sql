-- Класс героя; NULL - еще не выбран (при входе покажется окно выбора)
ALTER TABLE `avatar` ADD COLUMN IF NOT EXISTS `class` VARCHAR(16) NULL AFTER `character_id`;

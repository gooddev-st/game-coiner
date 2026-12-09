-- Вещи героев (этап 5а): надетые (equipped=1, по слоту) и в инвентаре (cell - номер ячейки)
CREATE TABLE IF NOT EXISTS `item` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `slot` VARCHAR(16) NOT NULL,
    `class` VARCHAR(16) NULL,
    `level` INT NOT NULL,
    `rarity` TINYINT NOT NULL DEFAULT 0,
    `bonuses` TEXT NOT NULL,
    `sharpen` INT NOT NULL DEFAULT 0,
    `equipped` TINYINT NOT NULL DEFAULT 0,
    `cell` TINYINT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

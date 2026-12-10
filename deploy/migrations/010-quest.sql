-- Задания героев (этап 7б): 3 на день (day), params и reward - JSON
CREATE TABLE IF NOT EXISTS `quest` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `day` DATE NOT NULL,
    `slot` TINYINT NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `params` TEXT NOT NULL,
    `need` INT NOT NULL,
    `progress` INT NOT NULL DEFAULT 0,
    `reward` TEXT NOT NULL,
    `state` VARCHAR(8) NOT NULL DEFAULT 'active',
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

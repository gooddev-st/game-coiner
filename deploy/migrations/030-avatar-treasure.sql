CREATE TABLE IF NOT EXISTS `avatar_treasure` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `treasure_id` VARCHAR(64) NOT NULL,
    `count` INT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `treasure_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

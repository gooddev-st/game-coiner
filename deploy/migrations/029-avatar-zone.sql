CREATE TABLE IF NOT EXISTS `avatar_zone` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `zone` VARCHAR(64) NOT NULL,
    `chest_day` CHAR(10) NULL,
    PRIMARY KEY (`avatar_id`, `zone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

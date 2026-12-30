CREATE TABLE IF NOT EXISTS `avatar_lore` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `mask` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

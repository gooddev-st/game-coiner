CREATE TABLE IF NOT EXISTS `tracker_report_shot` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `turn` INT UNSIGNED NOT NULL,
    `position` TINYINT UNSIGNED NOT NULL,
    `comment_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `caption` VARCHAR(120) NOT NULL DEFAULT '',
    `size` INT UNSIGNED NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `task_turn_position` (`task_id`, `turn`, `position`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

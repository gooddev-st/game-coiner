CREATE TABLE IF NOT EXISTS `tracker_shot` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `size` INT UNSIGNED NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    PRIMARY KEY (`id`),
    KEY `task_id` (`task_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

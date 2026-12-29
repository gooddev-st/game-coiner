CREATE TABLE IF NOT EXISTS `tracker_question` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `run_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `text` TEXT NOT NULL,
    `options` TEXT NOT NULL,
    `answer` TINYINT UNSIGNED NULL,
    `answer_text` VARCHAR(200) NOT NULL DEFAULT '',
    `answered_by` VARCHAR(20) NOT NULL DEFAULT '',
    `answered_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `task_id` (`task_id`),
    KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

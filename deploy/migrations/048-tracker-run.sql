CREATE TABLE IF NOT EXISTS `tracker_run` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `machine` VARCHAR(1) NOT NULL DEFAULT '',
    `state` VARCHAR(12) NOT NULL DEFAULT 'queued',
    `turn` INT UNSIGNED NOT NULL DEFAULT 0,
    `again` TINYINT(1) NOT NULL DEFAULT 0,
    `comment_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `session_id` VARCHAR(64) NOT NULL DEFAULT '',
    `branch` VARCHAR(80) NOT NULL DEFAULT '',
    `progress` TEXT NULL,
    `cost` DECIMAL(10,6) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    `updated_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `task_id` (`task_id`),
    KEY `state` (`state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_task` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `is_owner` TINYINT(1) NOT NULL DEFAULT 0,
    `kind` VARCHAR(8) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'new',
    `text` TEXT NOT NULL,
    `context` TEXT NULL,
    `comment` TEXT NULL,
    `created_at` DATETIME NOT NULL,
    `updated_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

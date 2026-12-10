-- Журнал героя: события для игрока (уровни, смерти, вещи, лавка, задания, комнаты); data - JSON
CREATE TABLE IF NOT EXISTS `journal` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `type` VARCHAR(24) NOT NULL,
    `data` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

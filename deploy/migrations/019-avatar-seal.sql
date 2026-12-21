-- Печати пределов и хранитель (этап 22): маска печатей по герою и пределу + время последней победы над хранителем
CREATE TABLE IF NOT EXISTS `avatar_seal` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `mask` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `guardian_at` BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Проход вперед в первых пределах открывается после сданных заданий: сколько сдано в каждом пределе
CREATE TABLE IF NOT EXISTS `avatar_gate` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `claimed` INT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

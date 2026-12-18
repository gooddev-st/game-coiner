-- Каменные круги открываются пешком: герой видит в списке только открытые (старт открыт всегда, в таблице не хранится)
CREATE TABLE IF NOT EXISTS `avatar_circle` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Существующие герои начинают заново: на старте, круги открывают по новой
UPDATE `avatar` SET `room_id` = 'start', `x` = 500, `y` = 500;

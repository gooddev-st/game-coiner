-- Лимит появления заданий у квестодателя (этап 21): 3 задания подряд, дальше новое появляется не чаще раза в 5 минут
-- Считается по герою и комнате-квестодателю; сдача уже взятых заданий не ограничивается
CREATE TABLE IF NOT EXISTS `avatar_quest_limit` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `claims` INT NOT NULL DEFAULT 0,
    `last_claim_at` BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

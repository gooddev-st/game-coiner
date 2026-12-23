-- Токены входа: браузер хранит токен вместо пароля, здесь только его sha256
CREATE TABLE IF NOT EXISTS `user_session` (
    `token_hash` CHAR(64) NOT NULL,
    `user_id` INT UNSIGNED NOT NULL,
    `used_at` BIGINT NOT NULL,
    PRIMARY KEY (`token_hash`),
    KEY `user_session_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

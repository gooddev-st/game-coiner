-- Имя персонажа уникально глобально, включая архивных
CREATE UNIQUE INDEX IF NOT EXISTS `avatar_name` ON `avatar` (`name`);

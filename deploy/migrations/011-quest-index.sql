-- Задания читаются по герою при входе
CREATE INDEX IF NOT EXISTS `quest_avatar` ON `quest` (`avatar_id`);

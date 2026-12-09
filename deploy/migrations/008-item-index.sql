-- Вещи читаются по герою при входе
CREATE INDEX IF NOT EXISTS `item_avatar` ON `item` (`avatar_id`);

-- Журнал читается по герою, последние записи
CREATE INDEX IF NOT EXISTS `journal_avatar` ON `journal` (`avatar_id`, `id`);

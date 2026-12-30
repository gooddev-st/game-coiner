-- Вопрос закрыт: на него ответили или он устарел
ALTER TABLE `tracker_question` ADD COLUMN IF NOT EXISTS `closed` TINYINT(1) NOT NULL DEFAULT 0 AFTER `answered_at`;

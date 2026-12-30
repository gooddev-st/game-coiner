-- Комментарий, к которому приложен снимок; NULL - снимок самой задачи
ALTER TABLE `tracker_shot` ADD COLUMN IF NOT EXISTS `comment_id` INT UNSIGNED NULL AFTER `task_id`;

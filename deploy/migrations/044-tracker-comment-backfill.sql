INSERT INTO `tracker_comment` (`task_id`, `author`, `text`, `created_at`)
SELECT t.`id`, 'Claude', t.`comment`, t.`updated_at` FROM `tracker_task` t
WHERE t.`comment` IS NOT NULL AND t.`comment` <> ''
    AND NOT EXISTS (SELECT 1 FROM `tracker_comment` c WHERE c.`task_id` = t.`id`);

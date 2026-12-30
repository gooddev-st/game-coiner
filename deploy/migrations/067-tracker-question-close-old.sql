-- Открытым остаётся только последний вопрос задачи, и то пока исполнитель ждёт ответа
UPDATE `tracker_question` q
    LEFT JOIN (SELECT `task_id`, MAX(`id`) AS `last_id` FROM `tracker_question` GROUP BY `task_id`) l ON l.`last_id` = q.`id`
    LEFT JOIN `tracker_run` r ON r.`task_id` = q.`task_id` AND r.`state` = 'waiting'
SET q.`closed` = 1
WHERE q.`closed` = 0 AND (q.`answer` IS NOT NULL OR l.`last_id` IS NULL OR r.`id` IS NULL);

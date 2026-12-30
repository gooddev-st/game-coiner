-- Ответы текстом, данные до появления поля closed: первый комментарий владельца между этим вопросом и следующим
UPDATE `tracker_question` q SET q.`answer_text` = COALESCE((
    SELECT c.`text` FROM `tracker_comment` c
    WHERE c.`task_id` = q.`task_id` AND c.`created_at` >= q.`created_at`
        AND c.`author` NOT LIKE 'DeepSeek%' AND c.`author` NOT LIKE 'Claude%' AND c.`author` <> 'Трекер'
        AND c.`created_at` < COALESCE((SELECT MIN(n.`created_at`) FROM `tracker_comment` n
            WHERE n.`task_id` = q.`task_id` AND n.`created_at` > q.`created_at` AND n.`author` LIKE 'DeepSeek%'), NOW())
    ORDER BY c.`id` LIMIT 1), '')
WHERE q.`closed` = 1 AND q.`answer` IS NULL AND q.`answer_text` = '' AND q.`created_at` < '2026-12-31';

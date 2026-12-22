-- Существующим персонажам: временем последней игры считаем последний визит аккаунта
UPDATE `avatar` a
JOIN `user` u ON u.current_avatar = a.id
SET a.last_played_at = u.lastvisit
WHERE a.last_played_at IS NULL AND u.lastvisit IS NOT NULL;

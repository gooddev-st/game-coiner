-- Привязка существующих персонажей к их учётным записям через user.current_avatar
UPDATE `avatar` a
JOIN `user` u ON u.current_avatar = a.id
SET a.user_id = u.id
WHERE a.user_id IS NULL;

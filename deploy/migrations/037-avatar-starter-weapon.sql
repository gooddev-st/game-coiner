INSERT INTO `item` (`avatar_id`, `slot`, `class`, `level`, `rarity`, `bonuses`, `sharpen`, `equipped`, `cell`, `storage`, `companion_equipped`, `created_at`)
SELECT a.`id`, 'weapon', a.`class`, 1, 0, '{"damage":3}', 0, 1, NULL, 0, 0, NOW()
FROM `avatar` a
WHERE a.`class` IN ('warrior', 'mage', 'shooter')
  AND NOT EXISTS (SELECT 1 FROM `item` i WHERE i.`avatar_id` = a.`id` AND i.`slot` = 'weapon');

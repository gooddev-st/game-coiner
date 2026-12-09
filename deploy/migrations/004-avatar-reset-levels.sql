-- Уровень теперь от опыта за бой: существующие герои начинают с 1-го уровня, монеты и score остаются
UPDATE `avatar`
SET `exp` = 0, `level` = 1, `speed` = 200, `normal_speed` = 200, `attack_speed` = 200, `maxHealth` = 100, `health` = 100
WHERE `exp` IS NULL;

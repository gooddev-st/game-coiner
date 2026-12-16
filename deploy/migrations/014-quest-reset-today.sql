-- Задания теперь берутся у квестодателей: автоматически выданные на сегодня (по Москве) сбрасываем
DELETE FROM `quest` WHERE `day` = DATE(UTC_TIMESTAMP() + INTERVAL 3 HOUR);

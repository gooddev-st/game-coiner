-- Счет осколков ключа предела (печать у врат)
ALTER TABLE `avatar_seal` ADD COLUMN IF NOT EXISTS `shards` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER `mask`;

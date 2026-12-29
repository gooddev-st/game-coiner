ALTER TABLE `tracker_task`
    ADD COLUMN IF NOT EXISTS `not_before` DATE NULL;

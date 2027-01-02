CREATE TABLE IF NOT EXISTS `user` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `login` VARCHAR(64) NOT NULL,
    `password` VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin NOT NULL,
    `current_avatar` INT UNSIGNED NULL,
    `lastvisit` DATETIME NULL,
    `chat_allowed` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    UNIQUE KEY `login` (`login`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NULL,
    `name` VARCHAR(64) NOT NULL,
    `character_id` VARCHAR(64) NULL,
    `class` VARCHAR(16) NULL,
    `coins_count` INT NOT NULL DEFAULT 0,
    `level` INT NOT NULL DEFAULT 1,
    `score` INT NOT NULL DEFAULT 0,
    `exp` INT NOT NULL DEFAULT 0,
    `speed` FLOAT NULL,
    `normal_speed` FLOAT NULL,
    `attack_speed` FLOAT NULL,
    `room_id` VARCHAR(64) NULL,
    `x` FLOAT NULL,
    `y` FLOAT NULL,
    `maxHealth` FLOAT NULL,
    `health` FLOAT NULL,
    `potions` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `merged` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `companion` VARCHAR(16) NULL,
    `companion_hired` TINYINT(1) NOT NULL DEFAULT 0,
    `companion_mode` VARCHAR(16) NOT NULL DEFAULT 'near',
    `companion_bond` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `companion_bond_kills` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `archived_at` DATETIME NULL,
    `last_played_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `avatar_name` (`name`),
    KEY `avatar_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `chat_message` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `login` VARCHAR(64) NOT NULL,
    `text` VARCHAR(500) NOT NULL,
    `created_at` DATETIME NOT NULL,
    `edited_at` DATETIME NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `chat_push_subscription` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `login` VARCHAR(64) NOT NULL,
    `endpoint` VARCHAR(512) NOT NULL,
    `p256dh` VARCHAR(255) NOT NULL,
    `auth` VARCHAR(255) NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `endpoint` (`endpoint`),
    KEY `login` (`login`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `item` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `slot` VARCHAR(16) NOT NULL,
    `class` VARCHAR(16) NULL,
    `level` INT NOT NULL,
    `rarity` TINYINT NOT NULL DEFAULT 0,
    `bonuses` TEXT NOT NULL,
    `trophy` VARCHAR(48) NULL,
    `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
    `sharpen` INT NOT NULL DEFAULT 0,
    `equipped` TINYINT NOT NULL DEFAULT 0,
    `cell` TINYINT NULL,
    `storage` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `companion_equipped` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `item_avatar` (`avatar_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `quest` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `day` DATE NOT NULL,
    `slot` TINYINT NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `params` TEXT NOT NULL,
    `need` INT NOT NULL,
    `progress` INT NOT NULL DEFAULT 0,
    `reward` TEXT NOT NULL,
    `state` VARCHAR(8) NOT NULL DEFAULT 'active',
    `closed_at` BIGINT NULL,
    PRIMARY KEY (`id`),
    KEY `quest_avatar` (`avatar_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_circle` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_zone` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `zone` VARCHAR(64) NOT NULL,
    `chest_day` CHAR(10) NULL,
    PRIMARY KEY (`avatar_id`, `zone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_gate` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `claimed` INT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_quest_limit` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `claims` INT NOT NULL DEFAULT 0,
    `last_claim_at` BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_seal` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `mask` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `shards` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `guardian_at` BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_lore` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `room_id` VARCHAR(64) NOT NULL,
    `mask` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `room_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_chest` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `cells` TINYINT UNSIGNED NOT NULL DEFAULT 20,
    `claimed` INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `avatar_treasure` (
    `avatar_id` INT UNSIGNED NOT NULL,
    `treasure_id` VARCHAR(64) NOT NULL,
    `count` INT NOT NULL DEFAULT 0,
    PRIMARY KEY (`avatar_id`, `treasure_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_task` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INT UNSIGNED NOT NULL,
    `is_owner` TINYINT(1) NOT NULL DEFAULT 0,
    `kind` VARCHAR(8) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'new',
    `text` TEXT NOT NULL,
    `title` VARCHAR(80) NOT NULL DEFAULT '',
    `title_manual` TINYINT(1) NOT NULL DEFAULT 0,
    `context` TEXT NULL,
    `comment` TEXT NULL,
    `created_at` DATETIME NOT NULL,
    `updated_at` DATETIME NOT NULL,
    `priority` TINYINT UNSIGNED NOT NULL DEFAULT 2,
    `group_name` VARCHAR(40) NOT NULL DEFAULT '',
    `duplicate_of` INT UNSIGNED NULL,
    `machine` VARCHAR(1) NOT NULL DEFAULT '',
    `not_before` DATE NULL,
    PRIMARY KEY (`id`),
    KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_comment` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `author` VARCHAR(20) NOT NULL,
    `text` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `task_id` (`task_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_shot` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `comment_id` INT UNSIGNED NULL,
    `size` INT UNSIGNED NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    PRIMARY KEY (`id`),
    KEY `task_id` (`task_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_run` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `machine` VARCHAR(1) NOT NULL DEFAULT '',
    `state` VARCHAR(12) NOT NULL DEFAULT 'queued',
    `queue_pos` INT UNSIGNED NOT NULL DEFAULT 0,
    `turn` INT UNSIGNED NOT NULL DEFAULT 0,
    `again` TINYINT(1) NOT NULL DEFAULT 0,
    `comment_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `session_id` VARCHAR(64) NOT NULL DEFAULT '',
    `branch` VARCHAR(80) NOT NULL DEFAULT '',
    `progress` TEXT NULL,
    `cost` DECIMAL(10,6) NOT NULL DEFAULT 0,
    `tokens_in` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `tokens_cached` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `tokens_out` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    `updated_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `task_id` (`task_id`),
    KEY `state` (`state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_question` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `run_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `text` TEXT NOT NULL,
    `options` TEXT NOT NULL,
    `answer` TINYINT UNSIGNED NULL,
    `answer_text` TEXT NOT NULL DEFAULT '',
    `answered_by` VARCHAR(20) NOT NULL DEFAULT '',
    `answered_at` DATETIME NULL,
    `closed` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `task_id` (`task_id`),
    KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_setting` (
    `name` VARCHAR(40) NOT NULL,
    `value` VARCHAR(200) NOT NULL DEFAULT '',
    PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_cost` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `machine` VARCHAR(1) NOT NULL DEFAULT '',
    `cost` DECIMAL(10,6) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tracker_report_shot` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `task_id` INT UNSIGNED NOT NULL,
    `turn` INT UNSIGNED NOT NULL,
    `position` TINYINT UNSIGNED NOT NULL,
    `comment_id` INT UNSIGNED NOT NULL DEFAULT 0,
    `caption` VARCHAR(120) NOT NULL DEFAULT '',
    `size` INT UNSIGNED NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `task_turn_position` (`task_id`, `turn`, `position`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `journal` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `avatar_id` INT UNSIGNED NOT NULL,
    `type` VARCHAR(24) NOT NULL,
    `data` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `journal_avatar` (`avatar_id`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `user_session` (
    `token_hash` CHAR(64) NOT NULL,
    `user_id` INT UNSIGNED NOT NULL,
    `used_at` BIGINT NOT NULL,
    PRIMARY KEY (`token_hash`),
    KEY `user_session_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

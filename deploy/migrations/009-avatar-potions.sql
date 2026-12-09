-- Этап 5б RPG: зелья лечения, которые несет герой (купленные в лавке)
ALTER TABLE avatar ADD COLUMN IF NOT EXISTS potions TINYINT UNSIGNED NOT NULL DEFAULT 0;

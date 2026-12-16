-- Когда задание сдано или провалено (мс, UTC): по нему упорядочена вкладка «Завершённые»
ALTER TABLE quest ADD COLUMN IF NOT EXISTS closed_at BIGINT NULL;
-- Уже закрытые: приблизительно полдень их суток
UPDATE quest SET closed_at = UNIX_TIMESTAMP(CONCAT(`day`, ' 12:00:00')) * 1000 WHERE closed_at IS NULL AND state IN ('claimed', 'failed');

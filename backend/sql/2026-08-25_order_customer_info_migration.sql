-- ============================================================
-- GreenMitra: Add customer contact info to orders
-- Non-destructive. Run after selecting the GreenMitra database:
--   USE greenmitra;
--
-- Note: MySQL does not support ADD COLUMN IF NOT EXISTS, so this
-- script checks information_schema first. The columns were already
-- applied via backend/run_customer_info_migration.js on 2026-08-25.
-- ============================================================

-- Add customer name/phone captured at order time (idempotent)
SET @db := DATABASE();

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'customer_name') = 0,
  'ALTER TABLE orders ADD COLUMN customer_name VARCHAR(100) NULL',
  'SELECT ''customer_name already exists'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'customer_phone') = 0,
  'ALTER TABLE orders ADD COLUMN customer_phone VARCHAR(30) NULL',
  'SELECT ''customer_phone already exists'''
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
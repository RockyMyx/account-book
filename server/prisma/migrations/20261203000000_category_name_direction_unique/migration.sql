-- 分类名允许跨方向同名（支出"礼金"与收入"礼金"共存）
-- 把单列唯一索引换成 (name, direction) 联合唯一索引（幂等，兼容全新库与已有库）
SET @has_old := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Category' AND INDEX_NAME = 'Category_name_key'
);
SET @sql_drop := IF(@has_old > 0, 'ALTER TABLE `Category` DROP INDEX `Category_name_key`', 'SELECT 1');
PREPARE stmt1 FROM @sql_drop; EXECUTE stmt1; DEALLOCATE PREPARE stmt1;

SET @has_new := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Category' AND INDEX_NAME = 'Category_name_direction_key'
);
SET @sql_add := IF(@has_new = 0, 'CREATE UNIQUE INDEX `Category_name_direction_key` ON `Category`(`name`, `direction`)', 'SELECT 1');
PREPARE stmt2 FROM @sql_add; EXECUTE stmt2; DEALLOCATE PREPARE stmt2;

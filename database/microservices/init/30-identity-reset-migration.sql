USE identity_db;
SET @single_hash_index = (
  SELECT index_name FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'password_reset_tokens'
   GROUP BY index_name
  HAVING COUNT(*) = 1 AND SUM(column_name = 'token_hash') = 1 AND MAX(non_unique) = 0
   LIMIT 1
);
SET @sql = IF(@single_hash_index IS NULL, 'SELECT 1', CONCAT('ALTER TABLE password_reset_tokens DROP INDEX `', @single_hash_index, '`'));
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has_scoped_index = (
  SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'password_reset_tokens' AND index_name = 'uk_password_reset_user_token'
);
SET @sql = IF(@has_scoped_index = 0, 'CREATE UNIQUE INDEX uk_password_reset_user_token ON password_reset_tokens (user_id, token_hash)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

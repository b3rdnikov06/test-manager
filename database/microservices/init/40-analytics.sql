USE analytics_db;
CREATE TABLE IF NOT EXISTS results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_id CHAR(36) NOT NULL UNIQUE,
  attempt_id BIGINT UNSIGNED NOT NULL UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NOT NULL,
  test_id BIGINT UNSIGNED NOT NULL,
  score DECIMAL(12,4) NOT NULL,
  max_score DECIMAL(12,4) NOT NULL,
  percentage DECIMAL(7,4) NOT NULL,
  completed_at DATETIME(6) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_results_user (user_id, completed_at),
  INDEX idx_results_test (test_id, completed_at)
);
CREATE TABLE IF NOT EXISTS result_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  result_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  awarded_score DECIMAL(12,4) NOT NULL,
  is_correct BOOLEAN NOT NULL,
  UNIQUE KEY uq_result_question (result_id, question_id),
  CONSTRAINT fk_result_items_result FOREIGN KEY (result_id) REFERENCES results(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS processed_events (
  event_id CHAR(36) NOT NULL PRIMARY KEY,
  processed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

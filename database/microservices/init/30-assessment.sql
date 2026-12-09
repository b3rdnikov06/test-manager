USE assessment_db;
CREATE TABLE IF NOT EXISTS attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  test_id BIGINT UNSIGNED NOT NULL,
  attempt_number INT UNSIGNED NOT NULL,
  status ENUM('IN_PROGRESS','SUBMITTED','EXPIRED') NOT NULL DEFAULT 'IN_PROGRESS',
  started_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  deadline_at DATETIME(6) NOT NULL,
  finished_at DATETIME(6) NULL,
  UNIQUE KEY uq_attempt_sequence (user_id, test_id, attempt_number),
  INDEX idx_attempt_user (user_id, status)
);
CREATE TABLE IF NOT EXISTS attempt_counters (
  user_id BIGINT UNSIGNED NOT NULL,
  test_id BIGINT UNSIGNED NOT NULL,
  attempts_used INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, test_id)
);
CREATE TABLE IF NOT EXISTS responses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  attempt_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  text_answer TEXT NULL,
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_response_question (attempt_id, question_id),
  CONSTRAINT fk_responses_attempt FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS response_selections (
  response_id BIGINT UNSIGNED NOT NULL,
  answer_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (response_id, answer_id),
  CONSTRAINT fk_selections_response FOREIGN KEY (response_id) REFERENCES responses(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS outbox_events (
  event_id CHAR(36) NOT NULL PRIMARY KEY,
  aggregate_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  published_at DATETIME(6) NULL,
  INDEX idx_outbox_pending (published_at, created_at)
);

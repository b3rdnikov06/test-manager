const ID_RE = /^[1-9][0-9]{0,19}$/;
const EVENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };

async function transaction(pool, operation) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally { connection.release(); }
}

function validateCompletedEvent(event) {
  const allowed = ['eventId', 'eventVersion', 'attemptId', 'userId', 'teacherId', 'testId', 'score', 'maxScore', 'completedAt', 'items'];
  if (!event || typeof event !== 'object' || Array.isArray(event) || Object.keys(event).some((key) => !allowed.includes(key))
    || allowed.some((key) => !Object.hasOwn(event, key)) || !EVENT_ID_RE.test(event.eventId) || event.eventVersion !== 1
    || ![event.attemptId, event.userId, event.teacherId, event.testId].every((id) => typeof id === 'string' && ID_RE.test(id))
    || !Number.isFinite(event.score) || !Number.isFinite(event.maxScore) || event.score < 0 || event.maxScore <= 0 || event.score > event.maxScore
    || typeof event.completedAt !== 'string' || Number.isNaN(Date.parse(event.completedAt)) || !Array.isArray(event.items) || event.items.length === 0) {
    throw Object.assign(new Error('Invalid attempt.completed event'), { code: 'INVALID_EVENT' });
  }
  const seen = new Set();
  let total = 0;
  for (const item of event.items) {
    if (!item || typeof item !== 'object' || Object.keys(item).some((key) => !['questionId', 'awardedScore', 'isCorrect'].includes(key))
      || !ID_RE.test(String(item.questionId)) || seen.has(String(item.questionId))
      || !Number.isFinite(item.awardedScore) || item.awardedScore < 0 || item.awardedScore > 1 || typeof item.isCorrect !== 'boolean') {
      throw Object.assign(new Error('Invalid attempt.completed item'), { code: 'INVALID_EVENT' });
    }
    seen.add(String(item.questionId));
    total += item.awardedScore;
  }
  if (event.maxScore !== event.items.length || Math.abs(total - event.score) > 0.000001) {
    throw Object.assign(new Error('Inconsistent attempt.completed score'), { code: 'INVALID_EVENT' });
  }
}

async function processCompletedEvent(pool, event) {
  validateCompletedEvent(event);
  const percentage = Math.round((event.score / event.maxScore) * 100 * 10000) / 10000;
  try {
    return await transaction(pool, async (connection) => {
      const [processed] = await connection.execute('SELECT event_id FROM processed_events WHERE event_id = ? FOR UPDATE', [event.eventId]);
      if (processed.length) return { duplicate: true, reason: 'event_id' };
      await connection.execute('INSERT INTO processed_events (event_id) VALUES (?)', [event.eventId]);
      const [existingAttempt] = await connection.execute('SELECT id FROM results WHERE attempt_id = ?', [event.attemptId]);
      if (existingAttempt.length) return { duplicate: true, reason: 'attempt_id' };
      const [inserted] = await connection.execute(
        `INSERT INTO results (event_id, attempt_id, user_id, teacher_id, test_id, score, max_score, percentage, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [event.eventId, event.attemptId, event.userId, event.teacherId, event.testId, event.score, event.maxScore, percentage, new Date(event.completedAt)]
      );
      const values = event.items.map((item) => [inserted.insertId, item.questionId, item.awardedScore, item.isCorrect]);
      await connection.query('INSERT INTO result_items (result_id, question_id, awarded_score, is_correct) VALUES ?', [values]);
      return { duplicate: false, resultId: String(inserted.insertId) };
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      const [processed] = await pool.execute('SELECT event_id FROM processed_events WHERE event_id = ?', [event.eventId]);
      if (processed.length) return { duplicate: true, reason: 'event_id' };
      const [attempt] = await pool.execute('SELECT id FROM results WHERE attempt_id = ?', [event.attemptId]);
      if (attempt.length) {
        await pool.execute('INSERT IGNORE INTO processed_events (event_id) VALUES (?)', [event.eventId]);
        return { duplicate: true, reason: 'attempt_id' };
      }
    }
    throw error;
  }
}

function decimal(value) { return Number(value); }
function summary(row) {
  return {
    attemptId: String(row.attempt_id),
    userId: String(row.user_id),
    testId: String(row.test_id),
    score: decimal(row.score),
    maxScore: decimal(row.max_score),
    percentage: decimal(row.percentage),
    completedAt: new Date(row.completed_at).toISOString()
  };
}
function pageArgs(query) {
  const page = query.page === undefined ? 0 : Number(query.page);
  const size = query.size === undefined ? 20 : Number(query.size);
  if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 100) fail(400, 'INVALID_REQUEST', 'Параметры страницы некорректны');
  return { page, size, offset: page * size };
}
async function pagedResults(pool, sqlWhere, values, page, size, offset) {
  const [[count]] = await pool.execute(`SELECT COUNT(*) AS total FROM results WHERE ${sqlWhere}`, values);
  const [rows] = await pool.execute(
    `SELECT attempt_id, user_id, test_id, score, max_score, percentage, completed_at
       FROM results WHERE ${sqlWhere} ORDER BY completed_at DESC, id DESC LIMIT ? OFFSET ?`, [...values, size, offset]
  );
  const totalElements = Number(count.total);
  return { content: rows.map(summary), page, size, totalElements, totalPages: Math.ceil(totalElements / size) };
}

function registerResultsRoutes(app, { pool, requireRole }) {
  const student = requireRole('student');
  const teacher = requireRole('teacher');

  app.get('/api/v1/results/me', student, async (req, res) => {
    const { page, size, offset } = pageArgs(req.query);
    return res.json(await pagedResults(pool, 'user_id = ?', [req.auth.userId], page, size, offset));
  });

  app.get('/api/v1/results/attempts/:attemptId', async (req, res) => {
    const { attemptId } = req.params;
    if (!ID_RE.test(attemptId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор попытки некорректен');
    const [rows] = await pool.execute('SELECT * FROM results WHERE attempt_id = ? LIMIT 1', [attemptId]);
    const result = rows[0];
    if (!result) return fail(404, 'NOT_FOUND', 'Результат ещё не готов или не найден');
    const allowed = (req.auth.role === 'student' && String(result.user_id) === String(req.auth.userId))
      || (req.auth.role === 'teacher' && String(result.teacher_id) === String(req.auth.userId));
    if (!allowed) return fail(403, 'FORBIDDEN', 'Нет доступа к этому результату');
    const [items] = await pool.execute(
      'SELECT question_id, awarded_score, is_correct FROM result_items WHERE result_id = ? ORDER BY id', [result.id]
    );
    return res.json({
      ...summary(result),
      items: items.map((item) => ({ questionId: String(item.question_id), awardedScore: decimal(item.awarded_score), isCorrect: Number(item.is_correct) === 1 }))
    });
  });

  app.get('/api/v1/tests/:testId/results', teacher, async (req, res) => {
    const { testId } = req.params;
    if (!ID_RE.test(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    const { page, size, offset } = pageArgs(req.query);
    return res.json(await pagedResults(pool, 'test_id = ? AND teacher_id = ?', [testId, req.auth.userId], page, size, offset));
  });

  app.use((error, _req, res, next) => {
    if (Number.isInteger(error?.status) && error?.code) return res.status(error.status).json({ code: error.code, message: error.message });
    return next(error);
  });
}

module.exports = { registerResultsRoutes, processCompletedEvent, validateCompletedEvent };

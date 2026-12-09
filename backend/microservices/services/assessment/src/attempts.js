const crypto = require('node:crypto');

const ID_RE = /^[1-9][0-9]{0,19}$/;
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const databaseTrue = (value) => value === true || value === 1 || value === '1';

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

function safeCatalogError(error) {
  if ([4, 14].includes(error?.code)) fail(503, 'CATALOG_UNAVAILABLE', 'Сервис каталога временно недоступен');
  if (error?.code === 5) fail(404, 'TEST_NOT_FOUND', 'Опубликованный тест не найден');
  if (error?.code === 7) fail(502, 'CATALOG_ACCESS_DENIED', 'Не удалось получить структуру теста');
  throw error;
}

async function getPublishedTest(catalogClient, testId) {
  try { return await catalogClient.getPublishedTest(testId); }
  catch (error) { safeCatalogError(error); }
}

function normalizeText(value) { return String(value ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('ru-RU'); }

function evaluateResponses(snapshot, responses) {
  const byQuestion = new Map(responses.map((response) => [String(response.questionId), response]));
  const items = snapshot.questions.map((question) => {
    const response = byQuestion.get(String(question.questionId));
    let correct = false;
    if (question.type === 'text') {
      correct = Boolean(response?.textAnswer) && normalizeText(response.textAnswer) === normalizeText(question.correctText);
    } else {
      const submitted = [...new Set((response?.answerIds || []).map(String))].sort();
      const expected = [...new Set((question.correctAnswerIds || []).map(String))].sort();
      correct = submitted.length > 0 && submitted.length === expected.length && submitted.every((id, index) => id === expected[index]);
    }
    return { questionId: String(question.questionId), awardedScore: correct ? 1 : 0, isCorrect: correct };
  });
  return { items, score: items.reduce((sum, item) => sum + item.awardedScore, 0), maxScore: items.length };
}

async function loadResponses(connection, attemptId) {
  const [rows] = await connection.execute(
    `SELECT r.question_id, r.text_answer, s.answer_id
       FROM responses r LEFT JOIN response_selections s ON s.response_id = r.id
      WHERE r.attempt_id = ? ORDER BY r.question_id, s.answer_id`, [attemptId]
  );
  const grouped = new Map();
  for (const row of rows) {
    const key = String(row.question_id);
    if (!grouped.has(key)) grouped.set(key, { questionId: key, textAnswer: row.text_answer, answerIds: [] });
    if (row.answer_id !== null) grouped.get(key).answerIds.push(String(row.answer_id));
  }
  return [...grouped.values()];
}

async function finalizeAttempt(pool, catalogClient, attemptId, userId) {
  return transaction(pool, async (connection) => {
    const [rows] = await connection.execute(
      `SELECT id, user_id, test_id, status, deadline_at, finished_at,
              (deadline_at <= UTC_TIMESTAMP(6)) AS is_overdue
         FROM attempts WHERE id = ? FOR UPDATE`, [attemptId]
    );
    const attempt = rows[0];
    if (!attempt) fail(404, 'NOT_FOUND', 'Попытка не найдена');
    if (String(attempt.user_id) !== String(userId)) fail(403, 'FORBIDDEN', 'Попытка принадлежит другому пользователю');
    if (attempt.status !== 'IN_PROGRESS') {
      return {
        attemptId: String(attempt.id),
        status: attempt.status === 'EXPIRED' ? 'EXPIRED' : 'COMPLETED',
        completedAt: attempt.finished_at ? new Date(attempt.finished_at).toISOString() : null,
        resultStatus: 'PENDING'
      };
    }
    const expired = databaseTrue(attempt.is_overdue);
    const gradingSnapshot = await catalogClient.getGradingSnapshot(String(attempt.test_id)).catch(safeCatalogError);
    const responses = await loadResponses(connection, attempt.id);
    const graded = evaluateResponses(gradingSnapshot, responses);
    const eventId = crypto.randomUUID();
    const [[clock]] = await connection.query("SELECT DATE_FORMAT(UTC_TIMESTAMP(6), '%Y-%m-%dT%H:%i:%s.%fZ') AS completed_at");
    const event = {
      eventId,
      eventVersion: 1,
      attemptId: String(attempt.id),
      userId: String(attempt.user_id),
      teacherId: String(gradingSnapshot.teacherId),
      testId: String(attempt.test_id),
      score: graded.score,
      maxScore: graded.maxScore,
      completedAt: clock.completed_at,
      items: graded.items
    };
    await connection.execute(
      'UPDATE attempts SET status = ?, finished_at = UTC_TIMESTAMP(6) WHERE id = ?',
      [expired ? 'EXPIRED' : 'SUBMITTED', attempt.id]
    );
    await connection.execute(
      'INSERT INTO outbox_events (event_id, aggregate_id, event_type, payload) VALUES (?, ?, ?, ?)',
      [eventId, attempt.id, 'attempt.completed', JSON.stringify(event)]
    );
    return { attemptId: String(attempt.id), status: expired ? 'EXPIRED' : 'COMPLETED', completedAt: new Date(`${clock.completed_at.slice(0, -1)}Z`).toISOString(), resultStatus: 'PENDING' };
  });
}

function questionView(question) {
  return {
    id: String(question.questionId),
    text: question.text,
    type: question.type,
    orderIndex: Number(question.orderIndex),
    answers: (question.answers || []).map((answer) => ({ id: String(answer.answerId), text: answer.text }))
  };
}

async function attemptDetails(pool, catalogClient, attempt, userId, knownTest) {
  const test = knownTest || await getPublishedTest(catalogClient, String(attempt.test_id));
  const [rows] = await pool.execute(
    `SELECT r.question_id, r.text_answer, s.answer_id
       FROM responses r LEFT JOIN response_selections s ON s.response_id = r.id
      WHERE r.attempt_id = ? ORDER BY r.question_id, s.answer_id`, [attempt.id]
  );
  const responseMap = new Map();
  for (const row of rows) {
    const key = String(row.question_id);
    if (!responseMap.has(key)) responseMap.set(key, { questionId: key, answerIds: [], textAnswer: row.text_answer });
    if (row.answer_id !== null) responseMap.get(key).answerIds.push(String(row.answer_id));
  }
  return {
    id: String(attempt.id),
    testId: String(attempt.test_id),
    startedAt: new Date(attempt.started_at).toISOString(),
    deadlineAt: new Date(attempt.deadline_at).toISOString(),
    status: attempt.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : (attempt.status === 'EXPIRED' ? 'EXPIRED' : 'COMPLETED'),
    questions: test.questions.map(questionView),
    responses: [...responseMap.values()]
  };
}

function registerAssessmentRoutes(app, { pool, config, requireRole, catalogClient }) {
  const student = requireRole('student');

  app.post('/api/v1/attempts', student, async (req, res) => {
    const testId = req.body?.testId;
    if (!ID_RE.test(String(testId ?? ''))) return fail(400, 'INVALID_REQUEST', 'Укажите корректный testId');
    const test = await getPublishedTest(catalogClient, String(testId));
    const created = await transaction(pool, async (connection) => {
      await connection.execute(
        `INSERT INTO attempt_counters (user_id, test_id, attempts_used) VALUES (?, ?, 0)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`, [req.auth.userId, String(testId)]
      );
      const [[counter]] = await connection.execute(
        'SELECT attempts_used FROM attempt_counters WHERE user_id = ? AND test_id = ? FOR UPDATE', [req.auth.userId, String(testId)]
      );
      const [[usage]] = await connection.execute(
        `SELECT COUNT(*) AS used,
                COALESCE(SUM(status = 'IN_PROGRESS'), 0) AS active
           FROM attempts WHERE user_id = ? AND test_id = ?`, [req.auth.userId, String(testId)]
      );
      if (Number(usage.active) > 0) fail(409, 'ATTEMPT_IN_PROGRESS', 'Сначала завершите текущую попытку');
      const attemptNumber = Math.max(Number(counter.attempts_used), Number(usage.used)) + 1;
      if (attemptNumber > Number(test.attemptsLimit)) fail(409, 'ATTEMPT_LIMIT_REACHED', 'Лимит попыток для этого теста исчерпан');
      const [inserted] = await connection.execute(
        `INSERT INTO attempts (user_id, test_id, attempt_number, deadline_at)
         VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? MINUTE))`,
        [req.auth.userId, String(testId), attemptNumber, Number(test.timeLimitMinutes)]
      );
      await connection.execute(
        'UPDATE attempt_counters SET attempts_used = ? WHERE user_id = ? AND test_id = ?',
        [attemptNumber, req.auth.userId, String(testId)]
      );
      const [[attempt]] = await connection.execute('SELECT * FROM attempts WHERE id = ?', [inserted.insertId]);
      return attempt;
    });
    return res.status(201).json(await attemptDetails(pool, catalogClient, created, req.auth.userId, test));
  });

  app.get('/api/v1/attempts/:attemptId', student, async (req, res) => {
    const { attemptId } = req.params;
    if (!ID_RE.test(attemptId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор попытки некорректен');
    const [rows] = await pool.execute('SELECT *, (deadline_at <= UTC_TIMESTAMP(6)) AS is_overdue FROM attempts WHERE id = ?', [attemptId]);
    const attempt = rows[0];
    if (!attempt) return fail(404, 'NOT_FOUND', 'Попытка не найдена');
    if (String(attempt.user_id) !== String(req.auth.userId)) return fail(403, 'FORBIDDEN', 'Попытка принадлежит другому пользователю');
    if (attempt.status === 'IN_PROGRESS' && databaseTrue(attempt.is_overdue)) {
      await finalizeAttempt(pool, catalogClient, attempt.id, req.auth.userId);
      return fail(410, 'ATTEMPT_EXPIRED', 'Время попытки истекло');
    }
    if (attempt.status === 'EXPIRED') return fail(410, 'ATTEMPT_EXPIRED', 'Время попытки истекло');
    return res.json(await attemptDetails(pool, catalogClient, attempt, req.auth.userId));
  });

  app.put('/api/v1/attempts/:attemptId/responses/:questionId', student, async (req, res) => {
    const { attemptId, questionId } = req.params;
    const body = req.body || {};
    if (!ID_RE.test(attemptId) || !ID_RE.test(questionId)) return fail(400, 'INVALID_REQUEST', 'Идентификаторы попытки или вопроса некорректны');
    const hasAnswerIds = Object.hasOwn(body, 'answerIds');
    const hasTextAnswer = Object.hasOwn(body, 'textAnswer');
    if (hasAnswerIds === hasTextAnswer || (hasAnswerIds && (!Array.isArray(body.answerIds) || body.answerIds.length > 100 || body.answerIds.some((id) => !ID_RE.test(String(id))) || new Set(body.answerIds.map(String)).size !== body.answerIds.length))
      || (hasTextAnswer && (typeof body.textAnswer !== 'string' || body.textAnswer.length > 4000))) {
      return fail(400, 'INVALID_REQUEST', 'Передайте только answerIds или textAnswer в допустимом формате');
    }
    const [found] = await pool.execute('SELECT * FROM attempts WHERE id = ?', [attemptId]);
    const attempt = found[0];
    if (!attempt) return fail(404, 'NOT_FOUND', 'Попытка не найдена');
    if (String(attempt.user_id) !== String(req.auth.userId)) return fail(403, 'FORBIDDEN', 'Попытка принадлежит другому пользователю');
    if (attempt.status !== 'IN_PROGRESS') return fail(409, 'ATTEMPT_FINISHED', 'Завершённую попытку нельзя изменить');
    const test = await getPublishedTest(catalogClient, String(attempt.test_id));
    const question = test.questions.find((item) => String(item.questionId) === questionId);
    if (!question) return fail(404, 'QUESTION_NOT_IN_TEST', 'Вопрос не входит в эту попытку');
    if ((question.type === 'text') !== hasTextAnswer) return fail(400, 'ANSWER_TYPE_MISMATCH', 'Тип ответа не соответствует вопросу');
    if (hasAnswerIds) {
      const allowed = new Set(question.answers.map((answer) => String(answer.answerId)));
      if (body.answerIds.some((id) => !allowed.has(String(id)))) return fail(400, 'ANSWER_NOT_IN_QUESTION', 'Вариант ответа не относится к этому вопросу');
      if (question.type === 'single' && body.answerIds.length > 1) return fail(400, 'TOO_MANY_ANSWERS', 'Для этого вопроса можно выбрать только один вариант');
    }
    let saved;
    try {
      saved = await transaction(pool, async (connection) => {
        const [locked] = await connection.execute(
          `SELECT id, user_id, status, (deadline_at <= UTC_TIMESTAMP(6)) AS is_overdue
             FROM attempts WHERE id = ? FOR UPDATE`, [attemptId]
        );
        const current = locked[0];
        if (!current) fail(404, 'NOT_FOUND', 'Попытка не найдена');
        if (String(current.user_id) !== String(req.auth.userId)) fail(403, 'FORBIDDEN', 'Попытка принадлежит другому пользователю');
        if (current.status !== 'IN_PROGRESS') fail(409, 'ATTEMPT_FINISHED', 'Завершённую попытку нельзя изменить');
        if (databaseTrue(current.is_overdue)) fail(410, 'ATTEMPT_EXPIRED', 'Время попытки истекло');
        await connection.execute('INSERT INTO responses (attempt_id, question_id, text_answer) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE text_answer = VALUES(text_answer)', [attemptId, questionId, hasTextAnswer ? body.textAnswer : null]);
        const [[response]] = await connection.execute('SELECT id FROM responses WHERE attempt_id = ? AND question_id = ?', [attemptId, questionId]);
        await connection.execute('DELETE FROM response_selections WHERE response_id = ?', [response.id]);
        if (hasAnswerIds && body.answerIds.length) {
          const values = body.answerIds.map((id) => [response.id, String(id)]);
          await connection.query('INSERT INTO response_selections (response_id, answer_id) VALUES ?', [values]);
        }
        return hasTextAnswer ? { questionId, answerIds: [], textAnswer: body.textAnswer } : { questionId, answerIds: body.answerIds.map(String), textAnswer: null };
      });
    } catch (error) {
      if (error.code === 'ATTEMPT_EXPIRED') {
        await finalizeAttempt(pool, catalogClient, attemptId, req.auth.userId);
        return fail(410, 'ATTEMPT_EXPIRED', 'Время попытки истекло');
      }
      throw error;
    }
    return res.json(saved);
  });

  app.post('/api/v1/attempts/:attemptId/submit', student, async (req, res) => {
    const { attemptId } = req.params;
    if (!ID_RE.test(attemptId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор попытки некорректен');
    return res.json(await finalizeAttempt(pool, catalogClient, attemptId, req.auth.userId));
  });

  app.use((error, _req, res, next) => {
    if (Number.isInteger(error?.status) && error?.code) return res.status(error.status).json({ code: error.code, message: error.message });
    return next(error);
  });

  return { finalizeAttempt: (id, userId) => finalizeAttempt(pool, catalogClient, id, userId) };
}

module.exports = { registerAssessmentRoutes, evaluateResponses, finalizeAttempt };

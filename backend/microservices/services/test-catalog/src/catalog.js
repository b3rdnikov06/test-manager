const ID_RE = /^[1-9][0-9]{0,19}$/;
const QUESTION_TYPES = new Set(['single', 'multiple', 'text']);
const DB_QUESTION_TYPE = { single: 'SINGLE', multiple: 'MULTIPLE', text: 'TEXT' };

class CatalogFailure extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const fail = (status, code, message, details) => { throw new CatalogFailure(status, code, message, details); };
const validId = (value) => typeof value === 'string' && ID_RE.test(value);
const validText = (value, max = 10000) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;

function toTest(row) {
  return {
    id: String(row.id),
    authorId: String(row.author_id),
    title: row.title,
    description: row.description ?? null,
    timeLimitMinutes: Number(row.time_limit_minutes),
    attemptsLimit: Number(row.attempts_limit),
    published: row.published_at !== null
  };
}

function toQuestion(question, includeCorrect = false) {
  return {
    id: String(question.id),
    text: question.text,
    type: String(question.type).toLowerCase(),
    orderIndex: Number(question.order_index),
    answers: question.answers.map(({ id, text, isCorrect }) => ({
      id: String(id),
      text,
      ...(includeCorrect && isCorrect !== undefined ? { correct: Boolean(isCorrect) } : {})
    }))
  };
}

function createCatalogRepository(pool, redis, config) {
  const cacheKey = (id) => `catalog:published-test:v1:${id}`;

  async function loadQuestions(testId, includeCorrect = false) {
    const [rows] = await pool.execute(
      `SELECT q.id, q.text, q.type, q.order_index,
              a.id AS answer_id, a.text AS answer_text, a.is_correct
         FROM questions q
         LEFT JOIN answers a ON a.question_id = q.id
        WHERE q.test_id = ?
        ORDER BY q.order_index, q.id, a.id`, [testId]
    );
    const questions = new Map();
    for (const row of rows) {
      let question = questions.get(String(row.id));
      if (!question) {
        question = {
          id: String(row.id),
          text: row.text,
          type: String(row.type).toLowerCase(),
          orderIndex: Number(row.order_index),
          answers: []
        };
        questions.set(String(row.id), question);
      }
      if (row.answer_id !== null) {
        const answer = { id: String(row.answer_id), text: row.answer_text };
        if (includeCorrect) answer.isCorrect = Boolean(row.is_correct);
        question.answers.push(answer);
      }
    }
    return [...questions.values()];
  }

  async function readTestRow(testId, publishedOnly = false) {
    const [rows] = await pool.execute(
      `SELECT id, author_id, title, description, time_limit_minutes, attempts_limit, published_at
         FROM tests WHERE id = ? ${publishedOnly ? 'AND published_at IS NOT NULL' : ''} LIMIT 1`, [testId]
    );
    return rows[0] || null;
  }

  async function getPublishedDetails(testId) {
    if (redis) {
      try {
        const cached = await redis.get(cacheKey(testId));
        if (cached) return JSON.parse(cached);
      } catch { /* Redis failure falls back to MySQL. */ }
    }
    const row = await readTestRow(testId, true);
    if (!row) return null;
    const details = { ...toTest(row), questions: (await loadQuestions(testId)).map(toQuestion) };
    if (redis) {
      try { await redis.set(cacheKey(testId), JSON.stringify(details), 'EX', config.publishedTestCacheTtlSeconds); }
      catch { /* A cache write must not fail the request. */ }
    }
    return details;
  }

  async function getGradingSnapshot(testId) {
    const row = await readTestRow(testId, true);
    if (!row) return null;
    const questions = await loadQuestions(testId, true);
    return {
      testId: String(row.id),
      timeLimitMinutes: Number(row.time_limit_minutes),
      teacherId: String(row.author_id),
      questions: questions.map((question) => ({
        questionId: question.id,
        type: question.type,
        correctAnswerIds: question.answers.filter((answer) => answer.isCorrect).map((answer) => answer.id),
        correctText: question.type === 'text' ? (question.answers.find((answer) => answer.isCorrect)?.text || '') : ''
      }))
    };
  }

  return {
    loadQuestions,
    readTestRow,
    getPublishedDetails,
    getGradingSnapshot,
    invalidate: async (testId) => {
      if (!redis) return;
      try { await redis.del(cacheKey(testId)); }
      catch { /* Cache invalidation failure is observable through TTL and does not expose internals. */ }
    }
  };
}

async function transaction(pool, operation) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

async function lockDraftTest(connection, testId, teacherId) {
  const [rows] = await connection.execute('SELECT id, author_id, published_at FROM tests WHERE id = ? FOR UPDATE', [testId]);
  const test = rows[0];
  if (!test) fail(404, 'NOT_FOUND', 'Тест не найден');
  if (String(test.author_id) !== String(teacherId)) fail(403, 'FORBIDDEN', 'Тест принадлежит другому преподавателю');
  if (test.published_at !== null) fail(409, 'TEST_PUBLISHED', 'Опубликованный тест нельзя изменить');
  return test;
}

function validateAnswerList(answers, allowEmpty = true) {
  if (!Array.isArray(answers) || (!allowEmpty && answers.length === 0) || answers.length > 10) return false;
  return answers.every((answer) => answer && validText(answer.text, 500)
    && (answer.correct === undefined || typeof answer.correct === 'boolean'));
}

function validatePublishStructure(questions) {
  if (questions.length === 0) return ['Добавьте хотя бы один вопрос'];
  const errors = [];
  for (const question of questions) {
    const correctCount = question.answers.filter((answer) => answer.isCorrect).length;
    if (question.type === 'single' && (question.answers.length < 2 || correctCount !== 1)) {
      errors.push(`Вопрос ${question.orderIndex + 1}: нужен минимум один правильный ответ и не менее двух вариантов`);
    } else if (question.type === 'multiple' && (question.answers.length < 2 || correctCount < 1 || correctCount >= question.answers.length)) {
      errors.push(`Вопрос ${question.orderIndex + 1}: для множественного выбора нужны правильные и неправильные варианты`);
    } else if (question.type === 'text' && (question.answers.length !== 1 || correctCount !== 1)) {
      errors.push(`Вопрос ${question.orderIndex + 1}: у текстового вопроса должен быть один эталонный ответ`);
    }
  }
  return errors;
}

function registerCatalogRoutes(app, { pool, redis, config, authenticate, requireRole }) {
  const repository = createCatalogRepository(pool, redis, config);
  const auth = authenticate();
  const teacher = [auth, requireRole('teacher')];

  app.get('/api/v1/tests', auth, async (req, res) => {
    const page = req.query.page === undefined ? 0 : Number(req.query.page);
    const size = req.query.size === undefined ? 20 : Number(req.query.size);
    if (!Number.isInteger(page) || page < 0 || !Number.isInteger(size) || size < 1 || size > 100) return fail(400, 'INVALID_REQUEST', 'Параметры страницы некорректны');
    const offset = page * size;
    const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM tests WHERE published_at IS NOT NULL');
    const [rows] = await pool.execute(
      `SELECT id, author_id, title, description, time_limit_minutes, attempts_limit, published_at
         FROM tests WHERE published_at IS NOT NULL ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`, [size, offset]
    );
    const total = Number(count.total);
    return res.json({ content: rows.map(toTest), page, size, totalElements: total, totalPages: Math.ceil(total / size) });
  });

  app.post('/api/v1/tests', ...teacher, async (req, res) => {
    const body = req.body || {};
    const attemptsLimit = body.attemptsLimit === undefined ? 1 : body.attemptsLimit;
    if (!validText(body.title, 200) || (body.description !== undefined && body.description !== null && typeof body.description !== 'string')
      || !Number.isInteger(body.timeLimitMinutes) || body.timeLimitMinutes < 5 || body.timeLimitMinutes > 30
      || !Number.isInteger(attemptsLimit) || attemptsLimit < 1 || attemptsLimit > 10) {
      return fail(400, 'INVALID_REQUEST', 'Проверьте название, время и лимит попыток теста');
    }
    const [result] = await pool.execute(
      'INSERT INTO tests (author_id, title, description, time_limit_minutes, attempts_limit) VALUES (?, ?, ?, ?, ?)',
      [req.auth.userId, body.title.trim(), body.description ?? null, body.timeLimitMinutes, attemptsLimit]
    );
    const row = await repository.readTestRow(String(result.insertId));
    return res.status(201).json(toTest(row));
  });

  app.get('/api/v1/tests/mine', ...teacher, async (req, res) => {
    const [rows] = await pool.execute(
      `SELECT id, author_id, title, description, time_limit_minutes, attempts_limit, published_at
         FROM tests WHERE author_id = ? ORDER BY created_at DESC, id DESC`, [req.auth.userId]
    );
    return res.json(rows.map(toTest));
  });

  app.get('/api/v1/tests/:testId', auth, async (req, res) => {
    const { testId } = req.params;
    if (!validId(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    const row = await repository.readTestRow(testId);
    if (!row) return fail(404, 'NOT_FOUND', 'Тест не найден');
    const isOwner = String(row.author_id) === String(req.auth.userId);
    if (row.published_at === null && !(req.auth.role === 'teacher' && isOwner)) return fail(404, 'NOT_FOUND', 'Тест не найден');
    if (row.published_at !== null) return res.json(await repository.getPublishedDetails(testId));
    const revealCorrect = req.auth.role === 'teacher' && isOwner;
    const questions = await repository.loadQuestions(testId, revealCorrect);
    return res.json({ ...toTest(row), questions: questions.map((question) => toQuestion(question, revealCorrect)) });
  });

  app.patch('/api/v1/tests/:testId', ...teacher, async (req, res) => {
    const { testId } = req.params;
    if (!validId(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    const body = req.body || {};
    const allowed = ['title', 'description', 'timeLimitMinutes'];
    const keys = Object.keys(body);
    if (!keys.length || keys.some((key) => !allowed.includes(key))) return fail(400, 'INVALID_REQUEST', 'Переданы пустые или неподдерживаемые поля');
    if (body.title !== undefined && !validText(body.title, 200)) return fail(400, 'INVALID_REQUEST', 'Название должно содержать от 1 до 200 символов');
    if (body.description !== undefined && body.description !== null && typeof body.description !== 'string') return fail(400, 'INVALID_REQUEST', 'Описание должно быть строкой или null');
    if (body.timeLimitMinutes !== undefined && (!Number.isInteger(body.timeLimitMinutes) || body.timeLimitMinutes < 5 || body.timeLimitMinutes > 30)) return fail(400, 'INVALID_REQUEST', 'Время теста должно быть от 5 до 30 минут');
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const sets = [];
      const values = [];
      if (body.title !== undefined) { sets.push('title = ?'); values.push(body.title.trim()); }
      if (body.description !== undefined) { sets.push('description = ?'); values.push(body.description); }
      if (body.timeLimitMinutes !== undefined) { sets.push('time_limit_minutes = ?'); values.push(body.timeLimitMinutes); }
      values.push(testId);
      await connection.execute(`UPDATE tests SET ${sets.join(', ')} WHERE id = ?`, values);
    });
    await repository.invalidate(testId);
    const row = await repository.readTestRow(testId);
    return res.json(toTest(row));
  });

  app.delete('/api/v1/tests/:testId', ...teacher, async (req, res) => {
    const { testId } = req.params;
    if (!validId(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      await connection.execute('DELETE FROM tests WHERE id = ?', [testId]);
    });
    await repository.invalidate(testId);
    return res.status(204).end();
  });

  app.post('/api/v1/tests/:testId/publish', ...teacher, async (req, res) => {
    const { testId } = req.params;
    if (!validId(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    await transaction(pool, async (connection) => {
      const [tests] = await connection.execute('SELECT id, author_id, published_at FROM tests WHERE id = ? FOR UPDATE', [testId]);
      const test = tests[0];
      if (!test) fail(404, 'NOT_FOUND', 'Тест не найден');
      if (String(test.author_id) !== String(req.auth.userId)) fail(403, 'FORBIDDEN', 'Тест принадлежит другому преподавателю');
      if (test.published_at !== null) fail(409, 'TEST_PUBLISHED', 'Тест уже опубликован');
      const [rows] = await connection.execute(
        `SELECT q.id, q.text, q.type, q.order_index,
                a.id AS answer_id, a.text AS answer_text, a.is_correct
           FROM questions q LEFT JOIN answers a ON a.question_id = q.id
          WHERE q.test_id = ? ORDER BY q.order_index, q.id, a.id FOR UPDATE`, [testId]
      );
      const questions = new Map();
      for (const row of rows) {
        let question = questions.get(String(row.id));
        if (!question) {
          question = { id: String(row.id), text: row.text, type: String(row.type).toLowerCase(), orderIndex: Number(row.order_index), answers: [] };
          questions.set(String(row.id), question);
        }
        if (row.answer_id !== null) question.answers.push({ id: String(row.answer_id), text: row.answer_text, isCorrect: Boolean(row.is_correct) });
      }
      const errors = validatePublishStructure([...questions.values()]);
      if (errors.length) fail(400, 'INVALID_TEST_STRUCTURE', 'Тест нельзя опубликовать: проверьте вопросы и правильные ответы', errors.map((message) => ({ message })));
      await connection.execute('UPDATE tests SET published_at = UTC_TIMESTAMP(6) WHERE id = ?', [testId]);
    });
    await repository.invalidate(testId);
    const published = await repository.getPublishedDetails(testId);
    return res.json({ id: published.id, authorId: published.authorId, title: published.title, description: published.description, timeLimitMinutes: published.timeLimitMinutes, attemptsLimit: published.attemptsLimit, published: published.published });
  });

  app.post('/api/v1/tests/:testId/questions', ...teacher, async (req, res) => {
    const { testId } = req.params;
    const body = req.body || {};
    if (!validId(testId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор теста некорректен');
    if (!validText(body.text) || !QUESTION_TYPES.has(body.type) || (body.orderIndex !== undefined && (!Number.isInteger(body.orderIndex) || body.orderIndex < 0))
      || !validateAnswerList(body.answers, true)) return fail(400, 'INVALID_REQUEST', 'Проверьте текст, тип, порядок и варианты ответа');
    const result = await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      let orderIndex = body.orderIndex;
      if (orderIndex === undefined) {
        const [[count]] = await connection.execute('SELECT COUNT(*) AS total FROM questions WHERE test_id = ?', [testId]);
        orderIndex = Number(count.total);
      }
      const [created] = await connection.execute('INSERT INTO questions (test_id, text, type, order_index) VALUES (?, ?, ?, ?)', [testId, body.text.trim(), DB_QUESTION_TYPE[body.type], orderIndex]);
      for (const answer of body.answers) {
        await connection.execute('INSERT INTO answers (question_id, text, is_correct) VALUES (?, ?, ?)', [created.insertId, answer.text.trim(), Boolean(answer.correct)]);
      }
      return String(created.insertId);
    });
    await repository.invalidate(testId);
    const questions = await repository.loadQuestions(testId, true);
    const question = questions.find((item) => item.id === result);
    return res.status(201).json(toQuestion(question, true));
  });

  app.patch('/api/v1/questions/:questionId', ...teacher, async (req, res) => {
    const { questionId } = req.params;
    const body = req.body || {};
    const allowed = ['text', 'orderIndex', 'answers'];
    const keys = Object.keys(body);
    if (!validId(questionId) || !keys.length || keys.some((key) => !allowed.includes(key))) return fail(400, 'INVALID_REQUEST', 'Запрос вопроса некорректен');
    if (body.text !== undefined && !validText(body.text)) return fail(400, 'INVALID_REQUEST', 'Текст вопроса не может быть пустым');
    if (body.orderIndex !== undefined && (!Number.isInteger(body.orderIndex) || body.orderIndex < 0)) return fail(400, 'INVALID_REQUEST', 'Порядок вопроса некорректен');
    if (body.answers !== undefined && !validateAnswerList(body.answers, true)) return fail(400, 'INVALID_REQUEST', 'Список вариантов ответа некорректен');
    const [found] = await pool.execute('SELECT test_id FROM questions WHERE id = ?', [questionId]);
    if (!found[0]) return fail(404, 'NOT_FOUND', 'Вопрос не найден');
    const testId = String(found[0].test_id);
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const [questionRows] = await connection.execute('SELECT id FROM questions WHERE id = ? AND test_id = ? FOR UPDATE', [questionId, testId]);
      if (!questionRows[0]) fail(404, 'NOT_FOUND', 'Вопрос не найден');
      const sets = [];
      const values = [];
      if (body.text !== undefined) { sets.push('text = ?'); values.push(body.text.trim()); }
      if (body.orderIndex !== undefined) { sets.push('order_index = ?'); values.push(body.orderIndex); }
      if (sets.length) { values.push(questionId); await connection.execute(`UPDATE questions SET ${sets.join(', ')} WHERE id = ?`, values); }
      if (body.answers !== undefined) {
        await connection.execute('DELETE FROM answers WHERE question_id = ?', [questionId]);
        for (const answer of body.answers) await connection.execute('INSERT INTO answers (question_id, text, is_correct) VALUES (?, ?, ?)', [questionId, answer.text.trim(), Boolean(answer.correct)]);
      }
    });
    await repository.invalidate(testId);
    const questions = await repository.loadQuestions(testId, true);
    return res.json(toQuestion(questions.find((item) => item.id === questionId), true));
  });

  app.delete('/api/v1/questions/:questionId', ...teacher, async (req, res) => {
    const { questionId } = req.params;
    if (!validId(questionId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор вопроса некорректен');
    const [found] = await pool.execute('SELECT test_id FROM questions WHERE id = ?', [questionId]);
    if (!found[0]) return fail(404, 'NOT_FOUND', 'Вопрос не найден');
    const testId = String(found[0].test_id);
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const [deleted] = await connection.execute('DELETE FROM questions WHERE id = ? AND test_id = ?', [questionId, testId]);
      if (!deleted.affectedRows) fail(404, 'NOT_FOUND', 'Вопрос не найден');
    });
    await repository.invalidate(testId);
    return res.status(204).end();
  });

  app.post('/api/v1/questions/:questionId/answers', ...teacher, async (req, res) => {
    const { questionId } = req.params;
    const body = req.body || {};
    if (!validId(questionId) || !validText(body.text, 500) || (body.correct !== undefined && typeof body.correct !== 'boolean')) return fail(400, 'INVALID_REQUEST', 'Проверьте текст и признак правильного ответа');
    const [found] = await pool.execute('SELECT test_id FROM questions WHERE id = ?', [questionId]);
    if (!found[0]) return fail(404, 'NOT_FOUND', 'Вопрос не найден');
    const testId = String(found[0].test_id);
    const answer = await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const [questionRows] = await connection.execute('SELECT id FROM questions WHERE id = ? FOR UPDATE', [questionId]);
      if (!questionRows[0]) fail(404, 'NOT_FOUND', 'Вопрос не найден');
      const [countRows] = await connection.execute('SELECT COUNT(*) AS total FROM answers WHERE question_id = ?', [questionId]);
      if (Number(countRows[0].total) >= 10) fail(409, 'ANSWER_LIMIT_REACHED', 'В одном вопросе может быть не более 10 вариантов');
      const [created] = await connection.execute('INSERT INTO answers (question_id, text, is_correct) VALUES (?, ?, ?)', [questionId, body.text.trim(), Boolean(body.correct)]);
      return { id: String(created.insertId), text: body.text.trim(), correct: Boolean(body.correct) };
    });
    await repository.invalidate(testId);
    return res.status(201).json(answer);
  });

  app.patch('/api/v1/answers/:answerId', ...teacher, async (req, res) => {
    const { answerId } = req.params;
    const body = req.body || {};
    if (!validId(answerId) || !validText(body.text, 500) || (body.correct !== undefined && typeof body.correct !== 'boolean')) return fail(400, 'INVALID_REQUEST', 'Проверьте текст и признак правильного ответа');
    const [found] = await pool.execute('SELECT q.test_id, a.question_id FROM answers a JOIN questions q ON q.id = a.question_id WHERE a.id = ?', [answerId]);
    if (!found[0]) return fail(404, 'NOT_FOUND', 'Вариант ответа не найден');
    const testId = String(found[0].test_id);
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const [rows] = await connection.execute('SELECT id FROM answers WHERE id = ? FOR UPDATE', [answerId]);
      if (!rows[0]) fail(404, 'NOT_FOUND', 'Вариант ответа не найден');
      if (body.correct === undefined) await connection.execute('UPDATE answers SET text = ? WHERE id = ?', [body.text.trim(), answerId]);
      else await connection.execute('UPDATE answers SET text = ?, is_correct = ? WHERE id = ?', [body.text.trim(), body.correct, answerId]);
    });
    await repository.invalidate(testId);
    const [rows] = await pool.execute('SELECT id, text FROM answers WHERE id = ?', [answerId]);
    return res.json({ id: String(rows[0].id), text: rows[0].text });
  });

  app.delete('/api/v1/answers/:answerId', ...teacher, async (req, res) => {
    const { answerId } = req.params;
    if (!validId(answerId)) return fail(400, 'INVALID_REQUEST', 'Идентификатор варианта ответа некорректен');
    const [found] = await pool.execute('SELECT q.test_id FROM answers a JOIN questions q ON q.id = a.question_id WHERE a.id = ?', [answerId]);
    if (!found[0]) return fail(404, 'NOT_FOUND', 'Вариант ответа не найден');
    const testId = String(found[0].test_id);
    await transaction(pool, async (connection) => {
      await lockDraftTest(connection, testId, req.auth.userId);
      const [deleted] = await connection.execute('DELETE FROM answers WHERE id = ?', [answerId]);
      if (!deleted.affectedRows) fail(404, 'NOT_FOUND', 'Вариант ответа не найден');
    });
    await repository.invalidate(testId);
    return res.status(204).end();
  });

  app.use((error, _req, res, next) => {
    if (error instanceof CatalogFailure) {
      return res.status(error.status).json({ code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) });
    }
    if (error?.code === 'ER_DUP_ENTRY') return res.status(409).json({ code: 'CONFLICT', message: 'Такой порядок вопросов уже используется' });
    return next(error);
  });

  return repository;
}

module.exports = { createCatalogRepository, registerCatalogRoutes };

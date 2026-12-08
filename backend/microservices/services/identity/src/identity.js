const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const allowedRoles = new Set(['student', 'teacher']);
const apiError = (res, status, code, message) => res.status(status).json({ code, message });
const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';
const isPasswordValid = (value) => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value, 'utf8') <= 72;
const toProfile = (row) => ({
  id: String(row.id),
  firstName: row.first_name,
  lastName: row.last_name,
  email: row.email,
  role: String(row.role).toLowerCase(),
  avatar: row.avatar_url ?? null
});

function makeAccessToken(user, config) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    iss: config.jwt.issuer,
    aud: config.jwt.audience,
    sub: String(user.id),
    role: String(user.role).toLowerCase(),
    tokenVersion: Number(user.token_version),
    iat: now,
    exp: now + config.jwt.accessTtlSeconds,
    jti: crypto.randomUUID()
  })).toString('base64url');
  const unsigned = `${header}.${payload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), config.jwt.privateKey).toString('base64url');
  return `${unsigned}.${signature}`;
}

const hashRefreshToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const hashResetCode = (code) => crypto.createHash('sha256').update(code).digest('hex');
const createRefreshToken = () => crypto.randomBytes(48).toString('base64url');

async function createTokenPair(connection, user, config, familyId = crypto.randomUUID()) {
  const refreshToken = createRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + config.jwt.refreshTtlDays * 86400 * 1000);
  await connection.execute(
    'INSERT INTO refresh_tokens (user_id, token_hash, token_family_id, expires_at) VALUES (?, ?, ?, ?)',
    [user.id, tokenHash, familyId, expiresAt]
  );
  return {
    accessToken: makeAccessToken(user, config),
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: config.jwt.accessTtlSeconds
  };
}

function registerIdentityRoutes(app, { pool, config, authenticate, requireRole }) {
  const auth = authenticate();

  app.post('/api/v1/auth/register', async (req, res) => {
    const body = req.body || {};
    const email = normalizeEmail(body.email);
    const { password, firstName, lastName } = body;
    const role = typeof body.role === 'string' ? body.role.toLowerCase() : '';
    if (!EMAIL_RE.test(email) || email.length > 254 || !isPasswordValid(password)
      || typeof firstName !== 'string' || !firstName.trim() || firstName.trim().length > 100
      || typeof lastName !== 'string' || !lastName.trim() || lastName.trim().length > 100
      || !allowedRoles.has(role)) {
      return apiError(res, 400, 'INVALID_REQUEST', 'Проверьте email, пароль, имя, фамилию и роль');
    }
    if (role === 'teacher' && (!config.jwt.teacherInviteCode || body.teacherInviteCode !== config.jwt.teacherInviteCode)) {
      return apiError(res, 403, 'FORBIDDEN', 'Для регистрации преподавателя нужен действительный код приглашения');
    }
    const passwordHash = await bcrypt.hash(password, config.jwt.bcryptRounds);
    try {
      const [result] = await pool.execute(
        'INSERT INTO users (first_name, last_name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
        [firstName.trim(), lastName.trim(), email, passwordHash, role.toUpperCase()]
      );
      const [rows] = await pool.execute('SELECT id, first_name, last_name, email, role, avatar_url FROM users WHERE id = ?', [result.insertId]);
      return res.status(201).json(toProfile(rows[0]));
    } catch (error) {
      if (error?.code === 'ER_DUP_ENTRY') return apiError(res, 409, 'EMAIL_ALREADY_REGISTERED', 'Этот email уже зарегистрирован');
      throw error;
    }
  });

  app.post('/api/v1/auth/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!EMAIL_RE.test(email) || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
      return apiError(res, 400, 'INVALID_REQUEST', 'Проверьте email и пароль');
    }
    const [rows] = await pool.execute('SELECT id, email, password_hash, role, token_version FROM users WHERE email = ? LIMIT 1', [email]);
    const user = rows[0];
    const matches = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!matches) return apiError(res, 401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const tokens = await createTokenPair(connection, user, config);
      await connection.commit();
      return res.status(200).json(tokens);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
  });

  app.post('/api/v1/auth/refresh', async (req, res) => {
    const presented = req.body?.refreshToken;
    if (typeof presented !== 'string' || presented.length < 32 || presented.length > 256) {
      return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Refresh-токен недействителен или истёк');
    }
    const oldHash = hashRefreshToken(presented);
    const connection = await pool.getConnection();
    let tokens;
    let invalid = false;
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        `SELECT rt.id AS refresh_id, rt.user_id, rt.token_family_id, rt.expires_at, rt.revoked_at,
                u.id AS account_id, u.role, u.token_version
           FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
          WHERE rt.token_hash = ? FOR UPDATE`, [oldHash]
      );
      const row = rows[0];
      if (!row) {
        invalid = true;
      } else if (row.revoked_at) {
        await connection.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP(6)) WHERE user_id = ? AND token_family_id = ?', [row.user_id, row.token_family_id]);
        invalid = true;
      } else if (new Date(row.expires_at).getTime() <= Date.now()) {
        invalid = true;
      } else {
        const [userRows] = await connection.execute('SELECT id, role, token_version FROM users WHERE id = ? FOR UPDATE', [row.user_id]);
        const user = userRows[0];
        if (!user) {
          invalid = true;
        } else {
          const nextToken = createRefreshToken();
          const nextHash = hashRefreshToken(nextToken);
          const nextExpiresAt = new Date(Date.now() + config.jwt.refreshTtlDays * 86400 * 1000);
          await connection.execute('UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP(6), replaced_by_token_hash = ? WHERE id = ?', [nextHash, row.refresh_id]);
          await connection.execute('INSERT INTO refresh_tokens (user_id, token_hash, token_family_id, expires_at) VALUES (?, ?, ?, ?)', [user.id, nextHash, row.token_family_id, nextExpiresAt]);
          tokens = { accessToken: makeAccessToken(user, config), refreshToken: nextToken, tokenType: 'Bearer', expiresIn: config.jwt.accessTtlSeconds };
        }
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
    if (invalid) return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Refresh-токен недействителен или истёк');
    return res.status(200).json(tokens);
  });

  app.post('/api/v1/auth/logout', auth, async (req, res) => {
    const presented = req.body?.refreshToken;
    if (typeof presented !== 'string' || presented.length < 32 || presented.length > 256) return apiError(res, 400, 'INVALID_REQUEST', 'Нужен refresh-токен текущей сессии');
    if (typeof presented === 'string') {
      const [rows] = await pool.execute('SELECT token_family_id FROM refresh_tokens WHERE user_id = ? AND token_hash = ? LIMIT 1', [req.auth.userId, hashRefreshToken(presented)]);
      if (rows[0]) await pool.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP(6)) WHERE user_id = ? AND token_family_id = ?', [req.auth.userId, rows[0].token_family_id]);
    }
    return res.status(204).end();
  });

  app.post('/api/v1/auth/password-reset/request', async (req, res) => {
    if (!config.passwordReset.stubEnabled) return apiError(res, 501, 'NOT_CONFIGURED', 'Восстановление пароля не настроено');
    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_RE.test(email) || email.length > 254) return apiError(res, 400, 'INVALID_REQUEST', 'Укажите корректный email');
    const [users] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (users[0]) {
      await pool.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [users[0].id]);
      await pool.execute(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [users[0].id, hashResetCode(config.passwordReset.fixedCode), new Date(Date.now() + 10 * 60 * 1000)]
      );
    }
    return res.status(202).json({ message: 'Локальная заглушка: для подтверждения используйте код 55555' });
  });

  app.post('/api/v1/auth/password-reset/confirm', async (req, res) => {
    if (!config.passwordReset.stubEnabled) return apiError(res, 501, 'NOT_CONFIGURED', 'Восстановление пароля не настроено');
    const email = normalizeEmail(req.body?.email);
    const { code, newPassword } = req.body || {};
    if (!EMAIL_RE.test(email) || email.length > 254 || typeof code !== 'string' || code.length !== 5 || !isPasswordValid(newPassword)) {
      return apiError(res, 400, 'INVALID_REQUEST', 'Проверьте email, пятизначный код и новый пароль');
    }
    if (code !== config.passwordReset.fixedCode) return apiError(res, 401, 'INVALID_RESET_CODE', 'Код сброса недействителен или истёк');
    const connection = await pool.getConnection();
    let invalid = false;
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        `SELECT pr.id AS reset_id, pr.user_id, pr.expires_at, pr.used_at
           FROM password_reset_tokens pr JOIN users u ON u.id = pr.user_id
          WHERE u.email = ? AND pr.token_hash = ? FOR UPDATE`,
        [email, hashResetCode(code)]
      );
      const reset = rows[0];
      if (!reset || reset.used_at || new Date(reset.expires_at).getTime() <= Date.now()) {
        invalid = true;
      } else {
        const passwordHash = await bcrypt.hash(newPassword, config.jwt.bcryptRounds);
        await connection.execute('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, reset.user_id]);
        await connection.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP(6)) WHERE user_id = ?', [reset.user_id]);
        await connection.execute('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP(6) WHERE id = ?', [reset.reset_id]);
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
    if (invalid) return apiError(res, 401, 'INVALID_RESET_CODE', 'Код сброса недействителен или истёк');
    return res.status(204).end();
  });

  app.get('/api/v1/users/me', auth, async (req, res) => {
    const [rows] = await pool.execute('SELECT id, first_name, last_name, email, role, avatar_url FROM users WHERE id = ? LIMIT 1', [req.auth.userId]);
    if (!rows[0]) return apiError(res, 401, 'UNAUTHORIZED', 'Учётная запись недоступна');
    return res.json(toProfile(rows[0]));
  });

  app.patch('/api/v1/users/me', auth, async (req, res) => {
    const body = req.body || {};
    const allowed = ['firstName', 'lastName', 'avatar'];
    const keys = Object.keys(body);
    if (!keys.length || keys.some((key) => !allowed.includes(key))) return apiError(res, 400, 'INVALID_REQUEST', 'Переданы пустые или неподдерживаемые поля');
    if (body.firstName !== undefined && (typeof body.firstName !== 'string' || !body.firstName.trim() || body.firstName.trim().length > 100)) return apiError(res, 400, 'INVALID_REQUEST', 'Имя должно содержать от 1 до 100 символов');
    if (body.lastName !== undefined && (typeof body.lastName !== 'string' || !body.lastName.trim() || body.lastName.trim().length > 100)) return apiError(res, 400, 'INVALID_REQUEST', 'Фамилия должна содержать от 1 до 100 символов');
    if (body.avatar !== undefined && body.avatar !== null && (typeof body.avatar !== 'string' || body.avatar.length > 2048)) return apiError(res, 400, 'INVALID_REQUEST', 'Ссылка на аватар некорректна');
    const fields = [];
    const values = [];
    if (body.firstName !== undefined) { fields.push('first_name = ?'); values.push(body.firstName.trim()); }
    if (body.lastName !== undefined) { fields.push('last_name = ?'); values.push(body.lastName.trim()); }
    if (body.avatar !== undefined) { fields.push('avatar_url = ?'); values.push(body.avatar); }
    values.push(req.auth.userId);
    await pool.execute(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);
    const [rows] = await pool.execute('SELECT id, first_name, last_name, email, role, avatar_url FROM users WHERE id = ? LIMIT 1', [req.auth.userId]);
    if (!rows[0]) return apiError(res, 401, 'UNAUTHORIZED', 'Учётная запись недоступна');
    return res.json(toProfile(rows[0]));
  });

  app.put('/api/v1/users/me/password', auth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72 || !isPasswordValid(newPassword)) return apiError(res, 400, 'INVALID_REQUEST', 'Пароли должны содержать не менее 8 символов и не более 72 байт');
    const connection = await pool.getConnection();
    let invalidCredentials = false;
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute('SELECT id, password_hash FROM users WHERE id = ? FOR UPDATE', [req.auth.userId]);
      const user = rows[0];
      if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        invalidCredentials = true;
      } else {
        const newHash = await bcrypt.hash(newPassword, config.jwt.bcryptRounds);
        await connection.execute('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [newHash, req.auth.userId]);
        await connection.execute('UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, UTC_TIMESTAMP(6)) WHERE user_id = ?', [req.auth.userId]);
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
    if (invalidCredentials) return apiError(res, 401, 'INVALID_CREDENTIALS', 'Текущий пароль неверен');
    return res.status(204).end();
  });

  app.get('/api/v1/users/students', auth, requireRole('teacher'), async (_req, res) => {
    const [rows] = await pool.execute('SELECT id, first_name, last_name, email, role, avatar_url FROM users WHERE role = \'STUDENT\' ORDER BY id');
    return res.json(rows.map(toProfile));
  });
}

module.exports = { registerIdentityRoutes };

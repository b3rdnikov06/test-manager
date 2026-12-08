const jwt = require('node:crypto');

function unauthorized(res) {
  return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Требуется действительный токен доступа' });
}

function authenticate(config) {
  return (req, res, next) => {
    const match = /^Bearer\s+([^\s]+)$/i.exec(req.get('authorization') || '');
    if (!match) return unauthorized(res);
    try {
      const [encodedHeader, encodedPayload, encodedSignature, extra] = match[1].split('.');
      if (!encodedHeader || !encodedPayload || !encodedSignature || extra !== undefined) return unauthorized(res);
      const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
      const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
      if (header.alg !== 'RS256' || typeof claims.sub !== 'string' || !claims.sub || !['student', 'teacher'].includes(claims.role)) return unauthorized(res);
      const verifier = jwt.createVerify('RSA-SHA256');
      verifier.update(`${encodedHeader}.${encodedPayload}`);
      verifier.end();
      const validSignature = verifier.verify(config.jwt.publicKey, Buffer.from(encodedSignature, 'base64url'));
      const now = Math.floor(Date.now() / 1000);
      const validTime = Number.isFinite(claims.exp) && claims.exp > now && (!claims.nbf || claims.nbf <= now);
      if (!validSignature || !validTime || claims.iss !== config.jwt.issuer || claims.aud !== config.jwt.audience) return unauthorized(res);
      req.auth = { userId: claims.sub, role: claims.role, tokenVersion: claims.tokenVersion, tokenId: claims.jti };
      return next();
    } catch {
      return unauthorized(res);
    }
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) return unauthorized(res);
    if (!roles.includes(req.auth.role)) return res.status(403).json({ code: 'FORBIDDEN', message: 'Недостаточно прав для выполнения операции' });
    return next();
  };
}

module.exports = { authenticate, requireRole };

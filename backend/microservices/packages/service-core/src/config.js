const crypto = require('node:crypto');

const required = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') throw new Error(`Missing required configuration: ${name}`);
  return value;
};

function readConfig() {
  const decodeKey = (name) => {
    const encoded = required(name);
    try { return Buffer.from(encoded, 'base64').toString('utf8'); }
    catch { throw new Error(`Invalid configuration: ${name}`); }
  };
  const publicKeyPem = decodeKey('JWT_PUBLIC_KEY_BASE64');
  let publicKey;
  let privateKey;
  try {
    publicKey = crypto.createPublicKey(publicKeyPem);
    if (process.env.SERVICE_NAME === 'identity-service') {
      privateKey = crypto.createPrivateKey(decodeKey('JWT_PRIVATE_KEY_BASE64'));
      const derived = crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
      const configured = publicKey.export({ format: 'der', type: 'spki' });
      if (!derived.equals(configured)) throw new Error('key pair mismatch');
    }
  } catch {
    throw new Error('Invalid JWT key configuration');
  }
  return {
    serviceName: required('SERVICE_NAME'),
    port: Number(process.env.PORT || 3000),
    jwt: {
      publicKey,
      ...(privateKey ? { privateKey } : {}),
      issuer: process.env.JWT_ISSUER || 'test-manager-identity',
      audience: process.env.JWT_AUDIENCE || 'test-manager-api',
      accessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS || 900),
      refreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 30),
      bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
      teacherInviteCode: process.env.TEACHER_INVITE_CODE || ''
    },
    passwordReset: {
      stubEnabled: process.env.PASSWORD_RESET_STUB_ENABLED === 'true',
      fixedCode: process.env.PASSWORD_RESET_STUB_CODE || '55555'
    },
    mysql: {
      host: process.env.MYSQL_HOST || 'mysql',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: required('MYSQL_USER'),
      password: required('MYSQL_PASSWORD'),
      database: required('MYSQL_DATABASE'),
      timezone: 'Z',
      supportBigNumbers: true,
      bigNumberStrings: true,
      connectionLimit: Number(process.env.MYSQL_CONNECTION_LIMIT || 10),
      connectTimeout: 3000,
      ...(process.env.MYSQL_SSL === 'true' ? {
        ssl: { rejectUnauthorized: process.env.MYSQL_SSL_VERIFY !== 'false' }
      } : {})
    },
    redis: process.env.REDIS_ENABLED === 'true' ? {
      host: process.env.REDIS_HOST || 'redis',
      port: Number(process.env.REDIS_PORT || 6379),
      password: required('REDIS_PASSWORD'),
      connectTimeout: 1500
    } : null,
    catalogGrpc: ['test-catalog-service', 'assessment-service'].includes(process.env.SERVICE_NAME) ? {
      target: process.env.SERVICE_NAME === 'assessment-service' ? required('CATALOG_GRPC_TARGET') : null,
      sharedSecret: required('CATALOG_GRPC_SHARED_SECRET'),
      port: Number(process.env.CATALOG_GRPC_PORT || 50051)
    } : null,
    publishedTestCacheTtlSeconds: Number(process.env.PUBLISHED_TEST_CACHE_TTL_SECONDS || 300),
    kafka: process.env.KAFKA_ENABLED === 'true' ? {
      brokers: (process.env.KAFKA_BROKERS || 'kafka:9092').split(',').map((item) => item.trim()),
      clientId: `${process.env.SERVICE_NAME}-healthcheck`
    } : null,
    otelEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://otel-collector:4317'
  };
}

module.exports = { readConfig };

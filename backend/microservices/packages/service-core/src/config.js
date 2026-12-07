const required = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') throw new Error(`Missing required configuration: ${name}`);
  return value;
};

function readConfig() {
  return {
    serviceName: required('SERVICE_NAME'),
    port: Number(process.env.PORT || 3000),
    mysql: {
      host: process.env.MYSQL_HOST || 'mysql',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: required('MYSQL_USER'),
      password: required('MYSQL_PASSWORD'),
      database: required('MYSQL_DATABASE'),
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
    kafka: process.env.KAFKA_ENABLED === 'true' ? {
      brokers: (process.env.KAFKA_BROKERS || 'kafka:9092').split(',').map((item) => item.trim()),
      clientId: `${process.env.SERVICE_NAME}-healthcheck`
    } : null,
    otelEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://otel-collector:4317'
  };
}

module.exports = { readConfig };

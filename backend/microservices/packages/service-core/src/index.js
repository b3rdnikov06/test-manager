const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const Redis = require('ioredis');
const net = require('node:net');
const { logs, SeverityNumber } = require('@opentelemetry/api');
const { createHealthRouter } = require('./health');
const { authenticate, requireRole } = require('./security');

function probeKafkaBroker(broker) {
  return new Promise((resolve, reject) => {
    let endpoint;
    try { endpoint = new URL(`tcp://${broker}`); } catch { reject(new Error('invalid broker address')); return; }
    const socket = net.createConnection({ host: endpoint.hostname, port: Number(endpoint.port || 9092) });
    const finish = (error) => {
      socket.destroy();
      if (error) reject(error); else resolve();
    };
    socket.setTimeout(1500, () => finish(new Error('broker timeout')));
    socket.once('connect', () => finish());
    socket.once('error', finish);
  });
}

function createService(config, configureApp) {
  const pool = mysql.createPool(config.mysql);
  const redis = config.redis ? new Redis({ ...config.redis, lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false }) : null;
  const checkKafka = config.kafka ? async () => {
    const probes = await Promise.allSettled(config.kafka.brokers.map(probeKafkaBroker));
    if (!probes.some((probe) => probe.status === 'fulfilled')) throw new Error('broker unavailable');
  } : null;

  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173', credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/health', createHealthRouter({ config, pool, redis, checkKafka }));
  if (config.serviceName !== 'identity-service') app.use('/api/v1', authenticate(config));
  if (configureApp) configureApp(app, { pool, redis, config, authenticate: () => authenticate(config), requireRole });
  else app.get('/api/v1', (req, res) => res.json({ service: config.serviceName, status: 'scaffold', userId: req.auth?.userId, role: req.auth?.role }));
  app.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Маршрут не найден' }));
  app.use((error, _req, res, _next) => {
    logs.getLogger(config.serviceName).emit({
      severityNumber: SeverityNumber.ERROR,
      severityText: 'ERROR',
      body: 'request_failed',
      attributes: { service: config.serviceName }
    });
    const malformed = error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large';
    res.status(malformed ? 400 : 500).json({ code: malformed ? 'INVALID_REQUEST' : 'INTERNAL_ERROR', message: malformed ? 'Некорректное тело запроса' : 'Внутренняя ошибка сервиса' });
  });

  async function close() {
    if (redis) await redis.quit().catch(() => {});
    await pool.end();
  }
  return { app, close, pool, redis };
}

module.exports = { createService, authenticate, requireRole };

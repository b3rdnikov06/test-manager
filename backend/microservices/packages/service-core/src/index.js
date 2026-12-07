const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const Redis = require('ioredis');
const net = require('node:net');
const { logs, SeverityNumber } = require('@opentelemetry/api');
const { createHealthRouter } = require('./health');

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

function createService(config) {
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
  app.get('/api/v1', (_req, res) => res.json({ service: config.serviceName, status: 'scaffold' }));
  app.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND', message: 'Маршрут не найден' }));
  app.use((error, _req, res, _next) => {
    logs.getLogger(config.serviceName).emit({
      severityNumber: SeverityNumber.ERROR,
      severityText: 'ERROR',
      body: 'request_failed',
      attributes: { service: config.serviceName }
    });
    res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервиса' });
  });

  async function close() {
    if (redis) await redis.quit().catch(() => {});
    await pool.end();
  }
  return { app, close };
}

module.exports = { createService };

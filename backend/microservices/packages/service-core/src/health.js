const express = require('express');

function createHealthRouter({ config, pool, redis, checkKafka }) {
  const router = express.Router();
  const checkWithTimeout = async (check) => {
    let timer;
    try {
      await Promise.race([
        check(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 2500); })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  router.get('/live', (_req, res) => res.status(200).json({ status: 'alive', service: config.serviceName }));
  router.get('/ready', async (_req, res) => {
    const dependencies = {};
    const checks = [
      ['mysql', async () => { await pool.query('SELECT 1'); }]
    ];
    if (redis) checks.push(['redis', async () => { await redis.ping(); }]);
    if (checkKafka) checks.push(['kafka', checkKafka]);

    await Promise.all(checks.map(async ([name, check]) => {
      try {
        await checkWithTimeout(check);
        dependencies[name] = 'up';
      } catch {
        dependencies[name] = 'down';
      }
    }));
    const ready = Object.values(dependencies).every((state) => state === 'up');
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', service: config.serviceName, dependencies });
  });
  return router;
}

module.exports = { createHealthRouter };

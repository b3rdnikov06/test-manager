const { Kafka, logLevel } = require('kafkajs');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startOutboxPublisher(pool, brokers) {
  const kafka = new Kafka({ clientId: 'assessment-outbox', brokers, logLevel: logLevel.WARN });
  const producer = kafka.producer({ idempotent: true, retry: { retries: 8 } });
  let stopping = false;
  let connected = false;

  const loop = (async () => {
    while (!stopping) {
      try {
        if (!connected) {
          await producer.connect();
          connected = true;
        }
        const [rows] = await pool.execute(
          `SELECT event_id, aggregate_id, payload FROM outbox_events
            WHERE event_type = 'attempt.completed' AND published_at IS NULL
            ORDER BY created_at, event_id LIMIT 50`
        );
        for (const row of rows) {
          if (stopping) break;
          const payload = typeof row.payload === 'string' ? row.payload : JSON.stringify(row.payload);
          await producer.send({
            topic: 'attempt.completed',
            messages: [{ key: String(row.aggregate_id), value: payload, headers: { eventId: String(row.event_id) } }]
          });
          await pool.execute('UPDATE outbox_events SET published_at = UTC_TIMESTAMP(6) WHERE event_id = ? AND published_at IS NULL', [row.event_id]);
        }
      } catch (error) {
        console.error(JSON.stringify({ level: 'warn', service: 'assessment-service', message: 'outbox_publish_retry', errorType: error?.name || 'Error' }));
        if (connected) await producer.disconnect().catch(() => {});
        connected = false;
      }
      if (!stopping) await sleep(750);
    }
    if (connected) await producer.disconnect().catch(() => {});
  })();

  return { stop: async () => { stopping = true; await loop; } };
}

function startExpiryWorker(pool, finalizeAttempt) {
  let stopping = false;
  const loop = (async () => {
    while (!stopping) {
      try {
        const [attempts] = await pool.execute(
          `SELECT id, user_id FROM attempts
            WHERE status = 'IN_PROGRESS' AND deadline_at <= UTC_TIMESTAMP(6)
            ORDER BY deadline_at LIMIT 25`
        );
        for (const attempt of attempts) {
          if (stopping) break;
          try { await finalizeAttempt(String(attempt.id), String(attempt.user_id)); }
          catch (error) {
            console.error(JSON.stringify({ level: 'warn', service: 'assessment-service', message: 'attempt_expiry_retry', errorType: error?.name || 'Error' }));
          }
        }
      } catch (error) {
        console.error(JSON.stringify({ level: 'warn', service: 'assessment-service', message: 'attempt_expiry_scan_retry', errorType: error?.name || 'Error' }));
      }
      if (!stopping) await sleep(5000);
    }
  })();
  return { stop: async () => { stopping = true; await loop; } };
}

function startAssessmentWorkers(pool, config, finalizeAttempt) {
  const publisher = startOutboxPublisher(pool, config.kafka.brokers);
  const expiry = startExpiryWorker(pool, finalizeAttempt);
  return {
    stop: async () => { await Promise.all([publisher.stop(), expiry.stop()]); }
  };
}

module.exports = { startOutboxPublisher, startExpiryWorker, startAssessmentWorkers };

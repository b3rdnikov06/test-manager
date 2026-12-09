const { Kafka, logLevel } = require('kafkajs');
const { processCompletedEvent } = require('./results');

async function startResultsConsumer(pool, brokers) {
  const kafka = new Kafka({ clientId: 'results-analytics', brokers, logLevel: logLevel.WARN });
  const consumer = kafka.consumer({ groupId: 'results-analytics-v1', retry: { retries: 8 } });
  const admin = kafka.admin();
  await admin.connect();
  try {
    const topics = await admin.listTopics();
    if (!topics.includes('attempt.completed')) {
      await admin.createTopics({
        timeout: 10000,
        waitForLeaders: true,
        topics: [{ topic: 'attempt.completed', numPartitions: 1, replicationFactor: 1 }]
      });
    }
  } finally {
    await admin.disconnect();
  }
  await consumer.connect();
  await consumer.subscribe({ topic: 'attempt.completed', fromBeginning: true });
  await consumer.run({
    autoCommit: true,
    eachMessage: async ({ message, partition }) => {
      try {
        if (!message.value) throw Object.assign(new Error('Empty event payload'), { code: 'INVALID_EVENT' });
        const event = JSON.parse(message.value.toString('utf8'));
        const outcome = await processCompletedEvent(pool, event);
        if (outcome.duplicate) {
          console.log(JSON.stringify({ level: 'info', service: 'results-service', message: 'completion_event_deduplicated', reason: outcome.reason }));
        }
      } catch (error) {
        console.error(JSON.stringify({ level: 'error', service: 'results-service', message: 'completion_event_processing_failed', partition, offset: String(message.offset), errorCode: error?.code || 'PROCESSING_ERROR' }));
        throw error;
      }
    }
  });
  let stopping = false;
  return {
    stop: async () => {
      if (stopping) return;
      stopping = true;
      await consumer.stop();
      await consumer.disconnect();
    }
  };
}

module.exports = { startResultsConsumer };

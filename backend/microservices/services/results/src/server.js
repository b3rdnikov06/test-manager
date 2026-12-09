const { runService } = require('@test-manager/service-core/src/run');
const { registerResultsRoutes } = require('./results');
const { startResultsConsumer } = require('./kafka-consumer');

runService({
  configureApp: (app, dependencies) => registerResultsRoutes(app, dependencies),
  start: ({ pool, config }) => startResultsConsumer(pool, config.kafka.brokers),
  stop: (consumer) => consumer?.stop()
});

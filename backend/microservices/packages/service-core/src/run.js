const { logs, SeverityNumber } = require('@opentelemetry/api');
const { readConfig } = require('./config');
const { createService } = require('./index');
const { startTelemetry } = require('./telemetry');

async function runService(options = {}) {
  let stopTelemetry;
  let extension;
  let service;
  try {
    const config = readConfig();
    stopTelemetry = await startTelemetry(config.serviceName, config.otelEndpoint);
    service = createService(config, options.configureApp);
    extension = await options.start?.({ config, pool: service.pool, redis: service.redis });
    const server = service.app.listen(config.port, '0.0.0.0', () => {
      logs.getLogger(config.serviceName).emit({
        severityNumber: SeverityNumber.INFO,
        severityText: 'INFO',
        body: 'service_started',
        attributes: { service: config.serviceName, port: config.port }
      });
      console.log(`${config.serviceName} listening on ${config.port}`);
    });
    let closing = false;
    const shutdown = () => {
      if (closing) return;
      closing = true;
      server.close(async () => {
        await Promise.resolve().then(() => options.stop?.(extension)).catch(() => {});
        await service.close();
        await stopTelemetry();
        process.exit(0);
      });
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (error) {
    console.error(JSON.stringify({ level: 'error', message: 'service_startup_failed', errorType: error?.name || 'Error' }));
    if (options.stop) await Promise.resolve().then(() => options.stop(extension)).catch(() => {});
    if (service) await service.close().catch(() => {});
    if (stopTelemetry) await stopTelemetry().catch(() => {});
    process.exitCode = 1;
  }
}

module.exports = { runService };

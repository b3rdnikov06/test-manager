const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-grpc');
const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-grpc');
const { PeriodicExportingMetricReader } = require('@opentelemetry/sdk-metrics');
const { BatchLogRecordProcessor } = require('@opentelemetry/sdk-logs');
const { OTLPLogExporter } = require('@opentelemetry/exporter-logs-otlp-grpc');

async function startTelemetry(serviceName, endpoint) {
  const url = new URL(endpoint);
  const exporterOptions = { url: `${url.protocol}//${url.host}` };
  const sdk = new NodeSDK({
    resourceAttributes: { 'service.name': serviceName },
    traceExporter: new OTLPTraceExporter(exporterOptions),
    metricReaders: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(exporterOptions), exportIntervalMillis: 15000 })],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter(exporterOptions) })],
    instrumentations: [getNodeAutoInstrumentations()]
  });
  await sdk.start();
  return () => sdk.shutdown();
}

module.exports = { startTelemetry };

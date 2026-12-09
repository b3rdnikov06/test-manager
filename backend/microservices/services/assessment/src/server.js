const { runService } = require('@test-manager/service-core/src/run');
const { createTestCatalogGrpcClient } = require('./test-catalog-client');
const { registerAssessmentRoutes } = require('./attempts');
const { startAssessmentWorkers } = require('./outbox-publisher');

let catalogClient;
let assessmentRoutes;
runService({
  configureApp: (app, dependencies) => {
    const { config } = dependencies;
    catalogClient = createTestCatalogGrpcClient({
      target: config.catalogGrpc.target,
      sharedSecret: config.catalogGrpc.sharedSecret
    });
    app.locals.testCatalog = catalogClient;
    assessmentRoutes = registerAssessmentRoutes(app, { ...dependencies, catalogClient });
  },
  start: ({ pool, config }) => startAssessmentWorkers(pool, config, assessmentRoutes.finalizeAttempt),
  stop: async (workers) => {
    await workers?.stop();
    catalogClient?.close();
  }
});

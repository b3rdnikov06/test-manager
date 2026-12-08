const { runService } = require('@test-manager/service-core/src/run');
const { createTestCatalogGrpcClient } = require('./test-catalog-client');

let catalogClient;
runService({
  configureApp: (app, { config }) => {
    catalogClient = createTestCatalogGrpcClient({
      target: config.catalogGrpc.target,
      sharedSecret: config.catalogGrpc.sharedSecret
    });
    app.locals.testCatalog = catalogClient;
  },
  stop: () => catalogClient?.close()
});

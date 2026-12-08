const { runService } = require('@test-manager/service-core/src/run');
const { registerCatalogRoutes } = require('./catalog');
const { startCatalogGrpc, stopCatalogGrpc } = require('./grpc-server');

let repository;
runService({
  configureApp: (app, dependencies) => { repository = registerCatalogRoutes(app, dependencies); },
  start: ({ config }) => startCatalogGrpc(repository, config),
  stop: stopCatalogGrpc
});

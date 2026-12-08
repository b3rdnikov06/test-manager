const { runService } = require('@test-manager/service-core/src/run');
const { registerIdentityRoutes } = require('./identity');

runService({ configureApp: (app, dependencies) => registerIdentityRoutes(app, dependencies) });

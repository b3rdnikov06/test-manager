const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');

const protoPath = require.resolve('@test-manager/service-core/proto/test_catalog.proto');
const packageDefinition = protoLoader.loadSync(protoPath, { keepCase: false, longs: String, enums: String, defaults: true, oneofs: true });
const catalogApi = grpc.loadPackageDefinition(packageDefinition).testcatalog.v1;

function createTestCatalogGrpcClient({ target, sharedSecret }) {
  const client = new catalogApi.TestCatalogService(target, grpc.credentials.createInsecure());
  function invoke(method, testId) {
    const metadata = new grpc.Metadata();
    metadata.set('x-internal-service-token', sharedSecret);
    return new Promise((resolve, reject) => {
      client[method]({ testId: String(testId) }, metadata, { deadline: new Date(Date.now() + 5000) }, (error, response) => {
        if (error) reject(error);
        else resolve(response);
      });
    });
  }
  return {
    getPublishedTest: (testId) => invoke('getPublishedTest', testId),
    getGradingSnapshot: (testId) => invoke('getGradingSnapshot', testId),
    close: () => client.close()
  };
}

module.exports = { createTestCatalogGrpcClient };

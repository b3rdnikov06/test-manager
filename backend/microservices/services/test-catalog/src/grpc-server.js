const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('node:path');
const crypto = require('node:crypto');

const protoPath = require.resolve('@test-manager/service-core/proto/test_catalog.proto');
const packageDefinition = protoLoader.loadSync(protoPath, { keepCase: false, longs: String, enums: String, defaults: true, oneofs: true });
const catalogApi = grpc.loadPackageDefinition(packageDefinition).testcatalog.v1;

function sharedSecretMatches(received, expected) {
  if (typeof received !== 'string') return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function startCatalogGrpc(repository, config) {
  const server = new grpc.Server();
  const authorize = (call, callback) => {
    const secret = call.metadata.get('x-internal-service-token')[0];
    if (!sharedSecretMatches(secret, config.catalogGrpc.sharedSecret)) {
      callback({ code: grpc.status.PERMISSION_DENIED, message: 'Внутренний вызов запрещён' });
      return false;
    }
    return true;
  };
  const validateId = (value) => typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value);

  server.addService(catalogApi.TestCatalogService.service, {
    async getPublishedTest(call, callback) {
      if (!authorize(call, callback)) return;
      const testId = call.request.testId;
      if (!validateId(testId)) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Некорректный идентификатор теста' });
      try {
        const test = await repository.getPublishedDetails(testId);
        if (!test) return callback({ code: grpc.status.NOT_FOUND, message: 'Опубликованный тест не найден' });
        return callback(null, {
          testId: test.id,
          title: test.title,
          timeLimitMinutes: test.timeLimitMinutes,
          attemptsLimit: test.attemptsLimit,
          questions: test.questions.map((question) => ({
            questionId: question.id,
            text: question.text,
            type: question.type,
            orderIndex: question.orderIndex,
            answers: question.answers.map((answer) => ({ answerId: answer.id, text: answer.text }))
          }))
        });
      } catch {
        return callback({ code: grpc.status.INTERNAL, message: 'Не удалось получить структуру теста' });
      }
    },
    async getGradingSnapshot(call, callback) {
      if (!authorize(call, callback)) return;
      const testId = call.request.testId;
      if (!validateId(testId)) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Некорректный идентификатор теста' });
      try {
        const snapshot = await repository.getGradingSnapshot(testId);
        if (!snapshot) return callback({ code: grpc.status.NOT_FOUND, message: 'Опубликованный тест не найден' });
        return callback(null, snapshot);
      } catch {
        return callback({ code: grpc.status.INTERNAL, message: 'Не удалось получить данные оценивания' });
      }
    }
  });

  return new Promise((resolve, reject) => {
    server.bindAsync(`0.0.0.0:${config.catalogGrpc.port}`, grpc.ServerCredentials.createInsecure(), (error) => {
      if (error) return reject(error);
      server.start();
      resolve(server);
    });
  });
}

function stopCatalogGrpc(server) {
  if (!server) return Promise.resolve();
  return new Promise((resolve) => server.tryShutdown(() => resolve()));
}

module.exports = { startCatalogGrpc, stopCatalogGrpc };

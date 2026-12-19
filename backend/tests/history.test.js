import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalculationItem,
  buildDynamoClientConfig,
  decodeNextToken,
  encodeNextToken,
  getDynamoClient,
  listRecentCalculations,
  parseHistoryLimit,
  resetDynamoClientCache,
  saveCalculation,
} from '../src/repositories/calculationRepository.js';
import { getConfig } from '../src/config/env.js';
import { createCalculateRiskHandler } from '../src/handlers/calculateRisk.js';
import { createGetHistoryHandler } from '../src/handlers/getHistory.js';
import { AppError, ValidationError } from '../src/utils/errors.js';

class MockPutCommand {
  constructor(input) {
    this.input = input;
  }
}

class MockQueryCommand {
  constructor(input) {
    this.input = input;
  }
}

describe('DynamoDB Calculation Repository', () => {
  it('builds a calculation item with pk, composite sk, and all required fields', () => {
    const item = buildCalculationItem({
      calculationId: 'abc-123',
      createdAt: '2026-12-20T05:00:00.000Z',
      scheduledArrival: '2026-12-20T10:00:00+05:30',
      scheduledDeparture: '2026-12-20T11:00:00+05:30',
      estimatedDelayMinutes: 40,
      transferMinutes: 15,
      bufferMinutes: 5,
      riskLevel: 'HIGH',
    });

    assert.equal(item.pk, 'CALC');
    assert.equal(item.sk, '2026-12-20T05:00:00.000Z#abc-123');
    assert.equal(item.calculationId, 'abc-123');
    assert.equal(item.bufferMinutes, 5);
    assert.equal(item.riskLevel, 'HIGH');
  });

  it('skips save cleanly when TABLE_NAME is not configured', async () => {
    const res = await saveCalculation(
      { bufferMinutes: 5, riskLevel: 'HIGH' },
      { tableName: '' }
    );
    assert.deepEqual(res, { saved: false, reason: 'TABLE_NOT_CONFIGURED' });
  });

  it('saves item via PutCommand and hides internal keys in returned object', async () => {
    let sentCommand = null;
    const mockClient = {
      async send(cmd) {
        sentCommand = cmd;
        return {};
      },
    };

    const result = await saveCalculation(
      {
        calculationId: 'id-1',
        createdAt: '2026-12-20T05:00:00.000Z',
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: 40,
        transferMinutes: 15,
        bufferMinutes: 5,
        riskLevel: 'HIGH',
      },
      {
        tableName: 'FogModeCalculations',
        docClient: mockClient,
        commands: { PutCommand: MockPutCommand, QueryCommand: MockQueryCommand },
      }
    );

    assert.equal(result.saved, true);
    assert.equal(sentCommand.input.TableName, 'FogModeCalculations');
    assert.equal(result.calculation.pk, undefined);
    assert.equal(result.calculation.sk, undefined);
    assert.equal(result.calculation.calculationId, 'id-1');
  });

  it('queries recent items in descending order and encodes pagination token', async () => {
    let sentCommand = null;
    const mockClient = {
      async send(cmd) {
        sentCommand = cmd;
        return {
          Items: [
            {
              pk: 'CALC',
              sk: '2026-12-20T05:00:00.000Z#id-2',
              calculationId: 'id-2',
              scheduledArrival: '2026-12-20T10:00:00+05:30',
              scheduledDeparture: '2026-12-20T11:00:00+05:30',
              estimatedDelayMinutes: 30,
              transferMinutes: 15,
              bufferMinutes: 15,
              riskLevel: 'MEDIUM',
              createdAt: '2026-12-20T05:00:00.000Z',
            },
          ],
          LastEvaluatedKey: { pk: 'CALC', sk: '2026-12-20T05:00:00.000Z#id-2' },
        };
      },
    };

    const res = await listRecentCalculations(
      { limit: '10' },
      {
        tableName: 'FogModeCalculations',
        docClient: mockClient,
        commands: { PutCommand: MockPutCommand, QueryCommand: MockQueryCommand },
      }
    );

    assert.equal(sentCommand.input.ScanIndexForward, false);
    assert.equal(sentCommand.input.Limit, 10);
    assert.equal(res.count, 1);
    assert.equal(res.items[0].pk, undefined);
    assert.equal(res.items[0].riskLevel, 'MEDIUM');
    assert.deepEqual(decodeNextToken(res.nextToken), {
      pk: 'CALC',
      sk: '2026-12-20T05:00:00.000Z#id-2',
    });
  });

  it('validates limit and pagination tokens', () => {
    assert.equal(parseHistoryLimit(undefined), 20);
    assert.equal(parseHistoryLimit('50'), 50);
    assert.throws(() => parseHistoryLimit('0'), ValidationError);
    assert.throws(() => parseHistoryLimit('51'), ValidationError);
    assert.throws(() => parseHistoryLimit('abc'), ValidationError);

    const token = encodeNextToken({ pk: 'CALC', sk: '2026-12-20T05:00:00.000Z#id-1' });
    assert.deepEqual(decodeNextToken(token), {
      pk: 'CALC',
      sk: '2026-12-20T05:00:00.000Z#id-1',
    });
    assert.throws(() => decodeNextToken('invalid-token'), ValidationError);
  });

  it('wraps DynamoDB errors cleanly without exposing internals', async () => {
    const failingClient = {
      async send() {
        const err = new Error('Sensitive AWS account detail');
        err.name = 'ProvisionedThroughputExceededException';
        throw err;
      },
    };

    await assert.rejects(
      () =>
        listRecentCalculations(
          {},
          {
            tableName: 'FogModeCalculations',
            docClient: failingClient,
            commands: { PutCommand: MockPutCommand, QueryCommand: MockQueryCommand },
          }
        ),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'DATABASE_ERROR'
    );
  });
});

describe('DynamoDB Endpoint Configuration', () => {
  it('defaults dynamodbEndpoint to empty string when DYNAMODB_ENDPOINT is unset', () => {
    const previous = process.env.DYNAMODB_ENDPOINT;
    delete process.env.DYNAMODB_ENDPOINT;
    try {
      assert.equal(getConfig().dynamodbEndpoint, '');
    } finally {
      if (previous !== undefined) process.env.DYNAMODB_ENDPOINT = previous;
    }
  });

  it('reads and trims DYNAMODB_ENDPOINT from environment', () => {
    const previous = process.env.DYNAMODB_ENDPOINT;
    process.env.DYNAMODB_ENDPOINT = '  http://host.docker.internal:8000  ';
    try {
      assert.equal(getConfig().dynamodbEndpoint, 'http://host.docker.internal:8000');
    } finally {
      if (previous === undefined) delete process.env.DYNAMODB_ENDPOINT;
      else process.env.DYNAMODB_ENDPOINT = previous;
    }
  });

  it('returns empty DynamoDBClient config for production default', () => {
    assert.deepEqual(buildDynamoClientConfig(''), {});
    assert.deepEqual(buildDynamoClientConfig('   '), {});
    assert.deepEqual(buildDynamoClientConfig(undefined), {});
  });

  it('returns local endpoint, region ap-south-1, and dummy credentials when configured', () => {
    assert.deepEqual(buildDynamoClientConfig('http://host.docker.internal:8000'), {
      endpoint: 'http://host.docker.internal:8000',
      region: 'ap-south-1',
      credentials: {
        accessKeyId: 'local',
        secretAccessKey: 'local',
      },
    });
  });

  it('initializes and caches DynamoDBClient per endpoint with existing marshalling options', async () => {
    const previous = process.env.DYNAMODB_ENDPOINT;
    const captured = [];
    const marshallCaptured = [];

    const mockLoadSdk = async () => [
      {
        DynamoDBClient: class MockDynamoDBClient {
          constructor(config) {
            captured.push(config);
          }
        },
      },
      {
        DynamoDBDocumentClient: {
          from(client, opts) {
            marshallCaptured.push(opts);
            return { client, opts };
          },
        },
        PutCommand: MockPutCommand,
        QueryCommand: MockQueryCommand,
      },
    ];

    try {
      resetDynamoClientCache();

      // Local endpoint
      process.env.DYNAMODB_ENDPOINT = 'http://host.docker.internal:8000';
      const firstLocal = await getDynamoClient({ loadSdk: mockLoadSdk });
      const secondLocal = await getDynamoClient({ loadSdk: mockLoadSdk });
      assert.equal(firstLocal.docClient, secondLocal.docClient);
      assert.equal(captured.length, 1);
      assert.deepEqual(captured[0], {
        endpoint: 'http://host.docker.internal:8000',
        region: 'ap-south-1',
        credentials: {
          accessKeyId: 'local',
          secretAccessKey: 'local',
        },
      });
      assert.deepEqual(marshallCaptured[0], {
        marshallOptions: { removeUndefinedValues: true },
      });

      // Production default (unset endpoint) re-initializes without local overrides
      delete process.env.DYNAMODB_ENDPOINT;
      const prodClient = await getDynamoClient({ loadSdk: mockLoadSdk });
      assert.notEqual(prodClient.docClient, firstLocal.docClient);
      assert.equal(captured.length, 2);
      assert.deepEqual(captured[1], {});
      assert.deepEqual(marshallCaptured[1], {
        marshallOptions: { removeUndefinedValues: true },
      });
    } finally {
      resetDynamoClientCache();
      if (previous === undefined) delete process.env.DYNAMODB_ENDPOINT;
      else process.env.DYNAMODB_ENDPOINT = previous;
    }
  });
});

describe('Handlers with Persistence', () => {
  it('still returns 200 risk result even when DynamoDB save fails', async () => {
    const handler = createCalculateRiskHandler({
      async saveCalculation() {
        throw new AppError('DB down', { statusCode: 503, code: 'DATABASE_ERROR' });
      },
    });

    const res = await handler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: 40,
        transferMinutes: 15,
      }),
    });

    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).riskLevel, 'HIGH');
  });

  it('GET /history returns 200, 204 OPTIONS, 405 POST, and 503 on DB error', async () => {
    const okHandler = createGetHistoryHandler({
      async listRecentCalculations({ limit }) {
        return { items: [], count: 0, nextToken: null, echoLimit: limit };
      },
    });

    const ok = await okHandler({
      requestContext: { http: { method: 'GET' } },
      queryStringParameters: { limit: '5' },
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).count, 0);

    const opt = await okHandler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(opt.statusCode, 204);

    const badMethod = await okHandler({ requestContext: { http: { method: 'POST' } } });
    assert.equal(badMethod.statusCode, 405);

    const failHandler = createGetHistoryHandler({
      async listRecentCalculations() {
        throw new AppError('DB down', { statusCode: 503, code: 'DATABASE_ERROR' });
      },
    });
    const fail = await failHandler({ requestContext: { http: { method: 'GET' } } });
    assert.equal(fail.statusCode, 503);
    assert.equal(JSON.parse(fail.body).error, 'DATABASE_ERROR');
  });
});

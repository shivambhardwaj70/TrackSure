import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateOptionalDate, validateTrainNumber } from '../src/validators/trainValidator.js';
import { DATA_STATUSES, getTrainDetails, getTrainStatus } from '../src/services/trainService.js';
import { createGetTrainStatusHandler } from '../src/handlers/getTrainStatus.js';
import { createGetTrainDetailsHandler } from '../src/handlers/getTrainDetails.js';
import { AppError, ValidationError } from '../src/utils/errors.js';

function mockJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

describe('Train Input Validation', () => {
  it('accepts valid 5-digit train numbers and trims whitespace', () => {
    assert.equal(validateTrainNumber('12919'), '12919');
    assert.equal(validateTrainNumber(' 12560 '), '12560');
  });

  it('rejects invalid train numbers', () => {
    for (const bad of ['', '   ', null, undefined, '123', '123456', '12A45', 'abcde']) {
      assert.throws(() => validateTrainNumber(bad), ValidationError);
    }
  });

  it('accepts empty or valid YYYY-MM-DD dates and rejects invalid dates', () => {
    assert.equal(validateOptionalDate(undefined), null);
    assert.equal(validateOptionalDate(''), null);
    assert.equal(validateOptionalDate('2026-12-20'), '2026-12-20');

    for (const bad of ['20-12-2026', '2026-02-30', '2026-13-01', 'invalid', 20261220]) {
      assert.throws(() => validateOptionalDate(bad), ValidationError);
    }
  });
});

describe('Train Data Service (RailRadar Integration)', () => {
  const providerOpts = {
    baseUrl: 'https://api.railradar.in',
    apiKey: 'rg_test_secret_not_logged',
  };

  it('returns LIVE status when live telemetry and expected arrival are present', async () => {
    let capturedUrl = '';
    let capturedHeaders = null;

    const result = await getTrainStatus('12919', '2026-12-20', {
      ...providerOpts,
      fetchFn: async (url, init) => {
        capturedUrl = url;
        capturedHeaders = init.headers;
        return mockJsonResponse(200, {
          data: {
            trainNumber: '12919',
            trainName: 'Malwa Express',
            delayMinutes: 25,
            currentStation: { stationCode: 'BPL', stationName: 'Bhopal Jn' },
            stations: [
              {
                stationCode: 'AGC',
                stationName: 'Agra Cantt',
                scheduledArrival: '10:00',
                expectedArrival: '10:25',
                delayMinutes: 25,
              },
            ],
          },
        });
      },
    });

    assert.equal(capturedUrl, 'https://api.railradar.in/v1/trains/12919/live?date=2026-12-20');
    assert.equal(capturedHeaders.Authorization, 'Bearer rg_test_secret_not_logged');
    assert.equal(result.dataStatus, DATA_STATUSES.LIVE);
    assert.equal(result.source, 'RailRadar');
    assert.equal(result.delayMinutes, 25);
    assert.equal(result.stations[0].expectedArrival, '10:25');
  });

  it('labels response as SCHEDULED when expected arrival and delay are missing', async () => {
    const result = await getTrainStatus('12919', null, {
      ...providerOpts,
      fetchFn: async () =>
        mockJsonResponse(200, {
          trainNumber: '12919',
          trainName: 'Malwa Express',
          stations: [
            {
              stationCode: 'NDLS',
              stationName: 'New Delhi',
              scheduledArrival: '04:15',
            },
          ],
        }),
    });

    assert.equal(result.dataStatus, DATA_STATUSES.SCHEDULED);
    assert.equal(result.delayMinutes, null);
    assert.equal(result.expectedArrival, null);
    assert.equal(result.stations[0].expectedArrival, null);
  });

  it('labels empty provider response as UNAVAILABLE without inventing fields', async () => {
    const result = await getTrainStatus('12919', null, {
      ...providerOpts,
      fetchFn: async () => mockJsonResponse(200, {}),
    });

    assert.equal(result.dataStatus, DATA_STATUSES.UNAVAILABLE);
    assert.equal(result.trainName, null);
    assert.deepEqual(result.stations, []);
  });

  it('always labels getTrainDetails timetable data as SCHEDULED (never LIVE)', async () => {
    const result = await getTrainDetails('12919', {
      ...providerOpts,
      fetchFn: async () =>
        mockJsonResponse(200, {
          data: {
            trainNumber: '12919',
            trainName: 'Malwa Express',
            source: 'Dr. Ambedkar Nagar',
            destination: 'Shri Mata Vaishno Devi Katra',
            route: [
              { stationCode: 'DADN', stationName: 'Dr. Ambedkar Nagar', scheduledDeparture: '12:15' },
              { stationCode: 'NDLS', stationName: 'New Delhi', scheduledArrival: '04:15' },
            ],
          },
        }),
    });

    assert.equal(result.dataStatus, DATA_STATUSES.SCHEDULED);
    assert.equal(result.trainName, 'Malwa Express');
    assert.equal(result.route.length, 2);
  });

  it('handles provider timeout, network failure, rate limits, and missing train', async () => {
    await assert.rejects(
      () =>
        getTrainStatus('12919', null, {
          ...providerOpts,
          fetchFn: async () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            throw err;
          },
        }),
      (err) => err instanceof AppError && err.statusCode === 504 && err.code === 'PROVIDER_TIMEOUT'
    );

    await assert.rejects(
      () =>
        getTrainStatus('12919', null, {
          ...providerOpts,
          fetchFn: async () => {
            throw new Error('ECONNREFUSED');
          },
        }),
      (err) => err instanceof AppError && err.statusCode === 502 && err.code === 'PROVIDER_UNAVAILABLE'
    );

    await assert.rejects(
      () =>
        getTrainStatus('12919', null, {
          ...providerOpts,
          fetchFn: async () => mockJsonResponse(429, {}),
        }),
      (err) => err instanceof AppError && err.statusCode === 429 && err.code === 'RATE_LIMIT_EXCEEDED'
    );

    await assert.rejects(
      () =>
        getTrainDetails('99999', {
          ...providerOpts,
          fetchFn: async () => mockJsonResponse(404, {}),
        }),
      (err) => err instanceof AppError && err.statusCode === 404 && err.code === 'TRAIN_NOT_FOUND'
    );
  });

  it('rejects requests when provider credentials are missing', async () => {
    await assert.rejects(
      () => getTrainStatus('12919', null, { baseUrl: '', apiKey: '' }),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'TRAIN_API_NOT_CONFIGURED'
    );
  });
});

describe('Train Lambda Handlers', () => {
  it('GET /train-status/{trainNumber} validates inputs and returns 200', async () => {
    const handler = createGetTrainStatusHandler({
      async getTrainStatus(trainNumber, date) {
        return {
          trainNumber,
          journeyDate: date,
          dataStatus: 'LIVE',
          source: 'RailRadar',
          lastUpdated: '2026-12-20T07:00:00.000Z',
          message: 'Live train running status retrieved.',
        };
      },
    });

    const ok = await handler({
      requestContext: { http: { method: 'GET' } },
      pathParameters: { trainNumber: '12919' },
      queryStringParameters: { date: '2026-12-20' },
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).dataStatus, 'LIVE');

    const badNum = await handler({
      requestContext: { http: { method: 'GET' } },
      pathParameters: { trainNumber: 'abc' },
    });
    assert.equal(badNum.statusCode, 400);

    const badDate = await handler({
      requestContext: { http: { method: 'GET' } },
      pathParameters: { trainNumber: '12919' },
      queryStringParameters: { date: '2026-02-30' },
    });
    assert.equal(badDate.statusCode, 400);

    const opt = await handler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(opt.statusCode, 204);

    const post = await handler({ requestContext: { http: { method: 'POST' } } });
    assert.equal(post.statusCode, 405);
  });

  it('GET /train-details/{trainNumber} validates inputs and propagates provider errors', async () => {
    const handler = createGetTrainDetailsHandler({
      async getTrainDetails(trainNumber) {
        return {
          trainNumber,
          trainName: 'Malwa Express',
          dataStatus: 'SCHEDULED',
          source: 'RailRadar',
          lastUpdated: '2026-12-20T07:00:00.000Z',
          message: 'Scheduled train details and timetable retrieved.',
        };
      },
    });

    const ok = await handler({
      requestContext: { http: { method: 'GET' } },
      pathParameters: { trainNumber: '12919' },
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).dataStatus, 'SCHEDULED');

    const failHandler = createGetTrainDetailsHandler({
      async getTrainDetails() {
        throw new AppError('Rate limit exceeded', {
          statusCode: 429,
          code: 'RATE_LIMIT_EXCEEDED',
        });
      },
    });
    const rateLimited = await failHandler({
      requestContext: { http: { method: 'GET' } },
      pathParameters: { trainNumber: '12919' },
    });
    assert.equal(rateLimited.statusCode, 429);
  });
});

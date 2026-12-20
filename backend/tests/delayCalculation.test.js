import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateCalculateDelayInput } from '../src/validators/trainValidator.js';
import { calculateTransferDelay, findTransferStationStop } from '../src/services/delayService.js';
import { createCalculateDelayHandler } from '../src/handlers/calculateDelay.js';
import { createCalculateRiskHandler } from '../src/handlers/calculateRisk.js';
import { AppError, ValidationError } from '../src/utils/errors.js';

const SAMPLE_STATIONS = [
  {
    stationCode: 'HKH',
    stationName: 'Haranya Kheri',
    isHalt: false,
    scheduledArrival: '2026-12-20T11:52:00+05:30',
    expectedArrival: '2026-12-20T11:56:00+05:30',
  },
  {
    stationCode: 'BPL',
    stationName: 'Bhopal Jn',
    isHalt: true,
    scheduledArrival: '2026-12-20T15:00:00+05:30',
    expectedArrival: '2026-12-20T15:00:00+05:30',
  },
  {
    stationCode: 'PNBE',
    stationName: 'Patna Jn',
    isHalt: true,
    scheduledArrival: '2026-12-20T10:00:00+05:30',
    expectedArrival: '2026-12-20T10:25:00+05:30',
  },
  {
    stationCode: 'NDLS',
    stationName: 'New Delhi',
    isHalt: true,
    scheduledArrival: '2026-12-20T20:00:00+05:30',
    expectedArrival: '2026-12-20T19:55:00+05:30',
  },
];

function mockStatusProvider(overrides = {}) {
  return async () => ({
    trainNumber: '12345',
    trainName: 'Sample Express',
    journeyDate: '2026-12-20',
    delayMinutes: 99, // Intentionally different from transfer station delay
    stations: SAMPLE_STATIONS,
    dataStatus: 'LIVE',
    source: 'RailRadar',
    lastUpdated: '2026-12-20T07:00:00.000Z',
    ...overrides,
  });
}

describe('Transfer Station & Delay Input Validation', () => {
  it('validates valid calculate-delay request payload', () => {
    const parsed = validateCalculateDelayInput({
      trainNumber: ' 12345 ',
      transferStation: ' pnbe ',
      journeyDate: '2026-12-20',
    });
    assert.deepEqual(parsed, {
      trainNumber: '12345',
      transferStation: 'pnbe',
      journeyDate: '2026-12-20',
      mode: 'arrival',
    });
  });

  it('rejects invalid train numbers and invalid journey dates', () => {
    assert.throws(
      () =>
        validateCalculateDelayInput({
          trainNumber: '123',
          transferStation: 'PNBE',
          journeyDate: '2026-12-20',
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateCalculateDelayInput({
          trainNumber: '12345',
          transferStation: 'PNBE',
          journeyDate: '2026-02-30',
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateCalculateDelayInput({
          trainNumber: '12345',
          transferStation: '',
          journeyDate: '2026-12-20',
        }),
      ValidationError
    );
  });

  it('rejects station not on route, non-halting station, and ambiguous station names', () => {
    assert.throws(
      () => findTransferStationStop(SAMPLE_STATIONS, 'CSTM', '12345'),
      (err) => err instanceof AppError && err.statusCode === 404 && err.code === 'TRANSFER_STATION_NOT_FOUND'
    );

    assert.throws(
      () => findTransferStationStop(SAMPLE_STATIONS, 'HKH', '12345'),
      (err) => err instanceof ValidationError
    );

    const ambiguousStations = [
      { stationCode: 'CNB', stationName: 'Kanpur Central', isHalt: true },
      { stationCode: 'CPA', stationName: 'Kanpur Anwarganj', isHalt: true },
    ];
    assert.throws(
      () => findTransferStationStop(ambiguousStations, 'Kanpur', '12345'),
      (err) => err instanceof ValidationError && err.message.includes('Ambiguous')
    );

    assert.throws(
      () => findTransferStationStop([], 'PNBE', '12345'),
      (err) => err instanceof AppError && err.statusCode === 422 && err.code === 'MISSING_TIMETABLE'
    );
  });
});

describe('Automatic Delay Calculation Service', () => {
  it('calculates positive delay at transfer station (not train-wide delay)', async () => {
    const result = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'pnbe', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.transferStation, 'PNBE');
    assert.equal(result.delayMinutes, 25);
    assert.equal(result.scheduledArrival, '2026-12-20T10:00:00+05:30');
    assert.equal(result.expectedArrival, '2026-12-20T10:25:00+05:30');
    assert.equal(result.dataStatus, 'LIVE');
    assert.equal(result.source, 'RailRadar');
    assert.match(result.message, /25 minutes late/);
  });

  it('calculates 0 delay when train is on time', async () => {
    const result = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'BPL', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, 0);
    assert.equal(result.dataStatus, 'LIVE');
    assert.match(result.message, /on time/);
  });

  it('calculates negative delay when train is expected to arrive early', async () => {
    const result = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'NDLS', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, -5);
    assert.equal(result.dataStatus, 'LIVE');
    assert.match(result.message, /5 minutes early/);
  });

  it('returns UNAVAILABLE when scheduled arrival is missing', async () => {
    const result = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'PNBE', journeyDate: '2026-12-20' },
      {
        getTrainStatus: mockStatusProvider({
          stations: [
            {
              stationCode: 'PNBE',
              stationName: 'Patna Jn',
              isHalt: true,
              scheduledArrival: null,
              expectedArrival: '2026-12-20T10:25:00+05:30',
            },
          ],
        }),
      }
    );

    assert.equal(result.dataStatus, 'UNAVAILABLE');
    assert.equal(result.delayMinutes, null);
    assert.equal(result.expectedArrival, null);
  });

  it('returns SCHEDULED without fabricating expectedArrival when live ETA is missing or status is SCHEDULED', async () => {
    const missingEta = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'PNBE', journeyDate: '2026-12-20' },
      {
        getTrainStatus: mockStatusProvider({
          dataStatus: 'SCHEDULED',
          stations: [
            {
              stationCode: 'PNBE',
              stationName: 'Patna Jn',
              isHalt: true,
              scheduledArrival: '2026-12-20T10:00:00+05:30',
              expectedArrival: null,
            },
          ],
        }),
      }
    );

    assert.equal(missingEta.dataStatus, 'SCHEDULED');
    assert.equal(missingEta.scheduledArrival, '2026-12-20T10:00:00+05:30');
    assert.equal(missingEta.expectedArrival, null);
    assert.equal(missingEta.delayMinutes, null);
  });

  it('preserves SAMPLE status when fixture/sample data is returned', async () => {
    const result = await calculateTransferDelay(
      { trainNumber: '12345', transferStation: 'PNBE', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider({ dataStatus: 'SAMPLE' }) }
    );

    assert.equal(result.dataStatus, 'SAMPLE');
    assert.equal(result.delayMinutes, 25);
  });
});

describe('POST /calculate-delay & Auto-Delay /calculate-risk Integration', () => {
  it('handles POST /calculate-delay success, OPTIONS, 405, and upstream provider errors', async () => {
    const okHandler = createCalculateDelayHandler({
      async calculateTransferDelay(input) {
        return {
          ...input,
          scheduledArrival: '2026-12-20T10:00:00+05:30',
          expectedArrival: '2026-12-20T10:25:00+05:30',
          delayMinutes: 25,
          dataStatus: 'LIVE',
          source: 'RailRadar',
          message: 'Train is expected to arrive 25 minutes late.',
        };
      },
    });

    const ok = await okHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        trainNumber: '12345',
        transferStation: 'PNBE',
        journeyDate: '2026-12-20',
      }),
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).delayMinutes, 25);

    const opt = await okHandler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(opt.statusCode, 204);

    const getRes = await okHandler({ requestContext: { http: { method: 'GET' } } });
    assert.equal(getRes.statusCode, 405);

    for (const errCase of [
      { statusCode: 502, code: 'PROVIDER_UNAVAILABLE' },
      { statusCode: 502, code: 'PROVIDER_AUTH_ERROR' },
      { statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' },
    ]) {
      const failHandler = createCalculateDelayHandler({
        async calculateTransferDelay() {
          throw new AppError('Provider failure', errCase);
        },
      });
      const res = await failHandler({
        requestContext: { http: { method: 'POST' } },
        body: JSON.stringify({
          trainNumber: '12345',
          transferStation: 'PNBE',
          journeyDate: '2026-12-20',
        }),
      });
      assert.equal(res.statusCode, errCase.statusCode);
      assert.equal(JSON.parse(res.body).error, errCase.code);
    }
  });

  it('POST /calculate-risk resolves live delay automatically when estimatedDelayMinutes is omitted', async () => {
    const riskHandler = createCalculateRiskHandler({
      async saveCalculation() {
        return { saved: false };
      },
      async calculateTransferDelay() {
        return {
          scheduledArrival: '2026-12-20T10:00:00+05:30',
          expectedArrival: '2026-12-20T10:40:00+05:30',
          delayMinutes: 40,
          dataStatus: 'LIVE',
        };
      },
    });

    const res = await riskHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        trainNumber: '12345',
        transferStation: 'PNBE',
        journeyDate: '2026-12-20',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        transferMinutes: 15,
      }),
    });

    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.bufferMinutes, 5);
    assert.equal(body.riskLevel, 'HIGH');
    assert.equal(body.dataStatus, 'LIVE');
  });

  it('POST /calculate-risk returns 422 fallback prompt when auto-delay is unavailable', async () => {
    const riskHandler = createCalculateRiskHandler({
      async saveCalculation() {
        return { saved: false };
      },
      async calculateTransferDelay() {
        return {
          scheduledArrival: '2026-12-20T10:00:00+05:30',
          expectedArrival: null,
          delayMinutes: null,
          dataStatus: 'SCHEDULED',
          message: 'Live expected arrival is unavailable. Please enter delay manually.',
        };
      },
    });

    const res = await riskHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        trainNumber: '12345',
        transferStation: 'PNBE',
        journeyDate: '2026-12-20',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        transferMinutes: 15,
      }),
    });

    assert.equal(res.statusCode, 422);
    assert.equal(JSON.parse(res.body).error, 'LIVE_DELAY_UNAVAILABLE');
  });
});

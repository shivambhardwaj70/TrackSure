import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateCalculateDelayInput } from '../src/validators/trainValidator.js';
import { calculateDepartureDelay, calculateTransferDelay } from '../src/services/delayService.js';
import { createCalculateDelayHandler } from '../src/handlers/calculateDelay.js';
import { createCalculateRiskHandler } from '../src/handlers/calculateRisk.js';
import { AppError, ValidationError } from '../src/utils/errors.js';

const DEPARTURE_STATIONS = [
  {
    stationCode: 'BPL',
    stationName: 'Bhopal Jn',
    isHalt: true,
    scheduledArrival: '2026-12-20T15:00:00+05:30',
    expectedArrival: '2026-12-20T15:45:00+05:30', // +45 arrival delay (must NOT be used for departure)
    scheduledDeparture: '2026-12-20T15:10:00+05:30',
    expectedDeparture: '2026-12-20T15:30:00+05:30', // +20 departure delay
  },
  {
    stationCode: 'PNBE',
    stationName: 'Patna Jn',
    isHalt: true,
    scheduledArrival: '2026-12-20T10:00:00+05:30',
    expectedArrival: '2026-12-20T10:25:00+05:30',
    scheduledDeparture: '2026-12-20T10:10:00+05:30',
    expectedDeparture: '2026-12-20T10:10:00+05:30', // on time (0)
  },
  {
    stationCode: 'CNB',
    stationName: 'Kanpur Central',
    isHalt: true,
    scheduledArrival: '2026-12-20T18:00:00+05:30',
    expectedArrival: '2026-12-20T18:10:00+05:30',
    scheduledDeparture: '2026-12-20T18:15:00+05:30',
    expectedDeparture: '2026-12-20T18:10:00+05:30', // early (-5)
  },
  {
    stationCode: 'NDLS',
    stationName: 'New Delhi',
    isHalt: true,
    scheduledArrival: '2026-12-20T23:40:00+05:30',
    expectedArrival: '2026-12-20T23:55:00+05:30',
    scheduledDeparture: '2026-12-20T23:50:00+05:30',
    expectedDeparture: '2026-12-21T00:10:00+05:30', // overnight (+20 across midnight)
  },
  {
    stationCode: 'AGC',
    stationName: 'Agra Cantt',
    isHalt: true,
    scheduledArrival: '2026-12-20T12:00:00+05:30',
    expectedArrival: '2026-12-20T12:40:00+05:30', // +40 arrival delay ONLY
    scheduledDeparture: '2026-12-20T12:05:00+05:30',
    expectedDeparture: null, // missing live departure
  },
];

function mockStatusProvider(overrides = {}) {
  return async () => ({
    trainNumber: '22436',
    trainName: 'Vande Bharat Express',
    journeyDate: '2026-12-20',
    delayMinutes: 99,
    stations: DEPARTURE_STATIONS,
    dataStatus: 'LIVE',
    source: 'RailRadar',
    lastUpdated: '2026-12-20T14:00:00+05:30',
    ...overrides,
  });
}

describe('Connecting Train Departure Delay (mode: "departure")', () => {
  it('1. calculates positive delay for delayed connecting train using departure times only', async () => {
    const result = await calculateDepartureDelay(
      { trainNumber: '22436', transferStation: 'BPL', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, 20);
    assert.equal(result.scheduledDeparture, '2026-12-20T15:10:00+05:30');
    assert.equal(result.expectedDeparture, '2026-12-20T15:30:00+05:30');
    assert.equal(result.dataStatus, 'LIVE');
    assert.match(result.message, /depart 20 minutes late/);
  });

  it('2. calculates 0 delay when connecting train departs on time', async () => {
    const result = await calculateDepartureDelay(
      { trainNumber: '22436', transferStation: 'PNBE', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, 0);
    assert.equal(result.dataStatus, 'LIVE');
    assert.match(result.message, /depart on time/);
  });

  it('3. calculates negative delay when connecting train departs early', async () => {
    const result = await calculateDepartureDelay(
      { trainNumber: '22436', transferStation: 'CNB', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, -5);
    assert.equal(result.dataStatus, 'LIVE');
    assert.match(result.message, /depart 5 minutes early/);
  });

  it('4 & 8. returns SCHEDULED with null delay when expectedDeparture is missing (never substitutes arrival delay)', async () => {
    const result = await calculateDepartureDelay(
      { trainNumber: '22436', transferStation: 'AGC', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.dataStatus, 'SCHEDULED');
    assert.equal(result.scheduledDeparture, '2026-12-20T12:05:00+05:30');
    assert.equal(result.expectedDeparture, null);
    assert.equal(result.delayMinutes, null);
  });

  it('5. handles overnight departure crossing midnight accurately', async () => {
    const result = await calculateDepartureDelay(
      { trainNumber: '22436', transferStation: 'NDLS', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );

    assert.equal(result.delayMinutes, 20);
    assert.equal(result.expectedDeparture, '2026-12-21T00:10:00+05:30');
    assert.equal(result.dataStatus, 'LIVE');
  });

  it('6. rejects invalid train number and invalid mode', () => {
    assert.throws(
      () =>
        validateCalculateDelayInput({
          trainNumber: '12AB',
          transferStation: 'BPL',
          journeyDate: '2026-12-20',
          mode: 'departure',
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateCalculateDelayInput({
          trainNumber: '22436',
          transferStation: 'BPL',
          journeyDate: '2026-12-20',
          mode: 'invalid',
        }),
      ValidationError
    );
  });

  it('7. rejects transfer station not on connecting train route', async () => {
    await assert.rejects(
      () =>
        calculateDepartureDelay(
          { trainNumber: '22436', transferStation: 'CSTM', journeyDate: '2026-12-20' },
          { getTrainStatus: mockStatusProvider() }
        ),
      (err) => err instanceof AppError && err.statusCode === 404 && err.code === 'TRANSFER_STATION_NOT_FOUND'
    );
  });

  it('9. keeps mode="arrival" as default for backward compatibility', async () => {
    const parsedDefault = validateCalculateDelayInput({
      trainNumber: '22436',
      transferStation: 'BPL',
      journeyDate: '2026-12-20',
    });
    assert.equal(parsedDefault.mode, 'arrival');

    let arrivalCalled = false;
    let departureCalled = false;
    const handler = createCalculateDelayHandler({
      async calculateTransferDelay() {
        arrivalCalled = true;
        return { trainNumber: '22436', transferStation: 'BPL', delayMinutes: 45, dataStatus: 'LIVE' };
      },
      async calculateDepartureDelay() {
        departureCalled = true;
        return { trainNumber: '22436', transferStation: 'BPL', delayMinutes: 20, dataStatus: 'LIVE' };
      },
    });

    const arrivalRes = await handler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        trainNumber: '22436',
        transferStation: 'BPL',
        journeyDate: '2026-12-20',
      }),
    });
    assert.equal(arrivalRes.statusCode, 200);
    assert.equal(arrivalCalled, true);
    assert.equal(departureCalled, false);

    const depRes = await handler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        trainNumber: '22436',
        transferStation: 'BPL',
        journeyDate: '2026-12-20',
        mode: 'departure',
      }),
    });
    assert.equal(depRes.statusCode, 200);
    assert.equal(departureCalled, true);
    assert.equal(JSON.parse(depRes.body).delayMinutes, 20);
  });

  it('10. calculate-risk uses expectedDeparture when provided and stays backward compatible when omitted', async () => {
    const riskHandler = createCalculateRiskHandler({
      async saveCalculation() {
        return { saved: false };
      },
    });

    // Backward compatible (no expectedDeparture):
    // Scheduled 10:00 -> 11:00, incoming delay 40, transfer 15 => 5 min HIGH
    const legacy = await riskHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: 40,
        transferMinutes: 15,
      }),
    });
    assert.equal(legacy.statusCode, 200);
    assert.equal(JSON.parse(legacy.body).bufferMinutes, 5);
    assert.equal(JSON.parse(legacy.body).riskLevel, 'HIGH');

    // With connecting expectedDeparture (25 min late: 11:25+05:30):
    // Effective Buffer = 11:25 - (10:00 + 40m = 10:40) - 15m = 30 min LOW
    const withConnectingDelay = await riskHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        expectedDeparture: '2026-12-20T11:25:00+05:30',
        estimatedDelayMinutes: 40,
        transferMinutes: 15,
      }),
    });
    assert.equal(withConnectingDelay.statusCode, 200);
    assert.equal(JSON.parse(withConnectingDelay.body).bufferMinutes, 30);
    assert.equal(JSON.parse(withConnectingDelay.body).riskLevel, 'LOW');

    // Direct call to calculateTransferDelay still works identically
    const arrivalDirect = await calculateTransferDelay(
      { trainNumber: '22436', transferStation: 'BPL', journeyDate: '2026-12-20' },
      { getTrainStatus: mockStatusProvider() }
    );
    assert.equal(arrivalDirect.delayMinutes, 45);
  });
});

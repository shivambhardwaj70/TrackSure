import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateRecommendAlternativesInput } from '../src/validators/trainValidator.js';
import { recommendAlternativeTrains } from '../src/services/alternativeTrainService.js';
import { createRecommendAlternativesHandler } from '../src/handlers/recommendAlternatives.js';
import { AppError, ValidationError } from '../src/utils/errors.js';

const BASE_REQUEST = {
  incomingTrainNumber: '12345',
  transferStation: 'pnbe',
  destinationStation: 'ndls',
  journeyDate: '2026-12-20',
  expectedArrival: '2026-12-20T14:59:00+05:30',
  minimumTransferMinutes: 15,
};

function makeCandidate({
  number,
  name,
  fromCode = 'PNBE',
  toCode = 'NDLS',
  departure = '16:00',
  fromSeq = 10,
  toSeq = 25,
  isHalt = true,
  live = { delayMinutes: 0 },
}) {
  return {
    train: { number, name },
    from: { code: fromCode, departure, sequence: fromSeq, isHalt },
    to: { code: toCode, arrival: '22:00', sequence: toSeq },
    ...(live ? { live } : {}),
  };
}

describe('Alternative Train Recommendation Validation', () => {
  it('validates and normalizes valid request payload', () => {
    const parsed = validateRecommendAlternativesInput(BASE_REQUEST);
    assert.equal(parsed.incomingTrainNumber, '12345');
    assert.equal(parsed.transferStation, 'PNBE');
    assert.equal(parsed.destinationStation, 'NDLS');
    assert.equal(parsed.minimumTransferMinutes, 15);
  });

  it('rejects invalid payloads, same stations, invalid timestamps, and negative transfer time', () => {
    assert.throws(() => validateRecommendAlternativesInput(null), ValidationError);
    assert.throws(
      () => validateRecommendAlternativesInput({ ...BASE_REQUEST, incomingTrainNumber: 'abc' }),
      ValidationError
    );
    assert.throws(
      () => validateRecommendAlternativesInput({ ...BASE_REQUEST, transferStation: 'PNBE', destinationStation: 'PNBE' }),
      ValidationError
    );
    assert.throws(
      () => validateRecommendAlternativesInput({ ...BASE_REQUEST, expectedArrival: '2026-12-20T14:59:00' }),
      ValidationError
    );
    assert.throws(
      () => validateRecommendAlternativesInput({ ...BASE_REQUEST, minimumTransferMinutes: -5 }),
      ValidationError
    );
  });
});

describe('Alternative Train Recommendation Algorithm', () => {
  it('filters, classifies LOW/MEDIUM/HIGH, excludes MISSED/early/self, and ranks safely', async () => {
    const input = validateRecommendAlternativesInput(BASE_REQUEST);
    const result = await recommendAlternativeTrains(input, {
      async searchTrainsBetweenStations() {
        return {
          dataStatus: 'LIVE',
          trains: [
            // Incoming train itself -> excluded
            makeCandidate({ number: '12345', name: 'Incoming Self', departure: '16:30' }),
            // Departs before expectedArrival (14:59) -> excluded
            makeCandidate({ number: '12001', name: 'Too Early', departure: '14:30' }),
            // Insufficient buffer (15:10 - 14:59 - 15 = -4 -> MISSED) -> excluded
            makeCandidate({ number: '12002', name: 'Missed Buffer', departure: '15:10' }),
            // Non-halting at transfer station -> excluded
            makeCandidate({ number: '12003', name: 'Pass Through', departure: '16:00', isHalt: false }),
            // Destination before transfer (toSeq <= fromSeq) -> excluded
            makeCandidate({ number: '12004', name: 'Reverse Route', departure: '16:00', fromSeq: 30, toSeq: 10 }),
            // Transfer/destination mismatch -> excluded
            makeCandidate({ number: '12005', name: 'Wrong Dest', departure: '16:00', toCode: 'AGC' }),
            // HIGH risk (15:20 -> 21 - 15 = 6 min)
            makeCandidate({ number: '12006', name: 'High Risk Exp', departure: '15:20' }),
            // MEDIUM risk (15:35 -> 36 - 15 = 21 min)
            makeCandidate({ number: '12007', name: 'Medium Risk Exp', departure: '15:35' }),
            // LOW risk later (17:00 -> 106 min)
            makeCandidate({ number: '12008', name: 'Low Risk Later', departure: '17:00' }),
            // LOW risk earlier (16:00 -> 46 min)
            makeCandidate({ number: '12009', name: 'Low Risk Earlier', departure: '16:00' }),
          ],
        };
      },
    });

    assert.equal(result.dataStatus, 'LIVE');
    assert.equal(result.transferStation, 'PNBE');
    assert.equal(result.destinationStation, 'NDLS');
    assert.deepEqual(
      result.alternatives.map((a) => ({
        trainNumber: a.trainNumber,
        riskLevel: a.riskLevel,
        buffer: a.connectionBufferMinutes,
      })),
      [
        { trainNumber: '12009', riskLevel: 'LOW', buffer: 46 },
        { trainNumber: '12008', riskLevel: 'LOW', buffer: 106 },
        { trainNumber: '12007', riskLevel: 'MEDIUM', buffer: 21 },
        { trainNumber: '12006', riskLevel: 'HIGH', buffer: 6 },
      ]
    );
  });

  it('finds overnight next-day connecting trains when arrival is late evening', async () => {
    const input = validateRecommendAlternativesInput({
      ...BASE_REQUEST,
      expectedArrival: '2026-12-20T23:30:00+05:30',
    });

    const queriedDates = [];
    const result = await recommendAlternativeTrains(input, {
      async searchTrainsBetweenStations(_from, _to, date) {
        queriedDates.push(date);
        if (date === '2026-12-20') {
          return { dataStatus: 'SCHEDULED', trains: [] };
        }
        return {
          dataStatus: 'SCHEDULED',
          trains: [
            makeCandidate({
              number: '22436',
              name: 'Overnight Express',
              departure: '00:30',
              live: null,
            }),
          ],
        };
      },
    });

    assert.deepEqual(queriedDates, ['2026-12-20', '2026-12-21']);
    assert.equal(result.dataStatus, 'SCHEDULED');
    assert.equal(result.alternatives.length, 1);
    assert.equal(result.alternatives[0].scheduledDeparture, '2026-12-21T00:30:00+05:30');
    assert.equal(result.alternatives[0].connectionBufferMinutes, 45);
    assert.equal(result.alternatives[0].riskLevel, 'LOW');
  });

  it('returns empty alternatives array and ignores incomplete provider records', async () => {
    const input = validateRecommendAlternativesInput(BASE_REQUEST);
    const result = await recommendAlternativeTrains(input, {
      async searchTrainsBetweenStations() {
        return {
          dataStatus: 'SCHEDULED',
          trains: [null, { train: {} }, { train: { number: '11111', name: 'Broken' }, from: {} }],
        };
      },
    });

    assert.deepEqual(result.alternatives, []);
    assert.match(result.message, /No suitable alternative/);
  });
});

describe('POST /recommend-alternatives Lambda Handler', () => {
  it('returns 200, handles OPTIONS/405, and propagates provider/rate-limit errors', async () => {
    const okHandler = createRecommendAlternativesHandler({
      async recommendAlternativeTrains() {
        return {
          dataStatus: 'LIVE',
          transferStation: 'PNBE',
          destinationStation: 'NDLS',
          alternatives: [],
          message: 'No suitable alternative connecting trains found after your expected arrival.',
        };
      },
    });

    const ok = await okHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify(BASE_REQUEST),
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(JSON.parse(ok.body).transferStation, 'PNBE');

    const opt = await okHandler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(opt.statusCode, 204);

    const badMethod = await okHandler({ requestContext: { http: { method: 'GET' } } });
    assert.equal(badMethod.statusCode, 405);

    const rateLimitHandler = createRecommendAlternativesHandler({
      async recommendAlternativeTrains() {
        throw new AppError('Rate limit exceeded', {
          statusCode: 429,
          code: 'RATE_LIMIT_EXCEEDED',
        });
      },
    });
    const rl = await rateLimitHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify(BASE_REQUEST),
    });
    assert.equal(rl.statusCode, 429);
    assert.equal(JSON.parse(rl.body).error, 'RATE_LIMIT_EXCEEDED');
  });
});

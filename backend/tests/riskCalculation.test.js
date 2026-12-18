import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateConnectionRisk,
  classifyRiskLevel,
  RISK_LEVELS,
} from '../src/services/riskService.js';
import {
  parseIsoTimestampWithTimezone,
  validateCalculateRiskInput,
} from '../src/validators/riskValidator.js';
import { ValidationError } from '../src/utils/errors.js';

const BASE_PAYLOAD = {
  scheduledArrival: '2026-12-20T10:00:00+05:30',
  scheduledDeparture: '2026-12-20T11:00:00+05:30',
  estimatedDelayMinutes: 40,
  transferMinutes: 15,
};

function runRisk(overrides = {}) {
  const input = validateCalculateRiskInput({ ...BASE_PAYLOAD, ...overrides });
  return calculateConnectionRisk(input, { dataStatus: 'SAMPLE' });
}

describe('Connection Risk Calculation', () => {
  it('calculates LOW risk (60 gap, 0 delay, 15 transfer -> 45 min)', () => {
    const result = runRisk({ estimatedDelayMinutes: 0, transferMinutes: 15 });
    assert.equal(result.bufferMinutes, 45);
    assert.equal(result.riskLevel, RISK_LEVELS.LOW);
    assert.equal(result.dataStatus, 'SAMPLE');
    assert.match(result.message, /45 minutes remain/);
  });

  it('calculates MEDIUM risk (60 gap, 30 delay, 15 transfer -> 15 min)', () => {
    const result = runRisk({ estimatedDelayMinutes: 30, transferMinutes: 15 });
    assert.equal(result.bufferMinutes, 15);
    assert.equal(result.riskLevel, RISK_LEVELS.MEDIUM);
    assert.match(result.message, /15 minutes remain/);
  });

  it('calculates HIGH risk (60 gap, 40 delay, 15 transfer -> 5 min)', () => {
    const result = runRisk({ estimatedDelayMinutes: 40, transferMinutes: 15 });
    assert.deepEqual(result, {
      bufferMinutes: 5,
      riskLevel: 'HIGH',
      message: 'Only 5 minutes remain after transfer time.',
      dataStatus: 'SAMPLE',
    });
  });

  it('calculates MISSED risk (60 gap, 50 delay, 15 transfer -> -5 min)', () => {
    const result = runRisk({ estimatedDelayMinutes: 50, transferMinutes: 15 });
    assert.equal(result.bufferMinutes, -5);
    assert.equal(result.riskLevel, RISK_LEVELS.MISSED);
    assert.match(result.message, /missed by 5 minutes/);
  });

  it('uses singular minute grammar for 1 min HIGH and -1 min MISSED', () => {
    const highOne = runRisk({ estimatedDelayMinutes: 44, transferMinutes: 15 });
    assert.equal(highOne.bufferMinutes, 1);
    assert.equal(highOne.message, 'Only 1 minute remains after transfer time.');

    const missedOne = runRisk({ estimatedDelayMinutes: 46, transferMinutes: 15 });
    assert.equal(missedOne.bufferMinutes, -1);
    assert.match(missedOne.message, /missed by 1 minute /);
  });

  it('handles exact threshold boundaries (30, 29, 15, 14, 1, 0, -1)', () => {
    assert.equal(classifyRiskLevel(30), 'LOW');
    assert.equal(classifyRiskLevel(29), 'MEDIUM');
    assert.equal(classifyRiskLevel(15), 'MEDIUM');
    assert.equal(classifyRiskLevel(14), 'HIGH');
    assert.equal(classifyRiskLevel(1), 'HIGH');
    assert.equal(classifyRiskLevel(0), 'MISSED');
    assert.equal(classifyRiskLevel(-1), 'MISSED');
  });

  it('handles zero delay and zero transfer time', () => {
    const result = runRisk({ estimatedDelayMinutes: 0, transferMinutes: 0 });
    assert.equal(result.bufferMinutes, 60);
    assert.equal(result.riskLevel, 'LOW');
  });

  it('handles exact 0-minute buffer as MISSED', () => {
    const result = runRisk({ estimatedDelayMinutes: 45, transferMinutes: 15 });
    assert.equal(result.bufferMinutes, 0);
    assert.equal(result.riskLevel, 'MISSED');
    assert.match(result.message, /No buffer remains/);
  });

  it('handles midnight-crossing journeys accurately', () => {
    const overnight = runRisk({
      scheduledArrival: '2026-12-20T23:30:00+05:30',
      scheduledDeparture: '2026-12-21T00:30:00+05:30',
      estimatedDelayMinutes: 30,
      transferMinutes: 15,
    });
    assert.equal(overnight.bufferMinutes, 15);
    assert.equal(overnight.riskLevel, 'MEDIUM');

    const newYear = runRisk({
      scheduledArrival: '2026-12-31T23:45:00+05:30',
      scheduledDeparture: '2027-01-01T00:45:00+05:30',
      estimatedDelayMinutes: 0,
      transferMinutes: 15,
    });
    assert.equal(newYear.bufferMinutes, 45);
    assert.equal(newYear.riskLevel, 'LOW');
  });

  it('handles different timezone offsets accurately', () => {
    // 10:00+05:30 == 04:30Z; 05:30Z is exactly 60 minutes later
    const istToUtc = runRisk({
      scheduledArrival: '2026-12-20T10:00:00+05:30',
      scheduledDeparture: '2026-12-20T05:30:00Z',
      estimatedDelayMinutes: 0,
      transferMinutes: 15,
    });
    assert.equal(istToUtc.bufferMinutes, 45);
    assert.equal(istToUtc.riskLevel, 'LOW');

    // 12:00-05:00 == 17:00Z; 19:00+01:00 == 18:00Z -> 60 minutes gap
    const estToCet = runRisk({
      scheduledArrival: '2026-12-20T12:00:00-05:00',
      scheduledDeparture: '2026-12-20T19:00:00+01:00',
      estimatedDelayMinutes: 40,
      transferMinutes: 15,
    });
    assert.equal(estToCet.bufferMinutes, 5);
    assert.equal(estToCet.riskLevel, 'HIGH');
  });
});

describe('Input Validation', () => {
  it('rejects missing required fields', () => {
    assert.throws(() => validateCalculateRiskInput({}), ValidationError);
    for (const field of Object.keys(BASE_PAYLOAD)) {
      const payload = { ...BASE_PAYLOAD };
      delete payload[field];
      assert.throws(() => validateCalculateRiskInput(payload), (err) => {
        return err instanceof ValidationError && err.message.includes(field);
      });
    }
  });

  it('rejects non-object request payloads', () => {
    for (const bad of [null, undefined, [], 'text', 42]) {
      assert.throws(() => validateCalculateRiskInput(bad), ValidationError);
    }
  });

  it('rejects invalid timestamps, missing offsets, and calendar rollovers', () => {
    const badTimestamps = [
      '2026-12-20T10:00:00',       // missing timezone offset
      '2026-02-30T10:00:00+05:30', // Feb 30 rollover
      '2026-12-20T25:00:00+05:30', // invalid hour
      '2026-12-20T10:61:00+05:30', // invalid minute
      '2026-12-20T10:00:00+15:00', // invalid offset hour
      '2026-12-20T10:00:00+14:30', // invalid +14:30 offset
      'not-a-date',
      '',
    ];

    for (const ts of badTimestamps) {
      assert.throws(() => parseIsoTimestampWithTimezone(ts, 'scheduledArrival'), ValidationError);
    }
  });

  it('rejects scheduledDeparture earlier than scheduledArrival', () => {
    assert.throws(
      () =>
        validateCalculateRiskInput({
          ...BASE_PAYLOAD,
          scheduledArrival: '2026-12-20T23:30:00+05:30',
          scheduledDeparture: '2026-12-20T00:30:00+05:30',
        }),
      ValidationError
    );
  });

  it('rejects negative delay and negative transfer values', () => {
    assert.throws(
      () => validateCalculateRiskInput({ ...BASE_PAYLOAD, estimatedDelayMinutes: -1 }),
      ValidationError
    );
    assert.throws(
      () => validateCalculateRiskInput({ ...BASE_PAYLOAD, transferMinutes: -5 }),
      ValidationError
    );
  });

  it('rejects invalid numeric types and non-finite numbers', () => {
    for (const bad of ['40', true, false, NaN, Infinity, -Infinity, {}, []]) {
      assert.throws(
        () => validateCalculateRiskInput({ ...BASE_PAYLOAD, estimatedDelayMinutes: bad }),
        ValidationError
      );
      assert.throws(
        () => validateCalculateRiskInput({ ...BASE_PAYLOAD, transferMinutes: bad }),
        ValidationError
      );
    }
  });
});

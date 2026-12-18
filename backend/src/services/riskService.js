import { getConfig } from '../config/env.js';

export const RISK_LEVELS = Object.freeze({
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  MISSED: 'MISSED',
});

/**
 * Project-defined illustrative thresholds (not official railway safety standards):
 * - buffer >= 30            -> LOW
 * - 15 <= buffer < 30       -> MEDIUM
 * - 0 < buffer < 15         -> HIGH
 * - buffer <= 0             -> MISSED
 */
export function classifyRiskLevel(bufferMinutes) {
  if (bufferMinutes >= 30) return RISK_LEVELS.LOW;
  if (bufferMinutes >= 15) return RISK_LEVELS.MEDIUM;
  if (bufferMinutes > 0) return RISK_LEVELS.HIGH;
  return RISK_LEVELS.MISSED;
}

export function buildRiskMessage(bufferMinutes, riskLevel) {
  if (riskLevel === RISK_LEVELS.MISSED) {
    const shortBy = Math.abs(bufferMinutes);
    return shortBy === 0
      ? 'No buffer remains after delay and transfer time. Connection is likely missed.'
      : `Connection missed by ${shortBy} minute${shortBy === 1 ? '' : 's'} after delay and transfer time.`;
  }

  if (riskLevel === RISK_LEVELS.HIGH) {
    return `Only ${bufferMinutes} minute${bufferMinutes === 1 ? ' remains' : 's remain'} after transfer time.`;
  }

  if (riskLevel === RISK_LEVELS.MEDIUM) {
    return `${bufferMinutes} minutes remain after transfer time. Monitor for additional delays.`;
  }

  return `${bufferMinutes} minutes remain after transfer time. Connection looks comfortable.`;
}

/**
 * Pure business logic for train connection risk calculation.
 * Independent of AWS Lambda events/context for direct unit testing.
 */
export function calculateConnectionRisk(input, options = {}) {
  const {
    arrivalEpochMs,
    departureEpochMs,
    estimatedDelayMinutes,
    transferMinutes,
  } = input;

  const scheduledGapMinutes = (departureEpochMs - arrivalEpochMs) / 60_000;
  const rawBufferMinutes = scheduledGapMinutes - estimatedDelayMinutes - transferMinutes;
  // Normalize floating-point noise (e.g. fractional minutes) cleanly
  const bufferMinutes = Number.isInteger(rawBufferMinutes)
    ? rawBufferMinutes
    : Number(rawBufferMinutes.toFixed(2));

  const riskLevel = classifyRiskLevel(bufferMinutes);
  const message = buildRiskMessage(bufferMinutes, riskLevel);
  const dataStatus = options.dataStatus || getConfig().dataStatus;

  return {
    bufferMinutes,
    riskLevel,
    message,
    dataStatus,
  };
}

import { ValidationError } from '../utils/errors.js';

const ISO_WITH_TZ_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

const MAX_DELAY_MINUTES = 10080; // 7 days sanity cap
const MAX_TRANSFER_MINUTES = 1440; // 24 hours sanity cap

/**
 * Strictly parse an ISO-8601 timestamp string that includes an explicit
 * timezone offset ("Z" or "±HH:MM"). Rejects calendar rollovers (e.g. Feb 30)
 * and ambiguous local timestamps without offsets.
 *
 * Returns UTC epoch milliseconds.
 */
export function parseIsoTimestampWithTimezone(value, fieldName) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ValidationError(`${fieldName} must be a non-empty ISO-8601 timestamp string.`, {
      field: fieldName,
    });
  }

  const trimmed = value.trim();
  const match = ISO_WITH_TZ_REGEX.exec(trimmed);
  if (!match) {
    throw new ValidationError(
      `${fieldName} must be a valid ISO-8601 timestamp with an explicit timezone offset (e.g. 2026-12-20T10:00:00+05:30 or Z).`,
      { field: fieldName }
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const millisecond = match[7] ? Number(match[7].padEnd(3, '0')) : 0;
  const tzToken = match[8];

  // Validate calendar date and clock time without silent JS Date rollovers
  const baseUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const check = new Date(baseUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    throw new ValidationError(`${fieldName} contains an invalid calendar date or time.`, {
      field: fieldName,
    });
  }

  let offsetMinutes = 0;
  if (tzToken !== 'Z') {
    const sign = match[9] === '+' ? 1 : -1;
    const offsetHours = Number(match[10]);
    const offsetMins = Number(match[11]);

    if (offsetHours > 14 || offsetMins > 59 || (offsetHours === 14 && offsetMins > 0)) {
      throw new ValidationError(`${fieldName} contains an invalid timezone offset.`, {
        field: fieldName,
      });
    }

    offsetMinutes = sign * (offsetHours * 60 + offsetMins);
  }

  return baseUtcMs - offsetMinutes * 60_000;
}

function validateNonNegativeMinutes(value, fieldName, maxValue) {
  if (value === undefined || value === null) {
    throw new ValidationError(`${fieldName} is required.`, { field: fieldName });
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${fieldName} must be a valid finite number.`, {
      field: fieldName,
    });
  }
  if (value < 0) {
    throw new ValidationError(`${fieldName} cannot be negative.`, { field: fieldName });
  }
  if (value > maxValue) {
    throw new ValidationError(`${fieldName} cannot exceed ${maxValue} minutes.`, {
      field: fieldName,
    });
  }
  return value;
}

export function validateCalculateRiskInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const {
    scheduledArrival,
    scheduledDeparture,
    expectedDeparture,
    estimatedDelayMinutes,
    transferMinutes,
  } = payload;

  const missingFields = [];
  if (scheduledArrival === undefined || scheduledArrival === null || scheduledArrival === '') {
    missingFields.push('scheduledArrival');
  }
  if (scheduledDeparture === undefined || scheduledDeparture === null || scheduledDeparture === '') {
    missingFields.push('scheduledDeparture');
  }
  if (estimatedDelayMinutes === undefined || estimatedDelayMinutes === null) {
    missingFields.push('estimatedDelayMinutes');
  }
  if (transferMinutes === undefined || transferMinutes === null) {
    missingFields.push('transferMinutes');
  }

  if (missingFields.length > 0) {
    throw new ValidationError(
      `Missing required field(s): ${missingFields.join(', ')}.`,
      { missingFields }
    );
  }

  const arrivalEpochMs = parseIsoTimestampWithTimezone(scheduledArrival, 'scheduledArrival');
  const departureEpochMs = parseIsoTimestampWithTimezone(scheduledDeparture, 'scheduledDeparture');

  if (departureEpochMs < arrivalEpochMs) {
    throw new ValidationError(
      'scheduledDeparture must be on or after scheduledArrival (include the next date for midnight-crossing journeys).',
      { field: 'scheduledDeparture' }
    );
  }

  const validatedDelay = validateNonNegativeMinutes(
    estimatedDelayMinutes,
    'estimatedDelayMinutes',
    MAX_DELAY_MINUTES
  );
  const validatedTransfer = validateNonNegativeMinutes(
    transferMinutes,
    'transferMinutes',
    MAX_TRANSFER_MINUTES
  );

  let validatedExpectedDeparture = null;
  let expectedDepartureEpochMs = null;
  if (expectedDeparture !== undefined && expectedDeparture !== null && expectedDeparture !== '') {
    expectedDepartureEpochMs = parseIsoTimestampWithTimezone(
      expectedDeparture,
      'expectedDeparture'
    );
    validatedExpectedDeparture = expectedDeparture.trim();
  }

  return {
    scheduledArrival: scheduledArrival.trim(),
    scheduledDeparture: scheduledDeparture.trim(),
    ...(validatedExpectedDeparture
      ? { expectedDeparture: validatedExpectedDeparture, expectedDepartureEpochMs }
      : {}),
    arrivalEpochMs,
    departureEpochMs,
    estimatedDelayMinutes: validatedDelay,
    transferMinutes: validatedTransfer,
  };
}

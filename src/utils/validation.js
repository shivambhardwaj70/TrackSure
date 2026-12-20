import { crossesMidnight, diffMinutes, toIsoWithOffset } from './time.js';

const MAX_DELAY_MINUTES = 1440; // 24 hours sanity cap
const MAX_TRANSFER_MINUTES = 360; // 6 hours sanity cap

function parseDelayMinutes(rawValue, label, max, allowNegative = false) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return { error: `${label} is required.` };
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num)) {
    return { error: `${label} must be a valid number.` };
  }
  if (!allowNegative && num < 0) {
    return { error: `${label} cannot be negative.` };
  }
  if (!Number.isInteger(num)) {
    return { error: `${label} must be a whole number of minutes.` };
  }
  if (num > max || num < -max) {
    return { error: `${label} cannot exceed ${max} minutes.` };
  }
  return { value: num };
}

function isValidDateString(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validateJourneyForm(values, options = {}) {
  const errors = {};

  if (!values.sourceStation.trim()) {
    errors.sourceStation = 'Source station is required.';
  }
  if (!values.destinationStation.trim()) {
    errors.destinationStation = 'Destination station is required.';
  }
  if (!values.transferStation.trim()) {
    errors.transferStation = 'Transfer station is required.';
  }
  if (!values.journeyDate || !isValidDateString(values.journeyDate)) {
    errors.journeyDate = 'Enter a valid journey date.';
  }

  if (!values.firstTrainNumber.trim()) {
    errors.firstTrainNumber = 'First train number is required.';
  }
  if (!values.firstTrainName.trim()) {
    errors.firstTrainName = 'First train name is required.';
  }
  if (!values.arrivalDate || !isValidDateString(values.arrivalDate)) {
    errors.arrivalDate = 'Enter a valid arrival date.';
  }
  if (!values.arrivalTime) {
    errors.arrivalTime = 'Scheduled arrival time is required.';
  }

  const delayResult = parseDelayMinutes(
    values.estimatedDelayMinutes,
    'Estimated delay',
    MAX_DELAY_MINUTES,
    Boolean(options.allowNegativeDelay)
  );
  if (delayResult.error) {
    errors.estimatedDelayMinutes = delayResult.error;
  }

  if (!values.secondTrainNumber.trim()) {
    errors.secondTrainNumber = 'Second train number is required.';
  }
  if (!values.secondTrainName.trim()) {
    errors.secondTrainName = 'Second train name is required.';
  }
  if (!values.departureDate || !isValidDateString(values.departureDate)) {
    errors.departureDate = 'Enter a valid departure date.';
  }
  if (!values.departureTime) {
    errors.departureTime = 'Scheduled departure time is required.';
  }

  const transferResult = parseDelayMinutes(
    values.transferMinutes,
    'Transfer duration',
    MAX_TRANSFER_MINUTES,
    false
  );
  if (transferResult.error) {
    errors.transferMinutes = transferResult.error;
  }

  const scheduledArrival = toIsoWithOffset(
    values.arrivalDate,
    values.arrivalTime,
    values.timezoneOffset
  );
  const scheduledDeparture = toIsoWithOffset(
    values.departureDate,
    values.departureTime,
    values.timezoneOffset
  );

  if (values.arrivalDate && values.arrivalTime && !scheduledArrival) {
    errors.arrivalTime = 'Invalid arrival date or time.';
  }
  if (values.departureDate && values.departureTime && !scheduledDeparture) {
    errors.departureTime = 'Invalid departure date or time.';
  }

  let scheduledGapMinutes = null;
  if (scheduledArrival && scheduledDeparture) {
    scheduledGapMinutes = diffMinutes(scheduledArrival, scheduledDeparture);
    if (scheduledGapMinutes === null) {
      errors.departureDate = 'Could not compare arrival and departure times.';
    } else if (scheduledGapMinutes < 0) {
      errors.departureDate =
        'Scheduled departure must be after scheduled arrival (update the date if crossing midnight).';
    }
  }

  const isValid = Object.keys(errors).length === 0;

  return {
    isValid,
    errors,
    metadata: {
      scheduledArrival,
      scheduledDeparture,
      scheduledGapMinutes,
      estimatedDelayMinutes: delayResult.value ?? null,
      transferMinutes: transferResult.value ?? null,
      isMidnightCrossing: crossesMidnight(values.arrivalDate, values.departureDate),
    },
  };
}

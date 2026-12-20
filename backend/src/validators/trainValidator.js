import { ValidationError } from '../utils/errors.js';
import { parseIsoTimestampWithTimezone } from './riskValidator.js';

const TRAIN_NUMBER_REGEX = /^\d{5}$/;
const STATION_CODE_REGEX = /^[A-Za-z0-9]{1,10}$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function validateTrainNumber(rawTrainNumber) {
  if (typeof rawTrainNumber !== 'string' || !rawTrainNumber.trim()) {
    throw new ValidationError('trainNumber is required.', { field: 'trainNumber' });
  }

  const normalized = rawTrainNumber.trim();
  if (!TRAIN_NUMBER_REGEX.test(normalized)) {
    throw new ValidationError('trainNumber must be a valid 5-digit train number (e.g. 12919).', {
      field: 'trainNumber',
    });
  }

  return normalized;
}

export function validateOptionalDate(rawDate) {
  if (rawDate === undefined || rawDate === null || rawDate === '') {
    return null;
  }

  if (typeof rawDate !== 'string') {
    throw new ValidationError('date must be a string in YYYY-MM-DD format.', { field: 'date' });
  }

  const trimmed = rawDate.trim();
  const match = DATE_REGEX.exec(trimmed);
  if (!match) {
    throw new ValidationError('date must be in YYYY-MM-DD format (e.g. 2026-12-20).', {
      field: 'date',
    });
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new ValidationError('date is not a valid calendar date.', { field: 'date' });
  }

  return trimmed;
}

export function validateRequiredDate(rawDate, fieldName = 'journeyDate') {
  if (typeof rawDate !== 'string' || !rawDate.trim()) {
    throw new ValidationError(`${fieldName} is required in YYYY-MM-DD format.`, {
      field: fieldName,
    });
  }
  const trimmed = rawDate.trim();
  const match = DATE_REGEX.exec(trimmed);
  if (!match) {
    throw new ValidationError(`${fieldName} must be in YYYY-MM-DD format (e.g. 2026-12-20).`, {
      field: fieldName,
    });
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new ValidationError(`${fieldName} is not a valid calendar date.`, {
      field: fieldName,
    });
  }

  return trimmed;
}

export function validateTransferStation(rawStation) {
  if (typeof rawStation !== 'string' || !rawStation.trim()) {
    throw new ValidationError('transferStation is required.', { field: 'transferStation' });
  }
  const trimmed = rawStation.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new ValidationError('transferStation must be between 2 and 80 characters.', {
      field: 'transferStation',
    });
  }
  return trimmed;
}

const VALID_DELAY_MODES = new Set(['arrival', 'departure']);

export function validateCalculateDelayInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const trainNumber = validateTrainNumber(payload.trainNumber);
  const transferStation = validateTransferStation(payload.transferStation);
  const journeyDate = validateRequiredDate(payload.journeyDate, 'journeyDate');

  let mode = 'arrival';
  if (payload.mode !== undefined && payload.mode !== null && payload.mode !== '') {
    if (typeof payload.mode !== 'string') {
      throw new ValidationError('mode must be "arrival" or "departure".', { field: 'mode' });
    }
    const normalizedMode = payload.mode.trim().toLowerCase();
    if (!VALID_DELAY_MODES.has(normalizedMode)) {
      throw new ValidationError('mode must be either "arrival" or "departure".', { field: 'mode' });
    }
    mode = normalizedMode;
  }

  return {
    trainNumber,
    transferStation,
    journeyDate,
    mode,
  };
}

export function validateStationCode(rawCode, fieldName) {
  if (typeof rawCode !== 'string' || !rawCode.trim()) {
    throw new ValidationError(`${fieldName} is required.`, { field: fieldName });
  }
  const normalized = rawCode.trim().toUpperCase();
  if (!STATION_CODE_REGEX.test(normalized)) {
    throw new ValidationError(
      `${fieldName} must be a valid station code (1–10 alphanumeric characters, e.g. PNBE).`,
      { field: fieldName }
    );
  }
  return normalized;
}

export function validateRecommendAlternativesInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const incomingTrainNumber = validateTrainNumber(payload.incomingTrainNumber);
  const transferStation = validateStationCode(payload.transferStation, 'transferStation');
  const destinationStation = validateStationCode(
    payload.destinationStation,
    'destinationStation'
  );

  if (transferStation === destinationStation) {
    throw new ValidationError(
      'destinationStation must be different from transferStation.',
      { field: 'destinationStation' }
    );
  }

  const journeyDate = validateRequiredDate(payload.journeyDate, 'journeyDate');
  const expectedArrivalEpochMs = parseIsoTimestampWithTimezone(
    payload.expectedArrival,
    'expectedArrival'
  );

  const minTransfer = payload.minimumTransferMinutes;
  if (
    typeof minTransfer !== 'number' ||
    !Number.isFinite(minTransfer) ||
    minTransfer < 0 ||
    minTransfer > 1440
  ) {
    throw new ValidationError(
      'minimumTransferMinutes must be a finite number between 0 and 1440.',
      { field: 'minimumTransferMinutes' }
    );
  }

  return {
    incomingTrainNumber,
    transferStation,
    destinationStation,
    journeyDate,
    expectedArrival: payload.expectedArrival.trim(),
    expectedArrivalEpochMs,
    minimumTransferMinutes: minTransfer,
  };
}

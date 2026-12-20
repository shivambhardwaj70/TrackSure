import { ValidationError } from '../utils/errors.js';

const TRAIN_NUMBER_REGEX = /^\d{5}$/;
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

export const DEFAULT_TIMEZONE_OFFSET = '+05:30';

export const TIMEZONE_OPTIONS = [
  { value: '+05:30', label: 'IST (UTC+05:30)' },
  { value: '+00:00', label: 'UTC (UTC+00:00)' },
  { value: '+01:00', label: 'CET (UTC+01:00)' },
  { value: '+04:00', label: 'GST (UTC+04:00)' },
  { value: '+08:00', label: 'SGT (UTC+08:00)' },
  { value: '-05:00', label: 'EST (UTC-05:00)' },
  { value: '-08:00', label: 'PST (UTC-08:00)' },
];

/**
 * Combine YYYY-MM-DD, HH:mm, and an explicit offset (+HH:mm / -HH:mm)
 * into an ISO-8601 timestamp string, e.g. "2026-12-20T10:00:00+05:30".
 */
export function toIsoWithOffset(dateStr, timeStr, offset = DEFAULT_TIMEZONE_OFFSET) {
  if (!dateStr || !timeStr) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) return null;
  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  const candidate = `${dateStr}T${normalizedTime}${offset}`;
  const parsed = Date.parse(candidate);
  if (Number.isNaN(parsed)) return null;
  return candidate;
}

/**
 * Difference in minutes: (laterIso - earlierIso).
 * Returns null if either timestamp is invalid.
 */
export function diffMinutes(earlierIso, laterIso) {
  const start = Date.parse(earlierIso);
  const end = Date.parse(laterIso);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.round((end - start) / 60000);
}

/**
 * Returns true if departure date is strictly after arrival date
 * (journey connection crosses midnight).
 */
export function crossesMidnight(arrivalDate, departureDate) {
  if (!arrivalDate || !departureDate) return false;
  return departureDate > arrivalDate;
}

/**
 * Format an ISO-8601 timestamp with its explicit timezone offset for display.
 */
export function formatTimestamp(isoString, fallbackOffset = DEFAULT_TIMEZONE_OFFSET) {
  if (!isoString) return '—';
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2})?([+-]\d{2}:\d{2}|Z)$/.exec(
    isoString
  );
  if (!match) return isoString;
  const [, date, time, tz] = match;
  const tzLabel = tz === 'Z' ? 'UTC' : `UTC${tz || fallbackOffset}`;
  return `${date} · ${time} (${tzLabel})`;
}

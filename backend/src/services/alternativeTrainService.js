import { parseIsoTimestampWithTimezone } from '../validators/riskValidator.js';
import { classifyRiskLevel, RISK_LEVELS } from './riskService.js';
import { DATA_STATUSES, searchTrainsBetweenStations } from './trainService.js';

const RISK_PRIORITY = Object.freeze({
  [RISK_LEVELS.LOW]: 0,
  [RISK_LEVELS.MEDIUM]: 1,
  [RISK_LEVELS.HIGH]: 2,
});

const HH_MM_REGEX = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

function extractDateAndOffset(isoTimestamp) {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}).*?(Z|[+-]\d{2}:\d{2})$/.exec(
    isoTimestamp
  );
  if (!match) {
    return { date: null, hour: 0, offset: '+05:30' };
  }
  return {
    date: match[1],
    hour: Number(match[2]),
    offset: match[4],
  };
}

function addDays(dateStr, days) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveDepartureTimestamp(rawDeparture, searchDate, offset) {
  if (typeof rawDeparture !== 'string' || !rawDeparture.trim()) {
    return null;
  }
  const trimmed = rawDeparture.trim();

  // Already an ISO-8601 timestamp with explicit timezone
  try {
    const epochMs = parseIsoTimestampWithTimezone(trimmed, 'scheduledDeparture');
    return { iso: trimmed, epochMs };
  } catch {
    // Fall through to HH:mm parsing
  }

  const hhmm = HH_MM_REGEX.exec(trimmed);
  if (!hhmm || !searchDate) {
    return null;
  }

  const hh = Number(hhmm[1]);
  const mm = Number(hhmm[2]);
  const ss = hhmm[3] ? Number(hhmm[3]) : 0;
  if (hh > 23 || mm > 59 || ss > 59) {
    return null;
  }

  const iso = `${searchDate}T${hhmm[1]}:${hhmm[2]}:${hhmm[3] || '00'}${offset}`;
  try {
    const epochMs = parseIsoTimestampWithTimezone(iso, 'scheduledDeparture');
    return { iso, epochMs };
  } catch {
    return null;
  }
}

function buildAlternativeReason(bufferMinutes, riskLevel) {
  if (riskLevel === RISK_LEVELS.LOW) {
    return `Provides a comfortable ${bufferMinutes}-minute buffer after transfer time.`;
  }
  if (riskLevel === RISK_LEVELS.MEDIUM) {
    return `Provides a moderate ${bufferMinutes}-minute buffer after transfer time.`;
  }
  return `Tight ${bufferMinutes}-minute buffer after transfer time; monitor live delays closely.`;
}

function evaluateCandidateTrain(candidate, searchDate, offset, input) {
  if (!candidate || typeof candidate !== 'object') return null;

  const trainMeta = candidate.train && typeof candidate.train === 'object' ? candidate.train : candidate;
  const fromStop = candidate.from && typeof candidate.from === 'object' ? candidate.from : null;
  const toStop = candidate.to && typeof candidate.to === 'object' ? candidate.to : null;

  const trainNumber = String(trainMeta.number || trainMeta.trainNumber || '').trim();
  const trainName = String(trainMeta.name || trainMeta.trainName || '').trim();
  if (!trainNumber || !trainName) return null;

  // Never recommend the incoming train itself
  if (trainNumber === input.incomingTrainNumber) return null;

  if (!fromStop || !toStop) return null;

  const fromCode = String(fromStop.code || fromStop.stationCode || '').trim().toUpperCase();
  const toCode = String(toStop.code || toStop.stationCode || '').trim().toUpperCase();

  // Verify transfer station and destination station match, and train halts at transfer
  if (fromCode !== input.transferStation || toCode !== input.destinationStation) {
    return null;
  }
  if (fromStop.isHalt === false) {
    return null;
  }

  // Verify destination is after transfer station when sequence numbers are present
  if (
    typeof fromStop.sequence === 'number' &&
    typeof toStop.sequence === 'number' &&
    toStop.sequence <= fromStop.sequence
  ) {
    return null;
  }

  const rawDeparture =
    fromStop.departure || fromStop.scheduledDeparture || candidate.scheduledDeparture;
  const departure = resolveDepartureTimestamp(rawDeparture, searchDate, offset);
  if (!departure) return null;

  // Exclude trains departing before incoming train is expected to arrive
  if (departure.epochMs < input.expectedArrivalEpochMs) {
    return null;
  }

  const gapMinutes = Math.round((departure.epochMs - input.expectedArrivalEpochMs) / 60_000);
  const connectionBufferMinutes = gapMinutes - input.minimumTransferMinutes;
  const riskLevel = classifyRiskLevel(connectionBufferMinutes);

  // Exclude MISSED / insufficient buffers
  if (riskLevel === RISK_LEVELS.MISSED) {
    return null;
  }

  return {
    trainNumber,
    trainName,
    scheduledDeparture: departure.iso,
    departureEpochMs: departure.epochMs,
    connectionBufferMinutes,
    riskLevel,
    reason: buildAlternativeReason(connectionBufferMinutes, riskLevel),
  };
}

/**
 * Find and rank safer alternative connecting trains departing from transferStation
 * towards destinationStation after expectedArrival + minimumTransferMinutes.
 */
export async function recommendAlternativeTrains(input, options = {}) {
  const searchFn = options.searchTrainsBetweenStations || searchTrainsBetweenStations;
  const { date: arrivalDate, hour: arrivalHour, offset } = extractDateAndOffset(
    input.expectedArrival
  );
  const primaryDate = arrivalDate || input.journeyDate;

  const primaryResponse = await searchFn(
    input.transferStation,
    input.destinationStation,
    primaryDate,
    options
  );

  const searchBatches = [{ date: primaryDate, response: primaryResponse }];

  // Also check next day for late-evening arrivals or if primary date yielded no LOW/MEDIUM options
  const nextDate = addDays(primaryDate, 1);
  const shouldCheckNextDay = arrivalHour >= 18 || (primaryResponse.trains || []).length === 0;
  if (shouldCheckNextDay) {
    const nextResponse = await searchFn(
      input.transferStation,
      input.destinationStation,
      nextDate,
      options
    );
    searchBatches.push({ date: nextDate, response: nextResponse });
  }

  const seen = new Set();
  const rankedCandidates = [];

  for (const batch of searchBatches) {
    for (const rawTrain of batch.response.trains || []) {
      const evaluated = evaluateCandidateTrain(rawTrain, batch.date, offset, input);
      if (!evaluated) continue;

      const dedupeKey = `${evaluated.trainNumber}#${evaluated.scheduledDeparture}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      rankedCandidates.push(evaluated);
    }
  }

  rankedCandidates.sort((a, b) => {
    const riskDiff = (RISK_PRIORITY[a.riskLevel] ?? 99) - (RISK_PRIORITY[b.riskLevel] ?? 99);
    if (riskDiff !== 0) return riskDiff;
    return a.departureEpochMs - b.departureEpochMs;
  });

  const alternatives = rankedCandidates.map(({ departureEpochMs: _omit, ...rest }) => rest);

  const hasLive = searchBatches.some(
    (b) => b.response.dataStatus === DATA_STATUSES.LIVE
  );
  const hasSample = searchBatches.some(
    (b) => b.response.dataStatus === DATA_STATUSES.SAMPLE
  );
  const dataStatus = hasSample
    ? DATA_STATUSES.SAMPLE
    : hasLive
      ? DATA_STATUSES.LIVE
      : DATA_STATUSES.SCHEDULED;

  return {
    dataStatus,
    transferStation: input.transferStation,
    destinationStation: input.destinationStation,
    alternatives,
    message:
      alternatives.length > 0
        ? `Found ${alternatives.length} alternative connecting train${alternatives.length === 1 ? '' : 's'}.`
        : 'No suitable alternative connecting trains found after your expected arrival.',
  };
}

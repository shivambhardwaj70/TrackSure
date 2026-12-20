import { AppError, ValidationError } from '../utils/errors.js';
import { parseIsoTimestampWithTimezone } from '../validators/riskValidator.js';
import { DATA_STATUSES, getTrainStatus } from './trainService.js';

function isValidIsoWithTimezone(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    parseIsoTimestampWithTimezone(value, 'timestamp');
    return true;
  } catch {
    return false;
  }
}

/**
 * Match transferStation against the train's route stations.
 * Priority: exact stationCode (case-insensitive) -> exact stationName -> partial stationName.
 * Rejects ambiguous station name matches and non-halting pass-through stations.
 */
export function findTransferStationStop(stations, transferStation, trainNumber) {
  if (!Array.isArray(stations) || stations.length === 0) {
    throw new AppError(
      `Timetable information is unavailable for train ${trainNumber}.`,
      {
        statusCode: 422,
        code: 'MISSING_TIMETABLE',
      }
    );
  }

  const query = transferStation.trim().toLowerCase();

  // 1. Exact station code match (preferring halting stops if duplicates exist)
  const codeMatches = stations.filter(
    (stop) => typeof stop.stationCode === 'string' && stop.stationCode.trim().toLowerCase() === query
  );
  if (codeMatches.length === 1) {
    return assertHaltingStop(codeMatches[0], trainNumber);
  }
  if (codeMatches.length > 1) {
    const halting = codeMatches.filter((stop) => stop.isHalt !== false);
    if (halting.length === 1) {
      return assertHaltingStop(halting[0], trainNumber);
    }
    throw new ValidationError(
      `Multiple stops match station code "${transferStation}".`,
      { field: 'transferStation' }
    );
  }

  // 2. Exact station name match
  const exactNameMatches = stations.filter(
    (stop) => typeof stop.stationName === 'string' && stop.stationName.trim().toLowerCase() === query
  );
  if (exactNameMatches.length === 1) {
    return assertHaltingStop(exactNameMatches[0], trainNumber);
  }
  if (exactNameMatches.length > 1) {
    throw new ValidationError(
      `Ambiguous transferStation "${transferStation}". Please use the exact station code.`,
      {
        field: 'transferStation',
        candidates: exactNameMatches.map((s) => ({
          stationCode: s.stationCode,
          stationName: s.stationName,
        })),
      }
    );
  }

  // 3. Partial station name match (only when unambiguous among halting stops)
  const haltingStops = stations.filter((stop) => stop.isHalt !== false);
  const partialMatches = haltingStops.filter(
    (stop) =>
      typeof stop.stationName === 'string' && stop.stationName.trim().toLowerCase().includes(query)
  );
  if (partialMatches.length === 1) {
    return partialMatches[0];
  }
  if (partialMatches.length > 1) {
    throw new ValidationError(
      `Ambiguous transferStation "${transferStation}". Multiple stations match; please specify a station code.`,
      {
        field: 'transferStation',
        candidates: partialMatches.slice(0, 5).map((s) => ({
          stationCode: s.stationCode,
          stationName: s.stationName,
        })),
      }
    );
  }

  throw new AppError(
    `Transfer station "${transferStation}" was not found on train ${trainNumber}'s route.`,
    {
      statusCode: 404,
      code: 'TRANSFER_STATION_NOT_FOUND',
      details: { trainNumber, transferStation },
    }
  );
}

function assertHaltingStop(stop, trainNumber) {
  if (stop.isHalt === false) {
    throw new ValidationError(
      `Train ${trainNumber} does not halt at ${stop.stationName || stop.stationCode} (${stop.stationCode || 'unknown'}).`,
      { field: 'transferStation' }
    );
  }
  return stop;
}

export function buildDelayMessage(delayMinutes, stationLabel) {
  if (delayMinutes === 0) {
    return `Train is expected to arrive on time at ${stationLabel}.`;
  }
  if (delayMinutes > 0) {
    return `Train is expected to arrive ${delayMinutes} minute${delayMinutes === 1 ? '' : 's'} late at ${stationLabel}.`;
  }
  const earlyBy = Math.abs(delayMinutes);
  return `Train is expected to arrive ${earlyBy} minute${earlyBy === 1 ? '' : 's'} early at ${stationLabel}.`;
}

/**
 * Compute expected incoming train delay at the specific transfer station.
 * Delay = Expected arrival at transfer station - Scheduled arrival at transfer station.
 * Never substitutes train-wide/current-station delay for missing transfer-station ETA.
 */
export async function calculateTransferDelay(
  { trainNumber, transferStation, journeyDate },
  options = {}
) {
  const fetchStatusFn = options.getTrainStatus || getTrainStatus;
  const statusResult = await fetchStatusFn(trainNumber, journeyDate, options);

  const stop = findTransferStationStop(statusResult.stations, transferStation, trainNumber);
  const stationCode = stop.stationCode || transferStation.toUpperCase();
  const stationName = stop.stationName || null;
  const stationLabel = stationName ? `${stationName} (${stationCode})` : stationCode;

  const basePayload = {
    trainNumber: statusResult.trainNumber || trainNumber,
    trainName: statusResult.trainName || null,
    transferStation: stationCode,
    transferStationName: stationName,
    journeyDate,
    scheduledArrival: stop.scheduledArrival || null,
    expectedArrival: null,
    delayMinutes: null,
    source: statusResult.source || 'RailRadar',
    lastUpdated: statusResult.lastUpdated || new Date().toISOString(),
  };

  // Scheduled arrival at transfer station must be a valid ISO-8601 timestamp with timezone
  if (!isValidIsoWithTimezone(stop.scheduledArrival)) {
    return {
      ...basePayload,
      dataStatus: DATA_STATUSES.UNAVAILABLE,
      message: `Scheduled arrival time is unavailable for ${stationLabel}. Please enter arrival and delay manually.`,
    };
  }

  // Never label scheduled-only responses as LIVE or fabricate expectedArrival
  if (
    statusResult.dataStatus === DATA_STATUSES.UNAVAILABLE ||
    statusResult.dataStatus === DATA_STATUSES.SCHEDULED ||
    !isValidIsoWithTimezone(stop.expectedArrival)
  ) {
    const resolvedStatus =
      statusResult.dataStatus === DATA_STATUSES.UNAVAILABLE
        ? DATA_STATUSES.UNAVAILABLE
        : DATA_STATUSES.SCHEDULED;

    return {
      ...basePayload,
      scheduledArrival: stop.scheduledArrival.trim(),
      dataStatus: resolvedStatus,
      message: `Live expected arrival is unavailable for ${stationLabel}; only scheduled time is available. Please enter delay manually.`,
    };
  }

  const scheduledEpochMs = parseIsoTimestampWithTimezone(
    stop.scheduledArrival,
    'scheduledArrival'
  );
  const expectedEpochMs = parseIsoTimestampWithTimezone(
    stop.expectedArrival,
    'expectedArrival'
  );
  const delayMinutes = Math.round((expectedEpochMs - scheduledEpochMs) / 60_000);

  const finalStatus =
    statusResult.dataStatus === DATA_STATUSES.SAMPLE
      ? DATA_STATUSES.SAMPLE
      : DATA_STATUSES.LIVE;

  return {
    ...basePayload,
    scheduledArrival: stop.scheduledArrival.trim(),
    expectedArrival: stop.expectedArrival.trim(),
    delayMinutes,
    dataStatus: finalStatus,
    message: buildDelayMessage(delayMinutes, stationLabel),
  };
}

export function buildDepartureDelayMessage(delayMinutes, stationLabel) {
  if (delayMinutes === 0) {
    return `Train is expected to depart on time from ${stationLabel}.`;
  }
  if (delayMinutes > 0) {
    return `Train is expected to depart ${delayMinutes} minute${delayMinutes === 1 ? '' : 's'} late from ${stationLabel}.`;
  }
  const earlyBy = Math.abs(delayMinutes);
  return `Train is expected to depart ${earlyBy} minute${earlyBy === 1 ? '' : 's'} early from ${stationLabel}.`;
}

/**
 * Compute expected connecting train departure delay at the specific transfer station.
 * Delay = Expected departure at transfer station - Scheduled departure at transfer station.
 * Strictly reads stop.scheduledDeparture and stop.expectedDeparture; never substitutes
 * arrival delay or train-wide delay when departure data is missing.
 */
export async function calculateDepartureDelay(
  { trainNumber, transferStation, journeyDate },
  options = {}
) {
  const fetchStatusFn = options.getTrainStatus || getTrainStatus;
  const statusResult = await fetchStatusFn(trainNumber, journeyDate, options);

  const stop = findTransferStationStop(statusResult.stations, transferStation, trainNumber);
  const stationCode = stop.stationCode || transferStation.toUpperCase();
  const stationName = stop.stationName || null;
  const stationLabel = stationName ? `${stationName} (${stationCode})` : stationCode;

  const basePayload = {
    trainNumber: statusResult.trainNumber || trainNumber,
    trainName: statusResult.trainName || null,
    transferStation: stationCode,
    transferStationName: stationName,
    journeyDate,
    scheduledDeparture: stop.scheduledDeparture || null,
    expectedDeparture: null,
    delayMinutes: null,
    source: statusResult.source || 'RailRadar',
    lastUpdated: statusResult.lastUpdated || new Date().toISOString(),
  };

  if (!isValidIsoWithTimezone(stop.scheduledDeparture)) {
    return {
      ...basePayload,
      dataStatus: DATA_STATUSES.UNAVAILABLE,
      message: `Scheduled departure time is unavailable for ${stationLabel}. Please verify departure time manually.`,
    };
  }

  // Never substitute arrival delay, fabricate expectedDeparture, or mark scheduled-only data as LIVE
  if (
    statusResult.dataStatus === DATA_STATUSES.UNAVAILABLE ||
    statusResult.dataStatus === DATA_STATUSES.SCHEDULED ||
    !isValidIsoWithTimezone(stop.expectedDeparture)
  ) {
    const resolvedStatus =
      statusResult.dataStatus === DATA_STATUSES.UNAVAILABLE
        ? DATA_STATUSES.UNAVAILABLE
        : DATA_STATUSES.SCHEDULED;

    return {
      ...basePayload,
      scheduledDeparture: stop.scheduledDeparture.trim(),
      dataStatus: resolvedStatus,
      message: `Live expected departure is unavailable for ${stationLabel}; only scheduled departure is available.`,
    };
  }

  const scheduledEpochMs = parseIsoTimestampWithTimezone(
    stop.scheduledDeparture,
    'scheduledDeparture'
  );
  const expectedEpochMs = parseIsoTimestampWithTimezone(
    stop.expectedDeparture,
    'expectedDeparture'
  );
  const delayMinutes = Math.round((expectedEpochMs - scheduledEpochMs) / 60_000);

  const finalStatus =
    statusResult.dataStatus === DATA_STATUSES.SAMPLE
      ? DATA_STATUSES.SAMPLE
      : DATA_STATUSES.LIVE;

  return {
    ...basePayload,
    scheduledDeparture: stop.scheduledDeparture.trim(),
    expectedDeparture: stop.expectedDeparture.trim(),
    delayMinutes,
    dataStatus: finalStatus,
    message: buildDepartureDelayMessage(delayMinutes, stationLabel),
  };
}

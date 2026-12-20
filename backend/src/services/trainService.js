import { getConfig } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const DEFAULT_TIMEOUT_MS = 8000;
const PROVIDER_NAME = 'RailRadar';

export const DATA_STATUSES = Object.freeze({
  LIVE: 'LIVE',
  SCHEDULED: 'SCHEDULED',
  SAMPLE: 'SAMPLE',
  UNAVAILABLE: 'UNAVAILABLE',
});

function getProviderConfig(options = {}) {
  const config = getConfig();
  const baseUrl = (options.baseUrl ?? config.trainApiBaseUrl).trim().replace(/\/+$/, '');
  const apiKey = (options.apiKey ?? config.trainApiKey).trim();

  if (!baseUrl || !apiKey) {
    throw new AppError(
      'Train data provider is not configured. Set TRAIN_API_BASE_URL and TRAIN_API_KEY.',
      {
        statusCode: 503,
        code: 'TRAIN_API_NOT_CONFIGURED',
      }
    );
  }

  return { baseUrl, apiKey };
}

function unwrapProviderPayload(rawJson) {
  if (!rawJson || typeof rawJson !== 'object' || Array.isArray(rawJson)) {
    throw new AppError('Train data provider returned an invalid response structure.', {
      statusCode: 502,
      code: 'INVALID_PROVIDER_RESPONSE',
    });
  }

  if (rawJson.success === false && rawJson.error) {
    const errMsg =
      typeof rawJson.error === 'string'
        ? rawJson.error
        : rawJson.error?.message || 'Train data provider rejected the request.';
    throw new AppError(errMsg, {
      statusCode: 502,
      code: 'PROVIDER_ERROR',
    });
  }

  return rawJson.data && typeof rawJson.data === 'object' ? rawJson.data : rawJson;
}

async function fetchFromProvider(path, options = {}) {
  const { baseUrl, apiKey } = getProviderConfig(options);
  const fetchFn = options.fetchFn || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (typeof fetchFn !== 'function') {
    throw new AppError('Fetch API is not available in this runtime.', {
      statusCode: 500,
      code: 'RUNTIME_ERROR',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchFn(`${baseUrl}${path}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AppError('Train data provider request timed out.', {
        statusCode: 504,
        code: 'PROVIDER_TIMEOUT',
      });
    }
    throw new AppError('Unable to reach train data provider.', {
      statusCode: 502,
      code: 'PROVIDER_UNAVAILABLE',
    });
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError('Train data provider authentication failed.', {
      statusCode: 502,
      code: 'PROVIDER_AUTH_ERROR',
    });
  }
  if (response.status === 404) {
    throw new AppError('Train information was not found for the given train number.', {
      statusCode: 404,
      code: 'TRAIN_NOT_FOUND',
    });
  }
  if (response.status === 422) {
    throw new AppError('Train is not scheduled to run on the specified date.', {
      statusCode: 422,
      code: 'TRAIN_NOT_RUNNING',
    });
  }
  if (response.status === 429) {
    throw new AppError('Train data provider rate limit or quota exceeded. Please try again later.', {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
    });
  }
  if (!response.ok) {
    throw new AppError(`Train data provider returned HTTP ${response.status}.`, {
      statusCode: 502,
      code: 'PROVIDER_ERROR',
    });
  }

  let parsed;
  try {
    parsed = await response.json();
  } catch {
    throw new AppError('Train data provider returned unreadable JSON.', {
      statusCode: 502,
      code: 'INVALID_PROVIDER_RESPONSE',
    });
  }

  return unwrapProviderPayload(parsed);
}

function normalizeStationStop(stop) {
  if (!stop || typeof stop !== 'object') return null;

  const stationObj = stop.station && typeof stop.station === 'object' ? stop.station : null;
  const scheduledArrival = stop.scheduledArrival || stop.arrival || stop.sta || null;
  const expectedArrival =
    stop.expectedArrival || stop.eta || stop.actualArrival || null;
  const scheduledDeparture = stop.scheduledDeparture || stop.departure || stop.std || null;
  const expectedDeparture =
    stop.expectedDeparture || stop.etd || stop.actualDeparture || null;

  const delayMinutes =
    typeof stop.delayMinutes === 'number'
      ? stop.delayMinutes
      : typeof stop.delayArrival === 'number'
        ? stop.delayArrival
        : typeof stop.delay === 'number'
          ? stop.delay
          : null;

  return {
    stationCode: stop.stationCode || stop.code || stop.station_code || stationObj?.code || null,
    stationName: stop.stationName || stop.name || stop.station_name || stationObj?.name || null,
    isHalt: typeof stop.isHalt === 'boolean' ? stop.isHalt : null,
    status: stop.status || null,
    scheduledArrival,
    expectedArrival,
    scheduledDeparture,
    expectedDeparture,
    delayMinutes,
    platform: stop.platform ?? stop.platformNumber ?? null,
    day: stop.day ?? stop.arrivalDay ?? stop.dayCount ?? null,
    distanceKm: stop.distanceKm ?? stop.distance ?? null,
  };
}

export async function getTrainStatus(trainNumber, date = null, options = {}) {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  const data = await fetchFromProvider(
    `/v1/trains/${encodeURIComponent(trainNumber)}/live${query}`,
    options
  );

  const rawStations = Array.isArray(data.stations)
    ? data.stations
    : Array.isArray(data.route)
      ? data.route
      : Array.isArray(data.halts)
        ? data.halts
        : [];
  const stations = rawStations.map(normalizeStationStop).filter(Boolean);

  const currentStation =
    data.currentStation && typeof data.currentStation === 'object'
      ? normalizeStationStop(data.currentStation)
      : data.currentStationName || data.currentStationCode
        ? {
            stationCode: data.currentStationCode || null,
            stationName: data.currentStationName || null,
          }
        : null;

  const delayMinutes =
    typeof data.delayMinutes === 'number'
      ? data.delayMinutes
      : typeof data.delay === 'number'
        ? data.delay
        : null;

  const hasLiveSignals =
    data.isLive === true ||
    delayMinutes !== null ||
    currentStation !== null ||
    stations.some((s) => s.expectedArrival !== null || s.delayMinutes !== null);

  const trainMeta = data.train && typeof data.train === 'object' ? data.train : null;
  const trainName = data.trainName || data.name || trainMeta?.trainName || trainMeta?.name || null;

  const hasAnyData =
    Boolean(trainName || data.trainNumber || data.number) ||
    stations.length > 0 ||
    hasLiveSignals;

  const dataStatus = !hasAnyData
    ? DATA_STATUSES.UNAVAILABLE
    : hasLiveSignals
      ? DATA_STATUSES.LIVE
      : DATA_STATUSES.SCHEDULED;

  return {
    trainNumber: String(data.trainNumber || data.number || trainMeta?.trainNumber || trainNumber),
    trainName,
    journeyDate: date || data.journeyDate || data.startDate || data.date || null,
    runningStatus: data.status || data.runningStatus || null,
    delayMinutes,
    currentStation,
    scheduledArrival: data.scheduledArrival || null,
    expectedArrival: data.expectedArrival || data.eta || null,
    stations,
    dataStatus,
    source: PROVIDER_NAME,
    lastUpdated:
      data.lastUpdated || data.lastUpdatedAt || data.updatedAt || new Date().toISOString(),
    message:
      dataStatus === DATA_STATUSES.LIVE
        ? 'Live train running status retrieved.'
        : dataStatus === DATA_STATUSES.SCHEDULED
          ? 'Only scheduled timetable fields were returned; live delay is not available.'
          : 'No reliable live running status is currently available for this train.',
  };
}

export async function getTrainDetails(trainNumber, options = {}) {
  const data = await fetchFromProvider(
    `/v1/trains/${encodeURIComponent(trainNumber)}`,
    options
  );

  const rawRoute = Array.isArray(data.route)
    ? data.route
    : Array.isArray(data.stations)
      ? data.stations
      : Array.isArray(data.schedule)
        ? data.schedule
        : [];
  const route = rawRoute.map(normalizeStationStop).filter(Boolean);

  const trainMeta = data.train && typeof data.train === 'object' ? data.train : null;
  const trainName = data.trainName || data.name || trainMeta?.trainName || trainMeta?.name || null;
  const hasDetails = Boolean(
    trainName || route.length > 0 || data.source || data.destination || trainMeta?.source
  );

  return {
    trainNumber: String(data.trainNumber || data.number || trainMeta?.trainNumber || trainNumber),
    trainName,
    trainType: data.trainType || data.type || trainMeta?.trainType || trainMeta?.type || null,
    sourceStation:
      data.source ||
      data.sourceStation ||
      trainMeta?.source ||
      route[0]?.stationName ||
      null,
    destinationStation:
      data.destination ||
      data.destinationStation ||
      trainMeta?.destination ||
      route[route.length - 1]?.stationName ||
      null,
    runningDays: Array.isArray(data.runningDays)
      ? data.runningDays
      : Array.isArray(trainMeta?.runningDays)
        ? trainMeta.runningDays
        : null,
    route,
    // Train details & timetable are published schedule data, never live telemetry.
    dataStatus: hasDetails ? DATA_STATUSES.SCHEDULED : DATA_STATUSES.UNAVAILABLE,
    source: PROVIDER_NAME,
    lastUpdated:
      data.lastUpdated || data.lastUpdatedAt || data.updatedAt || new Date().toISOString(),
    message: hasDetails
      ? 'Scheduled train details and timetable retrieved.'
      : 'Train details are currently unavailable.',
  };
}

/**
 * Search trains running between two station codes on a given date via RailRadar.
 * Uses GET /v1/trains/between/{from}/{to}?date=YYYY-MM-DD&live=true.
 */
export async function searchTrainsBetweenStations(fromCode, toCode, date, options = {}) {
  const queryParts = [];
  if (date) queryParts.push(`date=${encodeURIComponent(date)}`);
  queryParts.push('live=true');
  const query = `?${queryParts.join('&')}`;

  try {
    const data = await fetchFromProvider(
      `/v1/trains/between/${encodeURIComponent(fromCode)}/${encodeURIComponent(toCode)}${query}`,
      options
    );

    const rawTrains = Array.isArray(data.trains)
      ? data.trains
      : Array.isArray(data)
        ? data
        : [];

    const hasLive = rawTrains.some(
      (item) => item?.live && typeof item.live === 'object'
    );

    return {
      trains: rawTrains,
      dataStatus:
        rawTrains.length === 0
          ? DATA_STATUSES.SCHEDULED
          : hasLive
            ? DATA_STATUSES.LIVE
            : DATA_STATUSES.SCHEDULED,
      source: PROVIDER_NAME,
      lastUpdated:
        data.lastUpdated || data.lastUpdatedAt || new Date().toISOString(),
    };
  } catch (error) {
    // 404 from /trains/between means no trains found for this pair/date
    if (error instanceof AppError && error.statusCode === 404) {
      return {
        trains: [],
        dataStatus: DATA_STATUSES.SCHEDULED,
        source: PROVIDER_NAME,
        lastUpdated: new Date().toISOString(),
      };
    }
    throw error;
  }
}

import axios from 'axios';
import { calculateMockRisk, normalizeRiskLevel } from '../utils/risk.js';
import { diffMinutes } from '../utils/time.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const USE_MOCK_API = String(import.meta.env.VITE_USE_MOCK_API || '').toLowerCase() === 'true';

export const isMockApiMode = () => USE_MOCK_API;

export const apiClient = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const VALID_DATA_STATUSES = new Set([
  'LIVE',
  'SCHEDULED',
  'SAMPLE',
  'STALE',
  'UNAVAILABLE',
  'UNKNOWN',
]);

function normalizeDataStatus(status) {
  if (typeof status !== 'string') return 'UNKNOWN';
  const upper = status.trim().toUpperCase();
  return VALID_DATA_STATUSES.has(upper) ? upper : 'UNKNOWN';
}

function normalizeRiskResponse(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Unexpected response format received from the risk calculation API.');
  }

  // Handle API Gateway proxy stringified body if encountered
  const body =
    typeof data.body === 'string'
      ? (() => {
          try {
            return JSON.parse(data.body);
          } catch {
            throw new Error('API returned an unreadable response body.');
          }
        })()
      : data;

  const { bufferMinutes, riskLevel, message, dataStatus } = body;

  if (typeof bufferMinutes !== 'number' || !Number.isFinite(bufferMinutes)) {
    throw new Error('API response is missing a valid numeric bufferMinutes value.');
  }

  return {
    bufferMinutes,
    riskLevel: normalizeRiskLevel(riskLevel),
    message:
      typeof message === 'string' && message.trim()
        ? message.trim()
        : 'Risk level returned without an explanation message.',
    dataStatus: normalizeDataStatus(dataStatus),
  };
}

function extractApiErrorMessage(error) {
  if (error?.response) {
    const status = error.response.status;
    const serverMsg =
      error.response.data?.message ||
      error.response.data?.error ||
      (typeof error.response.data === 'string' ? error.response.data : '');
    return serverMsg
      ? `Server error (${status}): ${serverMsg}`
      : `Request failed with HTTP status ${status}.`;
  }

  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Please check your connection and try again.';
  }

  if (error?.request) {
    return 'Unable to reach the backend API. Verify the API URL, network connection, or CORS settings.';
  }

  return error?.message || 'An unexpected error occurred while calculating connection risk.';
}

/**
 * Calculate train connection risk via POST /calculate-risk.
 * Development mock mode is strictly gated by VITE_USE_MOCK_API=true.
 */
export async function calculateRisk(payload) {
  const requestBody = {
    scheduledArrival: payload?.scheduledArrival,
    scheduledDeparture: payload?.scheduledDeparture,
    estimatedDelayMinutes: payload?.estimatedDelayMinutes,
    transferMinutes: payload?.transferMinutes,
    ...(typeof payload?.expectedDeparture === 'string' && payload.expectedDeparture.trim()
      ? { expectedDeparture: payload.expectedDeparture.trim() }
      : {}),
  };

  if (USE_MOCK_API) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const scheduledGapMinutes = diffMinutes(
      requestBody.scheduledArrival,
      requestBody.expectedDeparture || requestBody.scheduledDeparture
    );
    return calculateMockRisk({
      scheduledGapMinutes,
      estimatedDelayMinutes: requestBody.estimatedDelayMinutes,
      transferMinutes: requestBody.transferMinutes,
    });
  }

  if (!API_BASE_URL) {
    throw new Error(
      'Backend API URL is not configured. Set VITE_API_BASE_URL in your .env file (or enable VITE_USE_MOCK_API=true for local development).'
    );
  }

  try {
    const response = await apiClient.post('/calculate-risk', requestBody);
    return normalizeRiskResponse(response.data);
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

function unwrapLambdaPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Unexpected response format received from the train data API.');
  }
  if (typeof data.body === 'string') {
    try {
      return JSON.parse(data.body);
    } catch {
      throw new Error('API returned an unreadable response body.');
    }
  }
  return data;
}

export async function fetchTrainDetails(trainNumber) {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured. Set VITE_API_BASE_URL in your .env file.');
  }

  try {
    const response = await apiClient.get(`/train-details/${encodeURIComponent(trainNumber.trim())}`);
    const body = unwrapLambdaPayload(response.data);
    return {
      ...body,
      dataStatus: normalizeDataStatus(body.dataStatus),
    };
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

export async function fetchTrainStatus(trainNumber, date) {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured. Set VITE_API_BASE_URL in your .env file.');
  }

  try {
    const params = date ? { date } : undefined;
    const response = await apiClient.get(`/train-status/${encodeURIComponent(trainNumber.trim())}`, {
      params,
    });
    const body = unwrapLambdaPayload(response.data);
    return {
      ...body,
      dataStatus: normalizeDataStatus(body.dataStatus),
    };
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

export async function calculateDelay({
  trainNumber,
  transferStation,
  journeyDate,
  mode = 'arrival',
}) {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured. Set VITE_API_BASE_URL in your .env file.');
  }

  try {
    const response = await apiClient.post('/calculate-delay', {
      trainNumber: trainNumber.trim(),
      transferStation: transferStation.trim(),
      journeyDate,
      mode,
    });
    const body = unwrapLambdaPayload(response.data);
    return {
      ...body,
      dataStatus: normalizeDataStatus(body.dataStatus),
    };
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

export async function recommendAlternatives({
  incomingTrainNumber,
  transferStation,
  destinationStation,
  journeyDate,
  expectedArrival,
  minimumTransferMinutes,
}) {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured. Set VITE_API_BASE_URL in your .env file.');
  }

  try {
    const response = await apiClient.post('/recommend-alternatives', {
      incomingTrainNumber,
      transferStation,
      destinationStation,
      journeyDate,
      expectedArrival,
      minimumTransferMinutes,
    });
    const body = unwrapLambdaPayload(response.data);
    return {
      ...body,
      dataStatus: normalizeDataStatus(body.dataStatus),
      alternatives: Array.isArray(body.alternatives) ? body.alternatives : [],
    };
  } catch (error) {
    throw new Error(extractApiErrorMessage(error));
  }
}

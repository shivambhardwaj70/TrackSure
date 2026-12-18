import { getConfig } from '../config/env.js';

export function buildCorsHeaders() {
  const { allowedOrigin } = getConfig();
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  };
}

export function jsonResponse(statusCode, payload, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      ...buildCorsHeaders(),
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  };
}

export function successResponse(data, statusCode = 200) {
  return jsonResponse(statusCode, data);
}

export function errorResponse(error) {
  const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
  const code = error?.code || 'INTERNAL_ERROR';
  const message =
    statusCode >= 500
      ? 'An unexpected internal server error occurred.'
      : error?.message || 'Request could not be processed.';

  const body = {
    error: code,
    message,
    ...(statusCode < 500 && error?.details ? { details: error.details } : {}),
  };

  return jsonResponse(statusCode, body);
}

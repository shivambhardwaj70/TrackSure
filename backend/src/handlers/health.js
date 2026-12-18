import { getConfig } from '../config/env.js';
import { jsonResponse, successResponse } from '../utils/response.js';

function getHttpMethod(event) {
  return (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    'GET'
  ).toUpperCase();
}

export async function handler(event) {
  if (getHttpMethod(event) === 'OPTIONS') {
    return jsonResponse(204, '');
  }

  const { nodeEnv, dataStatus } = getConfig();

  return successResponse(
    {
      status: 'ok',
      service: 'fog-mode-backend',
      environment: nodeEnv,
      dataStatus,
      timestamp: new Date().toISOString(),
    },
    200
  );
}

const VALID_DATA_STATUSES = new Set(['LIVE', 'SAMPLE', 'STALE', 'UNKNOWN']);

function normalizeDataStatus(raw) {
  const value = String(raw || 'SAMPLE').trim().toUpperCase();
  return VALID_DATA_STATUSES.has(value) ? value : 'SAMPLE';
}

export function getConfig() {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    allowedOrigin: (process.env.ALLOWED_ORIGIN || 'http://localhost:5173').trim(),
    dataStatus: normalizeDataStatus(process.env.DATA_STATUS),
    logLevel: (process.env.LOG_LEVEL || 'info').trim().toLowerCase(),
    tableName: (process.env.TABLE_NAME || '').trim(),
    dynamodbEndpoint: (process.env.DYNAMODB_ENDPOINT || '').trim(),
    trainApiBaseUrl: (process.env.TRAIN_API_BASE_URL || '').trim().replace(/\/+$/, ''),
    trainApiKey: (process.env.TRAIN_API_KEY || '').trim(),
  };
}

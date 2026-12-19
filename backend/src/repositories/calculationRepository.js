import { randomUUID } from 'node:crypto';
import { getConfig } from '../config/env.js';
import { AppError, ValidationError } from '../utils/errors.js';

const HISTORY_PARTITION_KEY = 'CALC';
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const LOCAL_DYNAMODB_REGION = 'ap-south-1';

let cachedDocClient = null;
let cachedCommands = null;
let cachedEndpoint = null;

/**
 * Build DynamoDBClient constructor options.
 * Uses local endpoint, region, and dummy credentials only when DYNAMODB_ENDPOINT is set.
 * Returns {} otherwise so deployed Lambda functions use their IAM execution role.
 */
export function buildDynamoClientConfig(dynamodbEndpoint) {
  const endpoint = typeof dynamodbEndpoint === 'string' ? dynamodbEndpoint.trim() : '';
  if (!endpoint) {
    return {};
  }

  return {
    endpoint,
    region: LOCAL_DYNAMODB_REGION,
    credentials: {
      accessKeyId: 'local',
      secretAccessKey: 'local',
    },
  };
}

/**
 * Reset cached DynamoDB Document Client (used by tests).
 */
export function resetDynamoClientCache() {
  cachedDocClient = null;
  cachedCommands = null;
  cachedEndpoint = null;
}

/**
 * Lazily load AWS SDK v3 DynamoDB Document Client (bundled in AWS Lambda nodejs24.x runtime).
 * Kept injectable via `options.docClient` / `options.commands` for local unit testing.
 */
export async function getDynamoClient(options = {}) {
  const { dynamodbEndpoint } = getConfig();

  if (cachedDocClient && cachedCommands && cachedEndpoint === dynamodbEndpoint) {
    return { docClient: cachedDocClient, commands: cachedCommands };
  }

  try {
    const [{ DynamoDBClient }, { DynamoDBDocumentClient, PutCommand, QueryCommand }] =
      options.loadSdk
        ? await options.loadSdk()
        : await Promise.all([
            import('@aws-sdk/client-dynamodb'),
            import('@aws-sdk/lib-dynamodb'),
          ]);

    const rawClient = new DynamoDBClient(buildDynamoClientConfig(dynamodbEndpoint));
    cachedDocClient = DynamoDBDocumentClient.from(rawClient, {
      marshallOptions: { removeUndefinedValues: true },
    });
    cachedCommands = { PutCommand, QueryCommand };
    cachedEndpoint = dynamodbEndpoint;
    return { docClient: cachedDocClient, commands: cachedCommands };
  } catch {
    throw new AppError('Database client is not available in this environment.', {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
  }
}

export function buildCalculationItem(record) {
  const calculationId = record.calculationId || randomUUID();
  const createdAt = record.createdAt || new Date().toISOString();

  return {
    pk: HISTORY_PARTITION_KEY,
    sk: `${createdAt}#${calculationId}`,
    calculationId,
    scheduledArrival: record.scheduledArrival,
    scheduledDeparture: record.scheduledDeparture,
    estimatedDelayMinutes: record.estimatedDelayMinutes,
    transferMinutes: record.transferMinutes,
    bufferMinutes: record.bufferMinutes,
    riskLevel: record.riskLevel,
    createdAt,
  };
}

function toPublicCalculation(item) {
  return {
    calculationId: item.calculationId,
    scheduledArrival: item.scheduledArrival,
    scheduledDeparture: item.scheduledDeparture,
    estimatedDelayMinutes: item.estimatedDelayMinutes,
    transferMinutes: item.transferMinutes,
    bufferMinutes: item.bufferMinutes,
    riskLevel: item.riskLevel,
    createdAt: item.createdAt,
  };
}

export function encodeNextToken(lastEvaluatedKey) {
  if (!lastEvaluatedKey) return null;
  return Buffer.from(JSON.stringify(lastEvaluatedKey), 'utf8').toString('base64url');
}

export function decodeNextToken(token) {
  if (token === undefined || token === null || token === '') return undefined;
  if (typeof token !== 'string') {
    throw new ValidationError('nextToken must be a valid pagination token string.');
  }

  try {
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.pk !== HISTORY_PARTITION_KEY ||
      typeof parsed.sk !== 'string'
    ) {
      throw new Error('Invalid token structure');
    }
    return { pk: parsed.pk, sk: parsed.sk };
  } catch {
    throw new ValidationError('nextToken is invalid or malformed.');
  }
}

export function parseHistoryLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === '') {
    return DEFAULT_LIMIT;
  }
  const num = Number(rawLimit);
  if (!Number.isInteger(num) || num < 1 || num > MAX_LIMIT) {
    throw new ValidationError(`limit must be an integer between 1 and ${MAX_LIMIT}.`);
  }
  return num;
}

export async function saveCalculation(record, options = {}) {
  const tableName = options.tableName ?? getConfig().tableName;
  if (!tableName) {
    return { saved: false, reason: 'TABLE_NOT_CONFIGURED' };
  }

  const item = buildCalculationItem(record);
  const { docClient, commands } =
    options.docClient && options.commands
      ? { docClient: options.docClient, commands: options.commands }
      : await getDynamoClient();

  try {
    await docClient.send(
      new commands.PutCommand({
        TableName: tableName,
        Item: item,
        ConditionExpression: 'attribute_not_exists(pk) AND attribute_not_exists(sk)',
      })
    );
    return { saved: true, calculation: toPublicCalculation(item) };
  } catch (error) {
    throw new AppError('Failed to persist calculation in DynamoDB.', {
      statusCode: 503,
      code: 'DATABASE_ERROR',
      details: error?.name || null,
    });
  }
}

export async function listRecentCalculations({ limit, nextToken } = {}, options = {}) {
  const tableName = options.tableName ?? getConfig().tableName;
  if (!tableName) {
    throw new AppError('History storage is not configured.', {
      statusCode: 503,
      code: 'DATABASE_UNAVAILABLE',
    });
  }

  const safeLimit = parseHistoryLimit(limit);
  const exclusiveStartKey = decodeNextToken(nextToken);

  const { docClient, commands } =
    options.docClient && options.commands
      ? { docClient: options.docClient, commands: options.commands }
      : await getDynamoClient();

  try {
    const response = await docClient.send(
      new commands.QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: {
          ':pk': HISTORY_PARTITION_KEY,
        },
        ScanIndexForward: false,
        Limit: safeLimit,
        ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
      })
    );

    const items = (response.Items || []).map(toPublicCalculation);
    return {
      items,
      count: items.length,
      nextToken: encodeNextToken(response.LastEvaluatedKey),
    };
  } catch (error) {
    throw new AppError('Failed to retrieve calculation history from DynamoDB.', {
      statusCode: 503,
      code: 'DATABASE_ERROR',
      details: error?.name || null,
    });
  }
}

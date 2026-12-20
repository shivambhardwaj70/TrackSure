import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { validateOptionalDate, validateTrainNumber } from '../validators/trainValidator.js';
import { getTrainStatus } from '../services/trainService.js';

function getHttpMethod(event) {
  return (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    'GET'
  ).toUpperCase();
}

export function createGetTrainStatusHandler(dependencies = {}) {
  const fetchStatusFn = dependencies.getTrainStatus || getTrainStatus;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'GET') {
      return errorResponse(
        new AppError(`Method ${method} is not allowed on /train-status/{trainNumber}. Use GET.`, {
          statusCode: 405,
          code: 'METHOD_NOT_ALLOWED',
        })
      );
    }

    try {
      const trainNumber = validateTrainNumber(event?.pathParameters?.trainNumber);
      const date = validateOptionalDate(event?.queryStringParameters?.date);

      const result = await fetchStatusFn(trainNumber, date);
      logger.info('Train status retrieved', {
        trainNumber,
        dataStatus: result.dataStatus,
      });
      return successResponse(result, 200);
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) {
        logger.warn('Train status request rejected', {
          code: error.code,
          statusCode: error.statusCode,
        });
      } else {
        logger.error('Train status lookup failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
        });
      }
      return errorResponse(error);
    }
  };
}

export const handler = createGetTrainStatusHandler();

import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { validateTrainNumber } from '../validators/trainValidator.js';
import { getTrainDetails } from '../services/trainService.js';

function getHttpMethod(event) {
  return (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    'GET'
  ).toUpperCase();
}

export function createGetTrainDetailsHandler(dependencies = {}) {
  const fetchDetailsFn = dependencies.getTrainDetails || getTrainDetails;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'GET') {
      return errorResponse(
        new AppError(`Method ${method} is not allowed on /train-details/{trainNumber}. Use GET.`, {
          statusCode: 405,
          code: 'METHOD_NOT_ALLOWED',
        })
      );
    }

    try {
      const trainNumber = validateTrainNumber(event?.pathParameters?.trainNumber);
      const result = await fetchDetailsFn(trainNumber);
      logger.info('Train details retrieved', {
        trainNumber,
        dataStatus: result.dataStatus,
      });
      return successResponse(result, 200);
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) {
        logger.warn('Train details request rejected', {
          code: error.code,
          statusCode: error.statusCode,
        });
      } else {
        logger.error('Train details lookup failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
        });
      }
      return errorResponse(error);
    }
  };
}

export const handler = createGetTrainDetailsHandler();

import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { listRecentCalculations } from '../repositories/calculationRepository.js';

function getHttpMethod(event) {
  return (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    'GET'
  ).toUpperCase();
}

export function createGetHistoryHandler(dependencies = {}) {
  const listFn = dependencies.listRecentCalculations || listRecentCalculations;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'GET') {
      return errorResponse(
        new AppError(`Method ${method} is not allowed on /history. Use GET.`, {
          statusCode: 405,
          code: 'METHOD_NOT_ALLOWED',
        })
      );
    }

    try {
      const query = event?.queryStringParameters || {};
      const result = await listFn({
        limit: query.limit,
        nextToken: query.nextToken,
      });
      logger.info('Calculation history retrieved', { count: result.count });
      return successResponse(result, 200);
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) {
        logger.warn('History request rejected', { code: error.code, statusCode: error.statusCode });
      } else {
        logger.error('History lookup failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
          details: error?.details,
        });
      }
      return errorResponse(error);
    }
  };
}

export const handler = createGetHistoryHandler();

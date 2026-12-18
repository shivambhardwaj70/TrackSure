import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, successResponse } from '../utils/response.js';
import { validateCalculateRiskInput } from '../validators/riskValidator.js';
import { calculateConnectionRisk } from '../services/riskService.js';

function parseJsonBody(event) {
  if (!event || event.body === undefined || event.body === null || event.body === '') {
    throw new AppError('Request body is required.', {
      statusCode: 400,
      code: 'INVALID_JSON',
    });
  }

  if (typeof event.body === 'object') {
    return event.body;
  }

  try {
    return JSON.parse(event.body);
  } catch {
    throw new AppError('Request body must be valid JSON.', {
      statusCode: 400,
      code: 'INVALID_JSON',
    });
  }
}

export async function handler(event) {
  try {
    const rawPayload = parseJsonBody(event);
    const validatedInput = validateCalculateRiskInput(rawPayload);
    const result = calculateConnectionRisk(validatedInput);

    logger.info('Risk calculation completed', { riskLevel: result.riskLevel });
    return successResponse(result, 200);
  } catch (error) {
    if (error instanceof AppError && error.statusCode < 500) {
      logger.warn('Client request rejected', { code: error.code, statusCode: error.statusCode });
    } else {
      logger.error('Handler execution failed', {
        name: error?.name,
        message: error?.message,
      });
    }
    return errorResponse(error);
  }
}

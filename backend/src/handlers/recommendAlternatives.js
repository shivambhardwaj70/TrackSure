import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { validateRecommendAlternativesInput } from '../validators/trainValidator.js';
import { recommendAlternativeTrains } from '../services/alternativeTrainService.js';

function getHttpMethod(event) {
  return (
    event?.requestContext?.http?.method ||
    event?.httpMethod ||
    'POST'
  ).toUpperCase();
}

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

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;

  try {
    return JSON.parse(rawBody);
  } catch {
    throw new AppError('Request body must be valid JSON.', {
      statusCode: 400,
      code: 'INVALID_JSON',
    });
  }
}

export function createRecommendAlternativesHandler(dependencies = {}) {
  const recommendFn = dependencies.recommendAlternativeTrains || recommendAlternativeTrains;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'POST') {
      return errorResponse(
        new AppError(
          `Method ${method} is not allowed on /recommend-alternatives. Use POST.`,
          {
            statusCode: 405,
            code: 'METHOD_NOT_ALLOWED',
          }
        )
      );
    }

    try {
      const rawPayload = parseJsonBody(event);
      const validatedInput = validateRecommendAlternativesInput(rawPayload);
      const result = await recommendFn(validatedInput);

      logger.info('Alternative connecting trains evaluated', {
        transferStation: result.transferStation,
        destinationStation: result.destinationStation,
        count: result.alternatives.length,
        dataStatus: result.dataStatus,
      });
      return successResponse(result, 200);
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) {
        logger.warn('Alternative train request rejected', {
          code: error.code,
          statusCode: error.statusCode,
        });
      } else {
        logger.error('Alternative train recommendation failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
        });
      }
      return errorResponse(error);
    }
  };
}

export const handler = createRecommendAlternativesHandler();

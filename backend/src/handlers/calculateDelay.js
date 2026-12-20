import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { validateCalculateDelayInput } from '../validators/trainValidator.js';
import { calculateDepartureDelay, calculateTransferDelay } from '../services/delayService.js';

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

export function createCalculateDelayHandler(dependencies = {}) {
  const calculateArrivalDelayFn = dependencies.calculateTransferDelay || calculateTransferDelay;
  const calculateDepartureDelayFn =
    dependencies.calculateDepartureDelay || calculateDepartureDelay;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'POST') {
      return errorResponse(
        new AppError(`Method ${method} is not allowed on /calculate-delay. Use POST.`, {
          statusCode: 405,
          code: 'METHOD_NOT_ALLOWED',
        })
      );
    }

    try {
      const rawPayload = parseJsonBody(event);
      const validatedInput = validateCalculateDelayInput(rawPayload);
      const result =
        validatedInput.mode === 'departure'
          ? await calculateDepartureDelayFn(validatedInput)
          : await calculateArrivalDelayFn(validatedInput);

      logger.info('Transfer delay calculation completed', {
        mode: validatedInput.mode,
        trainNumber: result.trainNumber,
        transferStation: result.transferStation,
        dataStatus: result.dataStatus,
      });
      return successResponse(result, 200);
    } catch (error) {
      if (error instanceof AppError && error.statusCode < 500) {
        logger.warn('Delay calculation request rejected', {
          code: error.code,
          statusCode: error.statusCode,
        });
      } else {
        logger.error('Delay calculation failed', {
          code: error?.code,
          name: error?.name,
          message: error?.message,
        });
      }
      return errorResponse(error);
    }
  };
}

export const handler = createCalculateDelayHandler();

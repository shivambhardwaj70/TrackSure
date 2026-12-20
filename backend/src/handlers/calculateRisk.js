import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { errorResponse, jsonResponse, successResponse } from '../utils/response.js';
import { validateCalculateRiskInput, parseIsoTimestampWithTimezone } from '../validators/riskValidator.js';
import { validateCalculateDelayInput } from '../validators/trainValidator.js';
import { calculateConnectionRisk } from '../services/riskService.js';
import { calculateTransferDelay } from '../services/delayService.js';
import { saveCalculation } from '../repositories/calculationRepository.js';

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

export function createCalculateRiskHandler(dependencies = {}) {
  const persistFn = dependencies.saveCalculation || saveCalculation;
  const delayFn = dependencies.calculateTransferDelay || calculateTransferDelay;

  return async function handler(event) {
    const method = getHttpMethod(event);

    if (method === 'OPTIONS') {
      return jsonResponse(204, '');
    }

    if (method !== 'POST') {
      return errorResponse(
        new AppError(`Method ${method} is not allowed on /calculate-risk. Use POST.`, {
          statusCode: 405,
          code: 'METHOD_NOT_ALLOWED',
        })
      );
    }

    try {
      const rawPayload = parseJsonBody(event);
      let validatedInput;
      let resolvedDataStatus;

      const isAutoDelayMode =
        rawPayload &&
        typeof rawPayload === 'object' &&
        !Array.isArray(rawPayload) &&
        rawPayload.estimatedDelayMinutes === undefined &&
        rawPayload.trainNumber !== undefined;

      if (isAutoDelayMode) {
        const delayQuery = validateCalculateDelayInput(rawPayload);
        const delayResult = await delayFn(delayQuery);

        if (delayResult.delayMinutes === null || !delayResult.scheduledArrival) {
          throw new AppError(
            delayResult.message ||
              'Live delay data is unavailable for this transfer station. Please enter estimatedDelayMinutes manually.',
            {
              statusCode: 422,
              code: 'LIVE_DELAY_UNAVAILABLE',
              details: { dataStatus: delayResult.dataStatus },
            }
          );
        }

        const effectiveArrival = rawPayload.scheduledArrival || delayResult.scheduledArrival;
        const arrivalEpochMs = parseIsoTimestampWithTimezone(
          effectiveArrival,
          'scheduledArrival'
        );

        // Validate departure & transferMinutes using existing rules; allow negative (early) delay
        const baseValidated = validateCalculateRiskInput({
          scheduledArrival: effectiveArrival,
          scheduledDeparture: rawPayload.scheduledDeparture,
          expectedDeparture: rawPayload.expectedDeparture,
          estimatedDelayMinutes: Math.max(delayResult.delayMinutes, 0),
          transferMinutes: rawPayload.transferMinutes,
        });

        validatedInput = {
          ...baseValidated,
          arrivalEpochMs,
          estimatedDelayMinutes: delayResult.delayMinutes,
        };
        resolvedDataStatus = delayResult.dataStatus;
      } else {
        validatedInput = validateCalculateRiskInput(rawPayload);
        if (
          typeof rawPayload.dataStatus === 'string' &&
          ['LIVE', 'SCHEDULED', 'SAMPLE', 'STALE'].includes(rawPayload.dataStatus.toUpperCase())
        ) {
          resolvedDataStatus = rawPayload.dataStatus.toUpperCase();
        }
      }

      const result = calculateConnectionRisk(
        validatedInput,
        resolvedDataStatus ? { dataStatus: resolvedDataStatus } : {}
      );

      // Persist best-effort so transient DynamoDB issues never block risk calculation.
      try {
        await persistFn({
          scheduledArrival: validatedInput.scheduledArrival,
          scheduledDeparture: validatedInput.scheduledDeparture,
          estimatedDelayMinutes: validatedInput.estimatedDelayMinutes,
          transferMinutes: validatedInput.transferMinutes,
          bufferMinutes: result.bufferMinutes,
          riskLevel: result.riskLevel,
        });
      } catch (dbError) {
        logger.error('Failed to persist risk calculation', {
          code: dbError?.code,
          message: dbError?.message,
          details: dbError?.details,
        });
      }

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
  };
}

export const handler = createCalculateRiskHandler();

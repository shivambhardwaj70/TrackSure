import { AppError } from '../utils/errors.js';

/**
 * Pure business logic service for train connection risk calculation.
 * Kept independent of AWS Lambda events/context for easy unit testing.
 * Calculation logic is implemented in Phase 2.
 */
export function calculateConnectionRisk(_input) {
  throw new AppError('Risk calculation service not implemented yet (scheduled for Phase 2).', {
    statusCode: 501,
    code: 'NOT_IMPLEMENTED',
  });
}

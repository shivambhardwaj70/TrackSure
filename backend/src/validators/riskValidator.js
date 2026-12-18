import { AppError } from '../utils/errors.js';

/**
 * Input validation module for POST /calculate-risk.
 * Full validation rules are implemented in Phase 2.
 */
export function validateCalculateRiskInput(_payload) {
  throw new AppError('Validation not implemented yet (scheduled for Phase 2).', {
    statusCode: 501,
    code: 'NOT_IMPLEMENTED',
  });
}

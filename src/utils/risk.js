export const RISK_LEVELS = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  MISSED: 'MISSED',
  UNKNOWN: 'UNKNOWN',
};

export const RISK_CONFIG = {
  LOW: {
    label: 'LOW RISK',
    shortLabel: 'LOW',
    badgeClass: 'risk-badge-low',
    panelClass: 'border-[#a7f3d0] bg-[#ecfdf5]/70',
    accentText: 'text-[#047857]',
    barColor: 'bg-emerald-600',
    summary: 'Comfortable connection buffer.',
  },
  MEDIUM: {
    label: 'MEDIUM RISK',
    shortLabel: 'MEDIUM',
    badgeClass: 'risk-badge-medium',
    panelClass: 'border-[#fde68a] bg-[#fffbeb]/70',
    accentText: 'text-[#b45309]',
    barColor: 'bg-amber-500',
    summary: 'Tight layover — monitor live delays.',
  },
  HIGH: {
    label: 'HIGH RISK',
    shortLabel: 'HIGH',
    badgeClass: 'risk-badge-high',
    panelClass: 'border-[#fecaca] bg-[#fef2f2]/80',
    accentText: 'text-[#dc2626]',
    barColor: 'bg-red-600',
    summary: 'Very tight transfer — consider backups.',
  },
  MISSED: {
    label: 'MISSED',
    shortLabel: 'MISSED',
    badgeClass: 'risk-badge-missed',
    panelClass: 'border-[#991b1b] bg-[#7f1d1d]/10',
    accentText: 'text-[#7f1d1d]',
    barColor: 'bg-[#7f1d1d]',
    summary: 'Insufficient time to catch the connecting train.',
  },
  UNKNOWN: {
    label: 'UNKNOWN',
    shortLabel: 'UNKNOWN',
    badgeClass: 'risk-badge-unknown',
    panelClass: 'border-slate-300 bg-slate-100/80',
    accentText: 'text-slate-700',
    barColor: 'bg-slate-400',
    summary: 'Risk level could not be determined.',
  },
};

export function normalizeRiskLevel(level) {
  if (typeof level !== 'string') return RISK_LEVELS.UNKNOWN;
  const upper = level.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(RISK_CONFIG, upper) ? upper : RISK_LEVELS.UNKNOWN;
}

export function getRiskConfig(level) {
  return RISK_CONFIG[normalizeRiskLevel(level)];
}

/**
 * Classify risk from remaining buffer minutes using Fog Mode thresholds:
 * >= 30: LOW | 15-29: MEDIUM | 1-14: HIGH | <= 0: MISSED
 */
export function classifyRisk(bufferMinutes) {
  if (typeof bufferMinutes !== 'number' || !Number.isFinite(bufferMinutes)) {
    return RISK_LEVELS.UNKNOWN;
  }
  if (bufferMinutes >= 30) return RISK_LEVELS.LOW;
  if (bufferMinutes >= 15) return RISK_LEVELS.MEDIUM;
  if (bufferMinutes >= 1) return RISK_LEVELS.HIGH;
  return RISK_LEVELS.MISSED;
}

export function buildRiskMessage(bufferMinutes, riskLevel) {
  if (typeof bufferMinutes !== 'number' || !Number.isFinite(bufferMinutes)) {
    return 'Buffer duration could not be calculated from the provided data.';
  }
  if (riskLevel === RISK_LEVELS.MISSED) {
    const shortBy = Math.abs(bufferMinutes);
    return shortBy === 0
      ? 'No buffer remains after delay and transfer time. Connection is likely missed.'
      : `Connection missed by ${shortBy} minute${shortBy === 1 ? '' : 's'} after delay and transfer time.`;
  }
  if (riskLevel === RISK_LEVELS.HIGH) {
    return `Only ${bufferMinutes} minute${bufferMinutes === 1 ? '' : 's'} remain after transfer time.`;
  }
  if (riskLevel === RISK_LEVELS.MEDIUM) {
    return `${bufferMinutes} minutes remain after transfer time. Watch closely for additional fog delays.`;
  }
  if (riskLevel === RISK_LEVELS.LOW) {
    return `${bufferMinutes} minutes remain after transfer time. Connection looks comfortable.`;
  }
  return 'Risk level could not be determined.';
}

/**
 * Local mock risk calculation for Phase 5 only (replaced by backend API in Phase 6).
 */
export function calculateMockRisk({
  scheduledGapMinutes,
  estimatedDelayMinutes,
  transferMinutes,
}) {
  if (
    typeof scheduledGapMinutes !== 'number' ||
    typeof estimatedDelayMinutes !== 'number' ||
    typeof transferMinutes !== 'number'
  ) {
    return {
      bufferMinutes: null,
      riskLevel: RISK_LEVELS.UNKNOWN,
      message: 'Incomplete timing inputs — cannot calculate mock connection risk.',
      dataStatus: 'SAMPLE',
    };
  }

  const bufferMinutes = scheduledGapMinutes - estimatedDelayMinutes - transferMinutes;
  const riskLevel = classifyRisk(bufferMinutes);

  return {
    bufferMinutes,
    riskLevel,
    message: buildRiskMessage(bufferMinutes, riskLevel),
    dataStatus: 'SAMPLE',
  };
}

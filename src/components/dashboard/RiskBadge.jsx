import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { getRiskConfig, normalizeRiskLevel } from '../../utils/risk.js';

const ICONS = {
  LOW: CheckCircle2,
  MEDIUM: AlertCircle,
  HIGH: AlertTriangle,
  MISSED: XCircle,
  UNKNOWN: HelpCircle,
};

export default function RiskBadge({ riskLevel, className = '' }) {
  const normalized = normalizeRiskLevel(riskLevel);
  const config = getRiskConfig(normalized);
  const Icon = ICONS[normalized] ?? HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${config.badgeClass} ${className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}

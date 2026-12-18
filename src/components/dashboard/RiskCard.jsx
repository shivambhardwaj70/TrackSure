import Card from '../common/Card.jsx';
import RiskBadge from './RiskBadge.jsx';
import DataSourceBadge from './DataSourceBadge.jsx';
import { getRiskConfig } from '../../utils/risk.js';

export default function RiskCard({ riskLevel, bufferMinutes, message, dataStatus }) {
  const config = getRiskConfig(riskLevel);
  const hasBuffer = typeof bufferMinutes === 'number' && Number.isFinite(bufferMinutes);

  return (
    <Card className={`border-2 ${config.panelClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <RiskBadge riskLevel={riskLevel} />
            <DataSourceBadge status={dataStatus} />
          </div>
          <h2 className="text-xl font-bold text-[#0b1f3a] sm:text-2xl">{config.summary}</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-700">
            {message || 'No risk explanation was provided.'}
          </p>
        </div>

        <div className="rounded-xl border border-white/80 bg-white/90 px-5 py-3 text-right shadow-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Remaining Buffer
          </p>
          <p className={`mt-0.5 text-3xl font-extrabold ${config.accentText}`}>
            {hasBuffer ? `${bufferMinutes} min` : '—'}
          </p>
        </div>
      </div>
    </Card>
  );
}

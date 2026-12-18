import Card from '../common/Card.jsx';
import { getRiskConfig } from '../../utils/risk.js';

export default function BufferCard({
  scheduledGapMinutes,
  estimatedDelayMinutes,
  transferMinutes,
  bufferMinutes,
  riskLevel,
}) {
  const config = getRiskConfig(riskLevel);
  const safeGap = typeof scheduledGapMinutes === 'number' ? Math.max(scheduledGapMinutes, 0) : 0;
  const safeDelay = typeof estimatedDelayMinutes === 'number' ? Math.max(estimatedDelayMinutes, 0) : 0;
  const safeTransfer = typeof transferMinutes === 'number' ? Math.max(transferMinutes, 0) : 0;
  const positiveBuffer = typeof bufferMinutes === 'number' ? Math.max(bufferMinutes, 0) : 0;

  const denominator = Math.max(safeGap, safeDelay + safeTransfer, 1);
  const delayPct = (safeDelay / denominator) * 100;
  const transferPct = (safeTransfer / denominator) * 100;
  const bufferPct = (positiveBuffer / denominator) * 100;

  const metrics = [
    {
      label: 'Scheduled Gap',
      value: typeof scheduledGapMinutes === 'number' ? `${scheduledGapMinutes} min` : '—',
      note: 'Between arrival & departure',
      valueClass: 'text-[#0b1f3a]',
    },
    {
      label: 'Estimated Delay',
      value: typeof estimatedDelayMinutes === 'number' ? `${estimatedDelayMinutes} min` : '—',
      note: 'Incoming train delay',
      valueClass: 'text-amber-700',
    },
    {
      label: 'Transfer Time',
      value: typeof transferMinutes === 'number' ? `${transferMinutes} min` : '—',
      note: 'Required platform change',
      valueClass: 'text-[#0b1f3a]',
    },
    {
      label: 'Remaining Buffer',
      value: typeof bufferMinutes === 'number' ? `${bufferMinutes} min` : '—',
      note: 'Gap − delay − transfer',
      valueClass: config.accentText,
    },
  ];

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0b1f3a]">Buffer Breakdown</h3>
        <span className="text-xs text-slate-500">
          LOW ≥30m · MEDIUM 15–29m · HIGH 1–14m · MISSED ≤0m
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <p className="text-xs font-medium text-slate-500">{metric.label}</p>
            <p className={`mt-1 text-2xl font-bold ${metric.valueClass}`}>{metric.value}</p>
            <p className="mt-1 text-xs text-slate-500">{metric.note}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-lg bg-slate-50 p-4">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="bg-amber-500 transition-all" style={{ width: `${delayPct}%` }} />
          <div className="bg-[#0b1f3a] transition-all" style={{ width: `${transferPct}%` }} />
          <div
            className={`${config.barColor} transition-all`}
            style={{ width: `${bufferPct}%` }}
          />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Delay ({safeDelay} min)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0b1f3a]" />
            Transfer ({safeTransfer} min)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${config.barColor}`} />
            {typeof bufferMinutes === 'number' && bufferMinutes < 0
              ? `Shortfall (${Math.abs(bufferMinutes)} min)`
              : `Buffer (${positiveBuffer} min)`}
          </span>
        </div>
      </div>
    </Card>
  );
}

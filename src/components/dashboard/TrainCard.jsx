import { Clock, TrainFront } from 'lucide-react';
import Card from '../common/Card.jsx';
import { formatTimestamp } from '../../utils/time.js';

export default function TrainCard({
  roleLabel,
  trainNumber,
  trainName,
  stationLabel,
  stationName,
  timestampLabel,
  timestampIso,
  delayMinutes,
}) {
  const showDelay = typeof delayMinutes === 'number';

  return (
    <Card hover className="flex h-full flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-white">
            <TrainFront className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
              {roleLabel}
            </p>
            <h3 className="text-base font-bold text-[#0b1f3a]">
              {trainNumber || '—'} · {trainName || 'Unnamed Train'}
            </h3>
          </div>
        </div>

        {showDelay && (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              delayMinutes > 0
                ? 'border border-amber-200 bg-amber-50 text-amber-800'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {delayMinutes > 0 ? `+${delayMinutes} min delay` : 'On time'}
          </span>
        )}
      </div>

      <dl className="grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-slate-500">{stationLabel}</dt>
          <dd className="mt-0.5 font-medium text-slate-900">{stationName || '—'}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {timestampLabel}
          </dt>
          <dd className="mt-0.5 font-medium text-slate-900">
            {formatTimestamp(timestampIso)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

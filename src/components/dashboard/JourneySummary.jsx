import { ArrowRight, Calendar, MapPin, Moon } from 'lucide-react';
import Card from '../common/Card.jsx';

export default function JourneySummary({
  sourceStation,
  transferStation,
  destinationStation,
  journeyDate,
  timezoneOffset,
  isMidnightCrossing,
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-base font-bold text-[#0b1f3a] sm:text-lg">
          <span>{sourceStation || '—'}</span>
          <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-0.5 text-sm font-semibold text-blue-700">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {transferStation || '—'}
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>{destinationStation || '—'}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium">
            <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            {journeyDate || '—'} · UTC{timezoneOffset || '+05:30'}
          </span>
          {isMidnightCrossing && (
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
              <Moon className="h-3 w-3" aria-hidden="true" />
              Overnight
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

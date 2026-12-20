import { AlertCircle, CalendarClock, Database, Radio, ServerCrash } from 'lucide-react';

const STATUS_STYLES = {
  LIVE: {
    label: 'LIVE DATA',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    icon: Radio,
  },
  SCHEDULED: {
    label: 'SCHEDULED',
    className: 'border-blue-200 bg-blue-50 text-blue-700',
    icon: CalendarClock,
  },
  SAMPLE: {
    label: 'SAMPLE DATA',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: Database,
  },
  STALE: {
    label: 'STALE DATA',
    className: 'border-orange-200 bg-orange-50 text-orange-800',
    icon: ServerCrash,
  },
  UNAVAILABLE: {
    label: 'UNAVAILABLE',
    className: 'border-red-200 bg-red-50 text-red-700',
    icon: AlertCircle,
  },
  UNKNOWN: {
    label: 'SOURCE UNKNOWN',
    className: 'border-slate-300 bg-slate-100 text-slate-700',
    icon: Database,
  },
};

export default function DataSourceBadge({ status, className = '' }) {
  const normalized = typeof status === 'string' ? status.trim().toUpperCase() : 'UNKNOWN';
  const style = STATUS_STYLES[normalized] ?? STATUS_STYLES.UNKNOWN;
  const Icon = style.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${style.className} ${className}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

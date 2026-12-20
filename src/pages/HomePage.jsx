import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  FileText,
  Gauge,
  GitFork,
  History,
  Route,
  ShieldAlert,
  Timer,
  TrainFront,
} from 'lucide-react';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';

const STEPS = [
  {
    step: '01',
    title: 'Plan Your Two-Train Journey',
    description:
      'Enter your incoming and connecting train numbers, load their routes, select a common transfer station and downstream destination, and set your required platform transfer time.',
    icon: FileText,
  },
  {
    step: '02',
    title: 'Track Delays & Calculate Connection Buffer',
    description:
      'Fetch available train status data for incoming arrival and connecting departure delays, or use manual delay as a fallback, to calculate your true remaining buffer including overnight journeys.',
    icon: Timer,
  },
  {
    step: '03',
    title: 'Assess Risk & Find Alternative Connections',
    description:
      'Get a LOW, MEDIUM, HIGH, or MISSED risk rating with clear explanations. When risk is high or missed, explore alternative connecting trains, select one, and recalculate.',
    icon: ShieldAlert,
  },
];

const FEATURES = [
  {
    title: 'Two-Train Route Validation',
    description:
      'Load both train routes, validate a common halting transfer station, and ensure your destination is downstream on the connecting train’s route.',
    icon: Route,
  },
  {
    title: 'Automatic Arrival & Departure Delay Tracking',
    description:
      'Calculate incoming train arrival delays and connecting train departure delays using available railway status data, with manual fallback.',
    icon: Clock,
  },
  {
    title: 'Connection Buffer & Risk Analysis',
    description:
      'Compute the effective connection buffer after expected train delays and required transfer time, then classify risk into LOW, MEDIUM, HIGH, or MISSED.',
    icon: Gauge,
  },
  {
    title: 'Alternative Connecting Trains',
    description:
      'Find and rank safer alternative connecting trains when available, select a replacement train, and recalculate your connection risk.',
    icon: GitFork,
  },
  {
    title: 'Explainable Risk Results',
    description:
      'Show the remaining buffer, data freshness status, risk classification, and clear explanations of the factors affecting connection safety.',
    icon: AlertTriangle,
  },
  {
    title: 'Journey History',
    description:
      'Automatically save risk calculations and retrieve recent journey evaluations through the backend history API.',
    icon: History,
  },
];

const PREVIEW_METRICS = [
  { label: 'Scheduled Gap', value: '60 min', note: '10:00 → 11:00' },
  { label: 'Estimated Delay', value: '40 min', note: 'Fog delay' },
  { label: 'Transfer Time', value: '15 min', note: 'Platform walk' },
  { label: 'Remaining Buffer', value: '5 min', note: '60 − 40 − 15', highlight: true },
];

export default function HomePage() {
  return (
    <div className="space-y-16 py-4 sm:space-y-20 sm:py-8">
      {/* Hero */}
      <section className="grid items-center gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700">
            <CloudFog className="h-3.5 w-3.5" aria-hidden="true" />
            <span>TrackSure · Smart Train Connection Assistant</span>
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-[#0b1f3a] sm:text-5xl">
            Never Miss Your Next Train.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            Plan two-train connections with confidence. TrackSure tracks incoming arrival delays,
            connecting departure delays, and platform transfer times to calculate your connection
            risk and recommend safer alternative trains.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to="/plan">
              <Button variant="accent" size="lg">
                Plan Your Journey
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#how-it-works">
              <Button variant="secondary" size="lg">
                How It Works
              </Button>
            </a>
          </div>
        </div>

        {/* Railway-themed visual */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-[#1a3a68] bg-gradient-to-br from-[#0b1f3a] via-[#102a4e] to-[#1a3a68] p-6 text-white shadow-lg">
            <div className="flex items-center justify-between text-xs text-blue-200">
              <span className="font-semibold uppercase tracking-wider">Route Monitor</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-medium">
                Illustrative Visual
              </span>
            </div>

            <div className="mt-6 space-y-5">
              {/* Leg 1 */}
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-blue-200 ring-1 ring-blue-400/30">
                  <TrainFront className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">Incoming Express</p>
                    <span className="text-xs text-amber-300">+40 min delay</span>
                  </div>
                  <p className="text-xs text-slate-300">Scheduled arrival 10:00 → Est. 10:40</p>
                </div>
              </div>

              {/* Track connector */}
              <div className="ml-5 border-l-2 border-dashed border-blue-400/50 pl-7 py-2">
                <div className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-blue-200" aria-hidden="true" />
                  <span>Junction Transfer · 15 min walk</span>
                </div>
              </div>

              {/* Leg 2 */}
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white ring-1 ring-white/20">
                  <TrainFront className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">Connecting Train</p>
                    <span className="text-xs text-blue-200">Departs 11:00</span>
                  </div>
                  <p className="text-xs text-slate-300">Remaining buffer: 5 minutes</p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3">
              <span className="text-xs font-medium text-red-100">Connection Status</span>
              <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-xs font-bold text-white">
                HIGH RISK
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="scroll-mt-24 space-y-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            How It Works
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
            From journey planning to safer train connections.
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {STEPS.map(({ step, title, description, icon: Icon }) => (
            <Card key={step} hover className="relative flex flex-col">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-slate-300">{step}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold text-[#0b1f3a]">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="space-y-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Core Capabilities
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
            Built for delay-prone train transfers
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map(({ title, description, icon: Icon }) => (
            <Card key={title} hover className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#0b1f3a]">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{description}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Static Illustrative Risk Preview */}
      <section className="space-y-6">
        <Card className="border-slate-200 p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                Illustrative Sample Data
              </span>
              <h2 className="mt-2 text-xl font-bold text-[#0b1f3a] sm:text-2xl">
                Example Connection Risk Preview
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Static demonstration showing how a 40-minute fog delay tightens a 1-hour layover.
              </p>
            </div>
            <span className="risk-badge-high inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold tracking-wide">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              RISK: HIGH
            </span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PREVIEW_METRICS.map(({ label, value, note, highlight }) => (
              <div
                key={label}
                className={`rounded-xl border p-4 ${
                  highlight
                    ? 'border-[#fecaca] bg-[#fef2f2]'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <p
                  className={`text-xs font-medium ${
                    highlight ? 'text-[#dc2626]' : 'text-slate-500'
                  }`}
                >
                  {label}
                </p>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    highlight ? 'text-[#dc2626]' : 'text-[#0b1f3a]'
                  }`}
                >
                  {value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{note}</p>
              </div>
            ))}
          </div>

          {/* Buffer progress bar */}
          <div className="mt-6 rounded-lg bg-slate-50 p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Layover breakdown (60 min total)</span>
              <span className="text-[#dc2626]">Only 5 min buffer remaining</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="bg-amber-500" style={{ width: '66.67%' }} title="Delay: 40 min" />
              <div className="bg-[#0b1f3a]" style={{ width: '25%' }} title="Transfer: 15 min" />
              <div className="bg-red-600" style={{ width: '8.33%' }} title="Buffer: 5 min" />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Delay (40 min)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0b1f3a]" />
                Transfer (15 min)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                Buffer (5 min)
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <p className="text-xs text-slate-500">
              Note: Values above are static illustrative demonstrations, not live railway data.
            </p>
            <Link to="/plan">
              <Button variant="primary" size="md">
                Try With Your Journey
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}

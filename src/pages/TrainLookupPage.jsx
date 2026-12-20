import { useState } from 'react';
import { AlertCircle, Calendar, Loader2, Radio, Search, TrainFront } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import Input from '../components/common/Input.jsx';
import DataSourceBadge from '../components/dashboard/DataSourceBadge.jsx';
import { fetchTrainDetails, fetchTrainStatus } from '../services/api.js';

const TRAIN_NUMBER_REGEX = /^\d{5}$/;

export default function TrainLookupPage() {
  const [trainNumber, setTrainNumber] = useState('');
  const [journeyDate, setJourneyDate] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [loadingMode, setLoadingMode] = useState(''); // 'status' | 'details' | ''
  const [apiError, setApiError] = useState('');
  const [activeResult, setActiveResult] = useState(null); // { mode: 'status' | 'details', data }

  const validateInput = () => {
    const trimmed = trainNumber.trim();
    if (!TRAIN_NUMBER_REGEX.test(trimmed)) {
      setFieldError('Enter a valid 5-digit train number (e.g. 12919).');
      return null;
    }
    setFieldError('');
    return trimmed;
  };

  const handleLookup = async (mode) => {
    if (loadingMode) return;
    const validNumber = validateInput();
    if (!validNumber) return;

    setLoadingMode(mode);
    setApiError('');

    try {
      const data =
        mode === 'status'
          ? await fetchTrainStatus(validNumber, journeyDate || undefined)
          : await fetchTrainDetails(validNumber);
      setActiveResult({ mode, data });
    } catch (error) {
      setApiError(error?.message || 'Unable to fetch train information.');
      setActiveResult(null);
    } finally {
      setLoadingMode('');
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    handleLookup('status');
  };

  const result = activeResult?.data;
  const stops = activeResult?.mode === 'status' ? result?.stations || [] : result?.route || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
          Train Lookup
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Look up scheduled train details or live running status by 5-digit train number.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-12 sm:items-end">
          <Input
            label="Train Number"
            name="trainNumber"
            placeholder="e.g. 12919"
            value={trainNumber}
            onChange={(e) => {
              setTrainNumber(e.target.value);
              if (fieldError) setFieldError('');
            }}
            error={fieldError}
            required
            className="sm:col-span-4"
          />

          <Input
            label="Journey Date (optional for live status)"
            name="journeyDate"
            type="date"
            value={journeyDate}
            onChange={(e) => setJourneyDate(e.target.value)}
            className="sm:col-span-4"
          />

          <div className="flex flex-wrap gap-2.5 sm:col-span-4 sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={Boolean(loadingMode)}
              onClick={() => handleLookup('details')}
            >
              {loadingMode === 'details' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading...
                </>
              ) : (
                <>
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  Train Details
                </>
              )}
            </Button>

            <Button type="submit" variant="accent" disabled={Boolean(loadingMode)}>
              {loadingMode === 'status' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Checking...
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4" aria-hidden="true" />
                  Live Status
                </>
              )}
            </Button>
          </div>
        </form>
      </Card>

      {loadingMode && (
        <Card className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" aria-hidden="true" />
          <p className="text-sm font-medium text-[#0b1f3a]">
            {loadingMode === 'status'
              ? 'Fetching live train running status...'
              : 'Fetching scheduled train details...'}
          </p>
        </Card>
      )}

      {!loadingMode && apiError && (
        <Card className="border-red-200 bg-red-50/70">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#0b1f3a]">Lookup Failed</h2>
              <p className="mt-1 text-sm text-red-700">{apiError}</p>
            </div>
          </div>
        </Card>
      )}

      {!loadingMode && !apiError && !result && (
        <Card className="flex flex-col items-center py-12 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Search className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-base font-semibold text-[#0b1f3a]">
            Enter a train number to begin
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Choose <strong>Live Status</strong> to check running delays or{' '}
            <strong>Train Details</strong> to inspect the scheduled route.
          </p>
        </Card>
      )}

      {!loadingMode && !apiError && result && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-white">
                  <TrainFront className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-[#0b1f3a]">
                    {result.trainNumber} · {result.trainName || 'Train name unavailable'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Source: {result.source || 'Unknown'} · Updated:{' '}
                    {result.lastUpdated ? new Date(result.lastUpdated).toLocaleString() : '—'}
                  </p>
                </div>
              </div>
              <DataSourceBadge status={result.dataStatus} />
            </div>

            {result.message && (
              <p className="mt-3 text-sm text-slate-700">{result.message}</p>
            )}

            {activeResult.mode === 'status' ? (
              <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Delay</dt>
                  <dd className="mt-1 text-lg font-bold text-[#0b1f3a]">
                    {typeof result.delayMinutes === 'number' ? `${result.delayMinutes} min` : '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Current Station</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.currentStation?.stationName || result.currentStation?.stationCode || '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Running Status</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.runningStatus || '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Journey Date</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.journeyDate || 'Auto-detected'}
                  </dd>
                </div>
              </dl>
            ) : (
              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Origin</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.sourceStation || '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Destination</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.destinationStation || '—'}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <dt className="text-xs font-medium text-slate-500">Train Type</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#0b1f3a]">
                    {result.trainType || '—'}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          {stops.length > 0 && (
            <Card padding="p-0" className="overflow-hidden">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="text-sm font-semibold text-[#0b1f3a]">
                  Station Stops ({stops.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Station</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Sched. Arr</th>
                      <th className="px-4 py-3">Exp. Arr</th>
                      <th className="px-4 py-3">Sched. Dep</th>
                      <th className="px-4 py-3">Delay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stops.map((stop, idx) => (
                      <tr key={`${stop.stationCode || 'stop'}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {stop.stationName || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{stop.stationCode || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-600">{stop.scheduledArrival || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-600">{stop.expectedArrival || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-600">{stop.scheduledDeparture || '—'}</td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {typeof stop.delayMinutes === 'number' ? `${stop.delayMinutes} min` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

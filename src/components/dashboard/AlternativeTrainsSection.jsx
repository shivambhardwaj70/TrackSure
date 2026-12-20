import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, GitFork, Loader2, TrainFront } from 'lucide-react';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import RiskBadge from './RiskBadge.jsx';
import DataSourceBadge from './DataSourceBadge.jsx';
import { recommendAlternatives } from '../../services/api.js';
import { addMinutesToIso, extractStationCode, formatTimestamp } from '../../utils/time.js';

export default function AlternativeTrainsSection({ journey, metadata, onSelectTrain }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState(null);
  const [selectingTrainNumber, setSelectingTrainNumber] = useState('');

  const handleFindAlternatives = async () => {
    if (loading) return;

    const incomingTrainNumber = String(journey.firstTrainNumber || '').trim();
    const transferStation = extractStationCode(journey.transferStation);
    const destinationStation = extractStationCode(journey.destinationStation);
    const expectedArrival = addMinutesToIso(
      metadata?.scheduledArrival,
      metadata?.estimatedDelayMinutes ?? 0
    );

    if (!/^\d{5}$/.test(incomingTrainNumber)) {
      setError('A valid 5-digit incoming train number is required to search alternatives.');
      return;
    }
    if (!transferStation || !destinationStation || transferStation === destinationStation) {
      setError('Valid transfer and destination station codes (e.g. BPL, NDLS) are required.');
      return;
    }
    if (!expectedArrival) {
      setError('Could not determine expected arrival timestamp for the incoming train.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await recommendAlternatives({
        incomingTrainNumber,
        transferStation,
        destinationStation,
        journeyDate: journey.journeyDate,
        expectedArrival,
        minimumTransferMinutes: metadata?.transferMinutes ?? 15,
      });
      setResponse(data);
    } catch (err) {
      setError(err?.message || 'Unable to fetch alternative connecting trains.');
      setResponse(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = async (alt) => {
    if (selectingTrainNumber) return;
    setSelectingTrainNumber(alt.trainNumber);
    try {
      await onSelectTrain(alt);
    } finally {
      setSelectingTrainNumber('');
    }
  };

  return (
    <Card className="border-blue-200/80 bg-blue-50/30">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-base font-bold text-[#0b1f3a]">
            <GitFork className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2>Alternative Connecting Trains</h2>
          </div>
          <p className="text-sm text-slate-600">
            Your current connection is tight or missed. Search for safer trains from{' '}
            <strong>{extractStationCode(journey.transferStation)}</strong> to{' '}
            <strong>{extractStationCode(journey.destinationStation)}</strong>.
          </p>
        </div>

        <Button
          type="button"
          variant="accent"
          onClick={handleFindAlternatives}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Searching Alternatives...
            </>
          ) : (
            <>
              <GitFork className="h-4 w-4" aria-hidden="true" />
              Find Alternative Trains
            </>
          )}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && response && (
        <div className="mt-5 space-y-4 border-t border-slate-200/80 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">{response.message}</p>
            <DataSourceBadge status={response.dataStatus} />
          </div>

          {response.alternatives.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              No safer connecting trains were found for this route and arrival window.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {response.alternatives.map((alt) => {
                const isSelecting = selectingTrainNumber === alt.trainNumber;
                return (
                  <div
                    key={`${alt.trainNumber}-${alt.scheduledDeparture}`}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0b1f3a] text-white">
                            <TrainFront className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-[#0b1f3a]">
                              {alt.trainNumber} · {alt.trainName}
                            </h3>
                            <p className="flex items-center gap-1 text-xs text-slate-500">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              Departs {formatTimestamp(alt.scheduledDeparture)}
                            </p>
                          </div>
                        </div>
                        <RiskBadge riskLevel={alt.riskLevel} />
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                        <span className="font-medium text-slate-500">Connection Buffer</span>
                        <span className="font-bold text-[#0b1f3a]">
                          {alt.connectionBufferMinutes} min
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-600">{alt.reason}</p>
                    </div>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={Boolean(selectingTrainNumber)}
                      onClick={() => handleSelect(alt)}
                    >
                      {isSelecting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Updating Connection...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Select This Train
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

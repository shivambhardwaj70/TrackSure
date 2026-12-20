import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Clock,
  Loader2,
  Moon,
  Radio,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import Input from '../common/Input.jsx';
import DataSourceBadge from '../dashboard/DataSourceBadge.jsx';
import { SAMPLE_JOURNEY_FORM } from '../../data/mockJourney.js';
import { calculateDelay, fetchTrainDetails } from '../../services/api.js';
import { TIMEZONE_OPTIONS, crossesMidnight, extractStationCode, formatTimestamp } from '../../utils/time.js';
import { validateJourneyForm } from '../../utils/validation.js';

export default function JourneyForm({ values, onChange, onReset, onSubmit, isSubmitting }) {
  const [errors, setErrors] = useState({});
  const [formBanner, setFormBanner] = useState('');
  const [routeStations, setRouteStations] = useState([]);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [loadingDelay, setLoadingDelay] = useState(false);
  const [delayError, setDelayError] = useState('');
  const [autoDelayResult, setAutoDelayResult] = useState(null);

  const [secondRouteStations, setSecondRouteStations] = useState([]);
  const [loadingSecondRoutes, setLoadingSecondRoutes] = useState(false);
  const [loadingSecondDelay, setLoadingSecondDelay] = useState(false);
  const [secondDelayError, setSecondDelayError] = useState('');
  const [autoSecondDelayResult, setAutoSecondDelayResult] = useState(null);
  const [secondExpectedDeparture, setSecondExpectedDeparture] = useState('');

  const submittingRef = useRef(false);

  const findStopIndex = (stops, stationValue) => {
    const code = extractStationCode(stationValue).toLowerCase();
    const raw = String(stationValue || '').trim().toLowerCase();
    if (!code && !raw) return -1;
    return stops.findIndex((stop) => {
      const sCode = String(stop.stationCode || '').trim().toLowerCase();
      const sName = String(stop.stationName || '').trim().toLowerCase();
      return (code && sCode === code) || (raw && sName === raw);
    });
  };

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    onChange((prev) => {
      const next = { ...prev, [name]: value };
      // Default arrival & departure dates to journey date when unset
      if (name === 'journeyDate' && value) {
        if (!prev.arrivalDate) next.arrivalDate = value;
        if (!prev.departureDate) next.departureDate = value;
      }
      return next;
    });

    // Clear stale connecting-train expected departure when relevant inputs change
    if (
      name === 'secondTrainNumber' ||
      name === 'transferStation' ||
      name === 'journeyDate' ||
      name === 'departureDate' ||
      name === 'departureTime'
    ) {
      if (autoSecondDelayResult) setAutoSecondDelayResult(null);
      if (secondExpectedDeparture) setSecondExpectedDeparture('');
      if (secondDelayError) setSecondDelayError('');
    }
    if (name === 'secondTrainNumber') {
      setSecondRouteStations([]);
    }

    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (formBanner) setFormBanner('');
  };

  const handleLoadSample = () => {
    onChange(SAMPLE_JOURNEY_FORM);
    setErrors({});
    setFormBanner('');
    setDelayError('');
    setAutoDelayResult(null);
    setRouteStations([]);
    setSecondDelayError('');
    setAutoSecondDelayResult(null);
    setSecondExpectedDeparture('');
    setSecondRouteStations([]);
  };

  const handleResetClick = () => {
    setErrors({});
    setFormBanner('');
    setDelayError('');
    setAutoDelayResult(null);
    setRouteStations([]);
    setSecondDelayError('');
    setAutoSecondDelayResult(null);
    setSecondExpectedDeparture('');
    setSecondRouteStations([]);
    onReset();
  };

  const handleLoadRouteStations = async () => {
    const trainNum = values.firstTrainNumber.trim();
    if (!/^\d{5}$/.test(trainNum)) {
      setDelayError('Enter a valid 5-digit First Train Number to load route stations.');
      return;
    }

    setLoadingRoutes(true);
    setDelayError('');
    try {
      const details = await fetchTrainDetails(trainNum);
      const halting = (details.route || []).filter(
        (stop) => stop.isHalt !== false && (stop.stationCode || stop.stationName)
      );
      setRouteStations(halting);
      if (details.trainName && !values.firstTrainName.trim()) {
        onChange((prev) => ({ ...prev, firstTrainName: details.trainName }));
      }
      if (halting.length === 0) {
        setDelayError('No halting stations were returned for this train.');
      }
    } catch (err) {
      setDelayError(err?.message || 'Unable to load route stations.');
    } finally {
      setLoadingRoutes(false);
    }
  };

  const handleAutoCalculateDelay = async () => {
    const trainNum = values.firstTrainNumber.trim();
    const station = values.transferStation.trim();
    const date = values.journeyDate;

    if (!/^\d{5}$/.test(trainNum)) {
      setDelayError('Enter a valid 5-digit First Train Number.');
      return;
    }
    if (!station) {
      setDelayError('Enter or select a Transfer Station.');
      return;
    }
    if (!date) {
      setDelayError('Select a Journey Date.');
      return;
    }

    setLoadingDelay(true);
    setDelayError('');
    try {
      const result = await calculateDelay({
        trainNumber: trainNum,
        transferStation: station,
        journeyDate: date,
      });
      setAutoDelayResult(result);

      // Apply live scheduled arrival and calculated delay to the form when available
      onChange((prev) => {
        const next = { ...prev };
        if (result.trainName && !prev.firstTrainName.trim()) {
          next.firstTrainName = result.trainName;
        }
        if (result.transferStation) {
          next.transferStation = result.transferStation;
        }
        if (typeof result.scheduledArrival === 'string') {
          const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(result.scheduledArrival);
          if (match) {
            next.arrivalDate = match[1];
            next.arrivalTime = match[2];
          }
        }
        if (typeof result.delayMinutes === 'number') {
          next.estimatedDelayMinutes = String(result.delayMinutes);
        }
        return next;
      });
    } catch (err) {
      setDelayError(err?.message || 'Unable to calculate automatic delay.');
      setAutoDelayResult(null);
    } finally {
      setLoadingDelay(false);
    }
  };

  const handleLoadSecondRouteStations = async () => {
    const trainNum = values.secondTrainNumber.trim();
    if (!/^\d{5}$/.test(trainNum)) {
      setSecondDelayError('Enter a valid 5-digit Second Train Number to load route stations.');
      return;
    }

    setLoadingSecondRoutes(true);
    setSecondDelayError('');
    try {
      const details = await fetchTrainDetails(trainNum);
      const halting = (details.route || []).filter(
        (stop) => stop.isHalt !== false && (stop.stationCode || stop.stationName)
      );
      setSecondRouteStations(halting);
      if (details.trainName && !values.secondTrainName.trim()) {
        onChange((prev) => ({ ...prev, secondTrainName: details.trainName }));
      }
      if (halting.length === 0) {
        setSecondDelayError('No halting stations were returned for this connecting train.');
        return;
      }

      if (values.transferStation.trim()) {
        const transferIdx = findStopIndex(halting, values.transferStation);
        if (transferIdx === -1) {
          setSecondDelayError(
            `Transfer station "${values.transferStation}" does not halt on train ${trainNum}'s route.`
          );
        } else if (values.destinationStation.trim()) {
          const destIdx = findStopIndex(halting, values.destinationStation);
          if (destIdx === -1) {
            setSecondDelayError(
              `Destination station "${values.destinationStation}" was not found on train ${trainNum}'s route.`
            );
          } else if (destIdx <= transferIdx) {
            setSecondDelayError(
              `Destination "${values.destinationStation}" must occur downstream of transfer station "${values.transferStation}".`
            );
          }
        }
      }
    } catch (err) {
      setSecondDelayError(err?.message || 'Unable to load connecting train route stations.');
      setSecondRouteStations([]);
    } finally {
      setLoadingSecondRoutes(false);
    }
  };

  const handleAutoCalculateSecondDelay = async () => {
    const trainNum = values.secondTrainNumber.trim();
    const station = values.transferStation.trim();
    const date = values.journeyDate;

    if (!/^\d{5}$/.test(trainNum)) {
      setSecondDelayError('Enter a valid 5-digit Second Train Number.');
      return;
    }
    if (!station) {
      setSecondDelayError('Enter or select a Transfer Station.');
      return;
    }
    if (!date) {
      setSecondDelayError('Select a Journey Date.');
      return;
    }

    if (secondRouteStations.length > 0) {
      const transferIdx = findStopIndex(secondRouteStations, station);
      if (transferIdx === -1) {
        setSecondDelayError(
          `Transfer station "${station}" does not halt on train ${trainNum}'s route.`
        );
        return;
      }
      if (values.destinationStation.trim()) {
        const destIdx = findStopIndex(secondRouteStations, values.destinationStation);
        if (destIdx !== -1 && destIdx <= transferIdx) {
          setSecondDelayError(
            `Destination "${values.destinationStation}" must occur downstream of transfer station "${station}".`
          );
          return;
        }
      }
    }

    setLoadingSecondDelay(true);
    setSecondDelayError('');
    setSecondExpectedDeparture('');
    try {
      const result = await calculateDelay({
        trainNumber: trainNum,
        transferStation: station,
        journeyDate: date,
        mode: 'departure',
      });
      setAutoSecondDelayResult(result);

      const hasUsableExpectedDeparture =
        (result.dataStatus === 'LIVE' || result.dataStatus === 'SAMPLE') &&
        typeof result.expectedDeparture === 'string' &&
        result.expectedDeparture.trim().length > 0;

      if (hasUsableExpectedDeparture) {
        setSecondExpectedDeparture(result.expectedDeparture.trim());
      }

      onChange((prev) => {
        const next = { ...prev };
        if (result.trainName && !prev.secondTrainName.trim()) {
          next.secondTrainName = result.trainName;
        }
        if (typeof result.scheduledDeparture === 'string') {
          const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(result.scheduledDeparture);
          if (match) {
            next.departureDate = match[1];
            next.departureTime = match[2];
          }
        }
        return next;
      });
    } catch (err) {
      setSecondDelayError(err?.message || 'Unable to calculate connecting departure delay.');
      setAutoSecondDelayResult(null);
      setSecondExpectedDeparture('');
    } finally {
      setLoadingSecondDelay(false);
    }
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || submittingRef.current) return;

    const allowNegativeDelay =
      typeof autoDelayResult?.delayMinutes === 'number' && autoDelayResult.delayMinutes < 0;
    const validation = validateJourneyForm(values, { allowNegativeDelay });
    if (!validation.isValid) {
      setErrors(validation.errors);
      setFormBanner('Please fix the highlighted fields before checking your connection.');
      return;
    }

    const submittedMetadata = secondExpectedDeparture
      ? { ...validation.metadata, expectedDeparture: secondExpectedDeparture }
      : validation.metadata;

    setErrors({});
    setFormBanner('');
    submittingRef.current = true;
    try {
      await onSubmit(values, submittedMetadata);
    } finally {
      submittingRef.current = false;
    }
  };

  const isOvernight = crossesMidnight(values.arrivalDate, values.departureDate);

  return (
    <form onSubmit={handleFormSubmit} noValidate className="space-y-6">
      {formBanner && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formBanner}</span>
        </div>
      )}

      {/* Journey Details */}
      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0b1f3a]">Journey Details</h2>
            <p className="text-xs text-slate-500">Stations, date, and explicit timezone.</p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={handleLoadSample}>
            <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            Load Sample Data
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Source Station"
            name="sourceStation"
            placeholder="e.g. New Delhi (NDLS)"
            value={values.sourceStation}
            onChange={handleFieldChange}
            error={errors.sourceStation}
            required
          />
          <Input
            label="Transfer Station"
            name="transferStation"
            placeholder="e.g. Kanpur Central (CNB)"
            value={values.transferStation}
            onChange={handleFieldChange}
            error={errors.transferStation}
            required
          />
          <Input
            label="Destination Station"
            name="destinationStation"
            placeholder="e.g. Varanasi Jn (BSB)"
            value={values.destinationStation}
            onChange={handleFieldChange}
            error={errors.destinationStation}
            required
          />
          <Input
            label="Journey Date"
            name="journeyDate"
            type="date"
            value={values.journeyDate}
            onChange={handleFieldChange}
            error={errors.journeyDate}
            required
          />
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="timezoneOffset" className="input-label">
              Timezone <span className="ml-0.5 text-red-600">*</span>
            </label>
            <select
              id="timezoneOffset"
              name="timezoneOffset"
              value={values.timezoneOffset}
              onChange={handleFieldChange}
              className="input-field"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-slate-500">
              All arrival and departure timestamps are evaluated with this explicit UTC offset.
            </p>
          </div>
        </div>
      </Card>

      {/* First Train */}
      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0b1f3a]">First Train (Incoming)</h2>
            <p className="text-xs text-slate-500">
              Enter train number and fetch live delay at your transfer station, or enter manually.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadRouteStations}
              disabled={loadingRoutes || loadingDelay}
            >
              {loadingRoutes ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Loading Stops...
                </>
              ) : (
                'Load Route Stations'
              )}
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={handleAutoCalculateDelay}
              disabled={loadingDelay || loadingRoutes}
            >
              {loadingDelay ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Fetching Delay...
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Auto-Calculate Delay
                </>
              )}
            </Button>
          </div>
        </div>

        {routeStations.length > 0 && (
          <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/50 p-3.5">
            <label htmlFor="routeStationSelect" className="input-label">
              Select Transfer Station from Route ({routeStations.length} halting stops)
            </label>
            <select
              id="routeStationSelect"
              value={values.transferStation}
              onChange={(e) => {
                const code = e.target.value;
                onChange((prev) => ({ ...prev, transferStation: code }));
                if (errors.transferStation) {
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.transferStation;
                    return next;
                  });
                }
              }}
              className="input-field"
            >
              <option value="">-- Select a halting station --</option>
              {routeStations.map((stop, idx) => (
                <option
                  key={`${stop.stationCode || 'st'}-${idx}`}
                  value={stop.stationCode || stop.stationName}
                >
                  {stop.stationName || stop.stationCode} ({stop.stationCode || '—'})
                </option>
              ))}
            </select>
          </div>
        )}

        {delayError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{delayError}</span>
          </div>
        )}

        {autoDelayResult && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0b1f3a]">
                <Clock className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span>
                  Automatic Delay: {autoDelayResult.transferStationName || autoDelayResult.transferStation}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <DataSourceBadge status={autoDelayResult.dataStatus} />
                {autoDelayResult.source && (
                  <span className="text-xs text-slate-500">via {autoDelayResult.source}</span>
                )}
              </div>
            </div>

            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Scheduled Arrival</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatTimestamp(autoDelayResult.scheduledArrival)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expected Arrival</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatTimestamp(autoDelayResult.expectedArrival)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Calculated Delay</dt>
                <dd className="mt-0.5 font-bold text-[#0b1f3a]">
                  {typeof autoDelayResult.delayMinutes === 'number'
                    ? `${autoDelayResult.delayMinutes} min`
                    : 'Unavailable (enter manually)'}
                </dd>
              </div>
            </dl>
            {autoDelayResult.message && (
              <p className="mt-2.5 text-xs text-slate-600">{autoDelayResult.message}</p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Train Number"
            name="firstTrainNumber"
            placeholder="e.g. 12560"
            value={values.firstTrainNumber}
            onChange={handleFieldChange}
            error={errors.firstTrainNumber}
            required
          />
          <Input
            label="Train Name"
            name="firstTrainName"
            placeholder="e.g. Shiv Ganga Express"
            value={values.firstTrainName}
            onChange={handleFieldChange}
            error={errors.firstTrainName}
            required
            className="lg:col-span-2"
          />
          <Input
            label="Scheduled Arrival Date"
            name="arrivalDate"
            type="date"
            value={values.arrivalDate}
            onChange={handleFieldChange}
            error={errors.arrivalDate}
            required
          />
          <Input
            label="Scheduled Arrival Time"
            name="arrivalTime"
            type="time"
            value={values.arrivalTime}
            onChange={handleFieldChange}
            error={errors.arrivalTime}
            required
          />
          <Input
            label="Estimated Delay (minutes)"
            name="estimatedDelayMinutes"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            value={values.estimatedDelayMinutes}
            onChange={handleFieldChange}
            error={errors.estimatedDelayMinutes}
            hint="Enter 0 if running on time."
            required
          />
        </div>
      </Card>

      {/* Second Train */}
      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0b1f3a]">Second Train (Connecting)</h2>
            <p className="text-xs text-slate-500">
              For overnight transfers, set the next day as the departure date.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOvernight && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Crosses midnight
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadSecondRouteStations}
              disabled={loadingSecondRoutes || loadingSecondDelay}
            >
              {loadingSecondRoutes ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Loading Stops...
                </>
              ) : (
                'Load Route Stations'
              )}
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={handleAutoCalculateSecondDelay}
              disabled={loadingSecondDelay || loadingSecondRoutes}
            >
              {loadingSecondDelay ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Fetching Delay...
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Auto-Calculate Departure Delay
                </>
              )}
            </Button>
          </div>
        </div>

        {secondRouteStations.length > 0 && (() => {
          const transferIdx = findStopIndex(secondRouteStations, values.transferStation);
          const downstreamStops =
            transferIdx >= 0 ? secondRouteStations.slice(transferIdx + 1) : secondRouteStations;

          return (
            <div className="mb-4 grid gap-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="secondTransferSelect" className="input-label">
                  Transfer Station on Connecting Route ({secondRouteStations.length} halts)
                </label>
                <select
                  id="secondTransferSelect"
                  value={
                    transferIdx >= 0
                      ? secondRouteStations[transferIdx].stationCode ||
                        secondRouteStations[transferIdx].stationName
                      : ''
                  }
                  onChange={(e) => {
                    const code = e.target.value;
                    onChange((prev) => ({ ...prev, transferStation: code }));
                    setAutoSecondDelayResult(null);
                    setSecondExpectedDeparture('');
                    setSecondDelayError('');
                  }}
                  className="input-field"
                >
                  <option value="">-- Select transfer station --</option>
                  {secondRouteStations.map((stop, idx) => (
                    <option
                      key={`s2-tr-${stop.stationCode || 'st'}-${idx}`}
                      value={stop.stationCode || stop.stationName}
                    >
                      {stop.stationName || stop.stationCode} ({stop.stationCode || '—'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="secondDestSelect" className="input-label">
                  Destination Station ({downstreamStops.length} downstream)
                </label>
                <select
                  id="secondDestSelect"
                  value={(() => {
                    const dIdx = findStopIndex(downstreamStops, values.destinationStation);
                    return dIdx >= 0
                      ? downstreamStops[dIdx].stationCode || downstreamStops[dIdx].stationName
                      : '';
                  })()}
                  onChange={(e) => {
                    const code = e.target.value;
                    onChange((prev) => ({ ...prev, destinationStation: code }));
                    setSecondDelayError('');
                  }}
                  className="input-field"
                >
                  <option value="">-- Select downstream destination --</option>
                  {downstreamStops.map((stop, idx) => (
                    <option
                      key={`s2-dst-${stop.stationCode || 'st'}-${idx}`}
                      value={stop.stationCode || stop.stationName}
                    >
                      {stop.stationName || stop.stationCode} ({stop.stationCode || '—'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })()}

        {secondDelayError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{secondDelayError}</span>
          </div>
        )}

        {autoSecondDelayResult && (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0b1f3a]">
                <Clock className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span>
                  Connecting Departure:{' '}
                  {autoSecondDelayResult.transferStationName ||
                    autoSecondDelayResult.transferStation}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <DataSourceBadge status={autoSecondDelayResult.dataStatus} />
                {autoSecondDelayResult.source && (
                  <span className="text-xs text-slate-500">
                    via {autoSecondDelayResult.source}
                  </span>
                )}
              </div>
            </div>

            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Scheduled Departure</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatTimestamp(autoSecondDelayResult.scheduledDeparture)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expected Departure</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatTimestamp(autoSecondDelayResult.expectedDeparture)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Departure Delay</dt>
                <dd className="mt-0.5 font-bold text-[#0b1f3a]">
                  {typeof autoSecondDelayResult.delayMinutes === 'number'
                    ? `${autoSecondDelayResult.delayMinutes} min`
                    : 'Unavailable (using scheduled)'}
                </dd>
              </div>
            </dl>
            {autoSecondDelayResult.message && (
              <p className="mt-2.5 text-xs text-slate-600">{autoSecondDelayResult.message}</p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Train Number"
            name="secondTrainNumber"
            placeholder="e.g. 22436"
            value={values.secondTrainNumber}
            onChange={handleFieldChange}
            error={errors.secondTrainNumber}
            required
          />
          <Input
            label="Train Name"
            name="secondTrainName"
            placeholder="e.g. Vande Bharat Express"
            value={values.secondTrainName}
            onChange={handleFieldChange}
            error={errors.secondTrainName}
            required
            className="lg:col-span-2"
          />
          <Input
            label="Scheduled Departure Date"
            name="departureDate"
            type="date"
            value={values.departureDate}
            onChange={handleFieldChange}
            error={errors.departureDate}
            required
          />
          <Input
            label="Scheduled Departure Time"
            name="departureTime"
            type="time"
            value={values.departureTime}
            onChange={handleFieldChange}
            error={errors.departureTime}
            required
          />
          <Input
            label="Required Transfer Time (minutes)"
            name="transferMinutes"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            value={values.transferMinutes}
            onChange={handleFieldChange}
            error={errors.transferMinutes}
            hint="Walking & platform change time."
            required
          />
        </div>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          All timestamps include the selected UTC offset for accurate overnight calculations.
        </p>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={handleResetClick}
            disabled={isSubmitting}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </Button>
          <Button type="submit" variant="accent" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Checking...
              </>
            ) : (
              <>
                <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                Check Connection
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}

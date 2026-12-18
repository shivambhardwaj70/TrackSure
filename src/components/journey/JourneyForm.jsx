import { useRef, useState } from 'react';
import { AlertCircle, ArrowRightLeft, Loader2, Moon, RotateCcw, Sparkles } from 'lucide-react';
import Button from '../common/Button.jsx';
import Card from '../common/Card.jsx';
import Input from '../common/Input.jsx';
import { SAMPLE_JOURNEY_FORM } from '../../data/mockJourney.js';
import { TIMEZONE_OPTIONS, crossesMidnight } from '../../utils/time.js';
import { validateJourneyForm } from '../../utils/validation.js';

export default function JourneyForm({ values, onChange, onReset, onSubmit, isSubmitting }) {
  const [errors, setErrors] = useState({});
  const [formBanner, setFormBanner] = useState('');
  const submittingRef = useRef(false);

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
  };

  const handleResetClick = () => {
    setErrors({});
    setFormBanner('');
    onReset();
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || submittingRef.current) return;

    const validation = validateJourneyForm(values);
    if (!validation.isValid) {
      setErrors(validation.errors);
      setFormBanner('Please fix the highlighted fields before checking your connection.');
      return;
    }

    setErrors({});
    setFormBanner('');
    submittingRef.current = true;
    try {
      await onSubmit(values, validation.metadata);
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
        <div className="mb-5 border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-[#0b1f3a]">First Train (Incoming)</h2>
          <p className="text-xs text-slate-500">
            Train arriving at your transfer station and its expected delay.
          </p>
        </div>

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
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#0b1f3a]">Second Train (Connecting)</h2>
            <p className="text-xs text-slate-500">
              For overnight transfers, set the next day as the departure date.
            </p>
          </div>
          {isOvernight && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              Crosses midnight
            </span>
          )}
        </div>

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
          Development mode: submissions use temporary local sample data until API integration.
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

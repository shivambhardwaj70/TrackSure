import { Link } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowLeft, Loader2, RefreshCw, TrainFront } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import JourneySummary from '../components/dashboard/JourneySummary.jsx';
import RiskCard from '../components/dashboard/RiskCard.jsx';
import BufferCard from '../components/dashboard/BufferCard.jsx';
import TrainCard from '../components/dashboard/TrainCard.jsx';
import AlternativeTrainsSection from '../components/dashboard/AlternativeTrainsSection.jsx';
import { useJourney } from '../hooks/JourneyContext.jsx';
import { validateJourneyForm } from '../utils/validation.js';

export default function DashboardPage() {
  const { setFormData, submission, checkConnection, retryLastCheck } = useJourney();
  const isLoading = Boolean(submission?.isLoading);
  const error = submission?.error;

  const handleSelectAlternative = async (alt) => {
    if (!submission?.journey) return;

    const depMatch = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(alt.scheduledDeparture || '');
    const updatedJourney = {
      ...submission.journey,
      secondTrainNumber: alt.trainNumber,
      secondTrainName: alt.trainName,
      ...(depMatch ? { departureDate: depMatch[1], departureTime: depMatch[2] } : {}),
    };

    const allowNegativeDelay = Number(updatedJourney.estimatedDelayMinutes) < 0;
    const validation = validateJourneyForm(updatedJourney, { allowNegativeDelay });
    if (!validation.isValid) return;

    setFormData(updatedJourney);
    await checkConnection(updatedJourney, validation.metadata);
  };

  if (isLoading) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-[#0b1f3a]">Analyzing connection risk...</h1>
        <p className="text-sm text-slate-500">
          Sending your schedule to the risk calculation service.
        </p>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-red-200 bg-red-50/70 py-10 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-red-600" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-bold text-[#0b1f3a]">Unable to Load Risk Analysis</h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-red-700">{error}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {submission?.metadata && (
            <Button variant="accent" onClick={retryLastCheck}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          )}
          <Link to="/plan">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Planner
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (!submission || !submission.journey || !submission.result) {
    return (
      <Card className="flex flex-col items-center py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <TrainFront className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-xl font-bold text-[#0b1f3a]">No Journey Checked Yet</h1>
        <p className="mt-1.5 max-w-md text-sm text-slate-600">
          Enter your train schedules and expected delay in the Journey Planner to see your
          connection buffer and risk classification.
        </p>
        <div className="mt-6">
          <Link to="/plan">
            <Button variant="accent">Plan Your Journey</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const { journey, metadata, result } = submission;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
            Connection Risk Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Transfer risk summary based on your submitted schedule and delay estimate.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="md" onClick={retryLastCheck}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
          <Link to="/plan">
            <Button variant="secondary" size="md">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Edit Journey
            </Button>
          </Link>
        </div>
      </div>

      {result.dataStatus === 'STALE' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Stale data warning: this risk calculation is based on outdated data and may not
            reflect current train delays.
          </span>
        </div>
      )}

      <JourneySummary
        sourceStation={journey.sourceStation}
        transferStation={journey.transferStation}
        destinationStation={journey.destinationStation}
        journeyDate={journey.journeyDate}
        timezoneOffset={journey.timezoneOffset}
        isMidnightCrossing={metadata?.isMidnightCrossing}
      />

      <RiskCard
        riskLevel={result.riskLevel}
        bufferMinutes={result.bufferMinutes}
        message={result.message}
        dataStatus={result.dataStatus}
      />

      {(result.riskLevel === 'HIGH' || result.riskLevel === 'MISSED') && (
        <AlternativeTrainsSection
          journey={journey}
          metadata={metadata}
          onSelectTrain={handleSelectAlternative}
        />
      )}

      <BufferCard
        scheduledGapMinutes={metadata?.scheduledGapMinutes}
        estimatedDelayMinutes={metadata?.estimatedDelayMinutes}
        transferMinutes={metadata?.transferMinutes}
        bufferMinutes={result.bufferMinutes}
        riskLevel={result.riskLevel}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <TrainCard
          roleLabel="First Train · Incoming"
          trainNumber={journey.firstTrainNumber}
          trainName={journey.firstTrainName}
          stationLabel="Arriving at transfer"
          stationName={journey.transferStation}
          timestampLabel="Scheduled Arrival"
          timestampIso={metadata?.scheduledArrival}
          delayMinutes={metadata?.estimatedDelayMinutes}
        />
        <TrainCard
          roleLabel="Second Train · Connecting"
          trainNumber={journey.secondTrainNumber}
          trainName={journey.secondTrainName}
          stationLabel="Departing from transfer"
          stationName={journey.transferStation}
          timestampLabel="Scheduled Departure"
          timestampIso={metadata?.scheduledDeparture}
        />
      </div>

      {result.dataStatus === 'SAMPLE' && (
        <p className="text-center text-xs text-slate-500">
          Note: The displayed result is marked as SAMPLE data and does not represent live
          railway status.
        </p>
      )}
    </div>
  );
}

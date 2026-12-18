import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, TrainFront } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import Card from '../components/common/Card.jsx';
import JourneySummary from '../components/dashboard/JourneySummary.jsx';
import RiskCard from '../components/dashboard/RiskCard.jsx';
import BufferCard from '../components/dashboard/BufferCard.jsx';
import TrainCard from '../components/dashboard/TrainCard.jsx';
import { useJourney } from '../hooks/JourneyContext.jsx';

export default function DashboardPage() {
  const { submission } = useJourney();
  const isLoading = Boolean(submission?.isLoading);
  const error = submission?.error;

  if (isLoading) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-[#0b1f3a]">Analyzing connection risk...</h1>
        <p className="text-sm text-slate-500">Calculating buffer time and transfer safety.</p>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-red-200 bg-red-50/70 py-10 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-red-600" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-bold text-[#0b1f3a]">Unable to Load Risk Analysis</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-red-700">{error}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/plan">
            <Button variant="primary">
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
        <Link to="/plan">
          <Button variant="secondary" size="md">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Edit Journey
          </Button>
        </Link>
      </div>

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
          Displayed values are generated from local mock calculations (Phase 5) and are not
          live railway status.
        </p>
      )}
    </div>
  );
}

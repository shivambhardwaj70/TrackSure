import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, Radio } from 'lucide-react';
import JourneyForm from '../components/journey/JourneyForm.jsx';
import { useJourney } from '../hooks/JourneyContext.jsx';
import { isMockApiMode } from '../services/api.js';

export default function PlannerPage() {
  const { formData, setFormData, checkConnection, resetJourney } = useJourney();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const mockMode = isMockApiMode();

  const handleSubmit = async (values, metadata) => {
    setIsSubmitting(true);
    try {
      await checkConnection(values, metadata);
      navigate('/dashboard');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
            Plan Your Journey
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter your incoming and connecting train schedules to evaluate transfer risk.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            mockMode
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-blue-200 bg-blue-50 text-blue-700'
          }`}
        >
          {mockMode ? (
            <>
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              Mock Mode (Local)
            </>
          ) : (
            <>
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              API Mode
            </>
          )}
        </span>
      </div>

      <JourneyForm
        values={formData}
        onChange={setFormData}
        onReset={resetJourney}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}

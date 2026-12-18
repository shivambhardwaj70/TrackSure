import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import JourneyForm from '../components/journey/JourneyForm.jsx';
import { useJourney } from '../hooks/JourneyContext.jsx';
import { calculateMockRisk } from '../utils/risk.js';

export default function PlannerPage() {
  const { formData, setFormData, setSubmission, resetJourney } = useJourney();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (values, metadata) => {
    setIsSubmitting(true);
    try {
      // Phase 5 mock calculation (replaced by real AWS API call in Phase 6).
      await new Promise((resolve) => setTimeout(resolve, 400));

      const riskResult = calculateMockRisk({
        scheduledGapMinutes: metadata.scheduledGapMinutes,
        estimatedDelayMinutes: metadata.estimatedDelayMinutes,
        transferMinutes: metadata.transferMinutes,
      });

      setSubmission({
        journey: { ...values },
        metadata,
        result: riskResult,
        error: null,
        submittedAt: new Date().toISOString(),
      });

      navigate('/dashboard');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
          Plan Your Journey
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your incoming and connecting train schedules to evaluate transfer risk.
        </p>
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

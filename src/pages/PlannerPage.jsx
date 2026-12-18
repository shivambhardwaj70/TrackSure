import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import JourneyForm from '../components/journey/JourneyForm.jsx';
import { useJourney } from '../hooks/JourneyContext.jsx';

export default function PlannerPage() {
  const { formData, setFormData, setSubmission, resetJourney } = useJourney();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (values, metadata) => {
    setIsSubmitting(true);
    try {
      // Temporary development delay simulating backend call (replaced in Phase 6).
      await new Promise((resolve) => setTimeout(resolve, 450));

      setSubmission({
        journey: { ...values },
        metadata,
        submittedAt: new Date().toISOString(),
        dataStatus: 'SAMPLE',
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

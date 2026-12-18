import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { INITIAL_JOURNEY_FORM } from '../data/mockJourney.js';

const JourneyContext = createContext(null);

export function JourneyProvider({ children }) {
  const [formData, setFormData] = useState(INITIAL_JOURNEY_FORM);
  const [submission, setSubmission] = useState(null);

  const resetJourney = useCallback(() => {
    setFormData(INITIAL_JOURNEY_FORM);
    setSubmission(null);
  }, []);

  const value = useMemo(
    () => ({
      formData,
      setFormData,
      submission,
      setSubmission,
      resetJourney,
    }),
    [formData, submission, resetJourney]
  );

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useJourney() {
  const context = useContext(JourneyContext);
  if (!context) {
    throw new Error('useJourney must be used within a JourneyProvider.');
  }
  return context;
}

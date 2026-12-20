import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { INITIAL_JOURNEY_FORM } from '../data/mockJourney.js';
import { calculateRisk } from '../services/api.js';

const JourneyContext = createContext(null);

export function JourneyProvider({ children }) {
  const [formData, setFormData] = useState(INITIAL_JOURNEY_FORM);
  const [submission, setSubmission] = useState(null);
  const inFlightRef = useRef(false);

  const checkConnection = useCallback(async (values, metadata) => {
    if (inFlightRef.current) return null;
    inFlightRef.current = true;

    const requestPayload = {
      scheduledArrival: metadata.scheduledArrival,
      scheduledDeparture: metadata.scheduledDeparture,
      estimatedDelayMinutes: metadata.estimatedDelayMinutes,
      transferMinutes: metadata.transferMinutes,
      ...(typeof metadata.expectedDeparture === 'string' && metadata.expectedDeparture.trim()
        ? { expectedDeparture: metadata.expectedDeparture.trim() }
        : {}),
    };

    const baseState = {
      journey: { ...values },
      metadata,
      requestPayload,
      submittedAt: new Date().toISOString(),
    };

    setSubmission({
      ...baseState,
      isLoading: true,
      result: null,
      error: null,
    });

    try {
      const result = await calculateRisk(requestPayload);
      setSubmission({
        ...baseState,
        isLoading: false,
        result,
        error: null,
      });
      return { ok: true, result };
    } catch (err) {
      const message = err?.message || 'Failed to calculate connection risk.';
      setSubmission({
        ...baseState,
        isLoading: false,
        result: null,
        error: message,
      });
      return { ok: false, error: message };
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const retryLastCheck = useCallback(async () => {
    if (!submission?.journey || !submission?.metadata) return null;
    return checkConnection(submission.journey, submission.metadata);
  }, [submission, checkConnection]);

  const resetJourney = useCallback(() => {
    setFormData(INITIAL_JOURNEY_FORM);
    setSubmission(null);
  }, []);

  const value = useMemo(
    () => ({
      formData,
      setFormData,
      submission,
      checkConnection,
      retryLastCheck,
      resetJourney,
    }),
    [formData, submission, checkConnection, retryLastCheck, resetJourney]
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

import { DEFAULT_TIMEZONE_OFFSET } from '../utils/time.js';

export const INITIAL_JOURNEY_FORM = {
  sourceStation: '',
  destinationStation: '',
  transferStation: '',
  journeyDate: '',
  timezoneOffset: DEFAULT_TIMEZONE_OFFSET,
  firstTrainNumber: '',
  firstTrainName: '',
  arrivalDate: '',
  arrivalTime: '',
  estimatedDelayMinutes: '0',
  secondTrainNumber: '',
  secondTrainName: '',
  departureDate: '',
  departureTime: '',
  transferMinutes: '15',
};

// Temporary development sample data used until backend API integration (Phase 6).
export const SAMPLE_JOURNEY_FORM = {
  sourceStation: 'New Delhi (NDLS)',
  destinationStation: 'Varanasi Jn (BSB)',
  transferStation: 'Kanpur Central (CNB)',
  journeyDate: '2026-12-20',
  timezoneOffset: '+05:30',
  firstTrainNumber: '12560',
  firstTrainName: 'Shiv Ganga Express',
  arrivalDate: '2026-12-20',
  arrivalTime: '10:00',
  estimatedDelayMinutes: '40',
  secondTrainNumber: '22436',
  secondTrainName: 'Vande Bharat Express',
  departureDate: '2026-12-20',
  departureTime: '11:00',
  transferMinutes: '15',
};

/**
 * MotoMitra Pre-Launch Website Configuration
 *
 * Replace GOOGLE_APPS_SCRIPT_URL with your deployed Google Apps Script Web App URL
 * (see google-apps-script/Code.gs and README.md for setup instructions).
 */
export const CONFIG = {
  // Paste your deployed Google Apps Script Web App URL here:
  GOOGLE_APPS_SCRIPT_URL: '',

  // Minimum number of days from today before a preferred pickup date can be chosen
  MIN_ADVANCE_DAYS: 2,

  // Preferred pickup time slots
  TIME_SLOTS: [
    { id: 'morning', label: 'Morning: 9 AM – 12 PM', shortLabel: 'Morning', range: '9 AM – 12 PM' },
    { id: 'afternoon', label: 'Afternoon: 12 PM – 3 PM', shortLabel: 'Afternoon', range: '12 PM – 3 PM' },
    { id: 'evening', label: 'Evening: 3 PM – 6 PM', shortLabel: 'Evening', range: '3 PM – 6 PM' },
  ],

  // Pickup location options
  PICKUP_LOCATIONS: ['Home', 'Office'],

  // Date flexibility options
  DATE_FLEXIBILITY_OPTIONS: ['Flexible date', 'Specific date'],

  // Exact notice message displayed after a preferred pickup selection is made
  PREFERENCE_NOTICE_MESSAGE:
    'Your preferred pickup date and time will be recorded as a request. Our team will confirm availability after launch.',
};

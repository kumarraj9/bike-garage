import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../js/config.js';
import { trackPickupPreferenceSelected } from '../js/analytics.js';
import {
  buildRegistrationPayload,
  formatCombinedPickupAddress,
  processRegistrationSubmission,
  validateRegistrationData,
} from '../js/form.js';

const FIXED_TODAY = new Date(2026, 11, 8); // Dec 8, 2026 -> min selectable is 2026-12-10

function createMockAnalyticsEnv() {
  const fbqCalls = [];
  const gtagCalls = [];
  const dataLayer = [];

  return {
    fbqCalls,
    gtagCalls,
    dataLayer,
    fbq: (...args) => fbqCalls.push(args),
    gtag: (...args) => gtagCalls.push(args),
  };
}

test('CONFIG matches exact required options and preference notice message', () => {
  assert.deepEqual(
    CONFIG.TIME_SLOTS.map((s) => s.label),
    ['Morning: 9 AM – 12 PM', 'Afternoon: 12 PM – 3 PM', 'Evening: 3 PM – 6 PM']
  );
  assert.deepEqual(CONFIG.PICKUP_LOCATIONS, ['Home', 'Office']);
  assert.deepEqual(CONFIG.DATE_FLEXIBILITY_OPTIONS, ['Flexible date', 'Specific date']);
  assert.equal(
    CONFIG.PREFERENCE_NOTICE_MESSAGE,
    'Your preferred pickup date and time will be recorded as a request. Our team will confirm availability after launch.'
  );
});

test('allows exploring customers to submit without a preferred date or time', () => {
  const result = validateRegistrationData(
    {
      fullName: 'Rohan Verma',
      phone: '9876543210',
      email: '',
      preferredPickupDate: '',
      preferredPickupTime: '',
      dateFlexibility: '',
    },
    { today: FIXED_TODAY }
  );

  assert.equal(result.isValid, true);
  assert.deepEqual(result.errors, {});
});

test('requires preferred time and date when Specific date is chosen', () => {
  const missingTime = validateRegistrationData(
    {
      fullName: 'Rohan Verma',
      phone: '9876543210',
      preferredPickupDate: '2026-12-12',
      dateFlexibility: 'Specific date',
      preferredPickupTime: '',
    },
    { today: FIXED_TODAY }
  );

  assert.equal(missingTime.isValid, false);
  assert.ok(missingTime.errors.preferredPickupTime);
  assert.equal(missingTime.errors.preferredPickupDate, undefined);

  const missingDateAndTime = validateRegistrationData(
    {
      fullName: 'Rohan Verma',
      phone: '9876543210',
      preferredPickupDate: '',
      dateFlexibility: 'Specific date',
      preferredPickupTime: '',
    },
    { today: FIXED_TODAY }
  );

  assert.equal(missingDateAndTime.isValid, false);
  assert.ok(missingDateAndTime.errors.preferredPickupDate);
  assert.ok(missingDateAndTime.errors.preferredPickupTime);
});

test('allows Flexible date with preferred date and optional time', () => {
  const result = validateRegistrationData(
    {
      fullName: 'Priya Nair',
      phone: '+91 9876543210',
      preferredPickupDate: '2026-12-10',
      dateFlexibility: 'Flexible date',
      preferredPickupTime: '',
    },
    { today: FIXED_TODAY }
  );

  assert.equal(result.isValid, true);
});

test('rejects dates earlier than 2 days ahead', () => {
  const result = validateRegistrationData(
    {
      fullName: 'Priya Nair',
      phone: '9876543210',
      preferredPickupDate: '2026-12-09',
      dateFlexibility: 'Flexible date',
    },
    { today: FIXED_TODAY }
  );

  assert.equal(result.isValid, false);
  assert.ok(result.errors.preferredPickupDate);
});

test('buildRegistrationPayload includes exact Google Sheets columns and combined address', () => {
  assert.equal(
    formatCombinedPickupAddress('42 MG Road', 'Indiranagar'),
    '42 MG Road (Locality: Indiranagar)'
  );

  const payload = buildRegistrationPayload({
    fullName: 'Aarav Sharma',
    phone: '9876543210',
    email: 'aarav@example.com',
    bikeModel: 'Honda Activa 6G',
    serviceInterest: 'Periodic Servicing',
    preferredPickupDate: '2026-12-11',
    preferredPickupTime: 'Morning: 9 AM – 12 PM',
    pickupLocation: 'Home',
    pickupLocality: 'Indiranagar',
    pickupAddress: '12th Main, HAL 2nd Stage',
    dateFlexibility: 'Specific date',
  });

  assert.equal(payload['Preferred Pickup Date'], '2026-12-11');
  assert.equal(payload['Preferred Pickup Time'], 'Morning: 9 AM – 12 PM');
  assert.equal(payload['Pickup Location'], 'Home');
  assert.equal(payload['Pickup Address'], '12th Main, HAL 2nd Stage (Locality: Indiranagar)');
  assert.equal(payload['Date Flexibility'], 'Specific date');
});

test('analytics: pickup_preference_selected never triggers Lead; Lead triggers only after successful submission', async () => {
  const env = createMockAnalyticsEnv();

  // 1. Calendar interaction fires pickup_preference_selected only
  trackPickupPreferenceSelected(
    {
      interactionType: 'calendar_date_selected',
      preferredDate: '2026-12-12',
      dateFlexibility: 'Flexible date',
    },
    env
  );

  assert.equal(env.fbqCalls.length, 1);
  assert.deepEqual(env.fbqCalls[0].slice(0, 2), ['trackCustom', 'pickup_preference_selected']);
  assert.equal(env.dataLayer[0].event, 'pickup_preference_selected');
  assert.equal(
    env.dataLayer.some((item) => item.event === 'Lead'),
    false
  );

  // 2. Failed validation must NOT trigger Lead
  const invalidSubmit = await processRegistrationSubmission(
    {
      fullName: 'Aarav Sharma',
      phone: '9876543210',
      preferredPickupDate: '2026-12-12',
      dateFlexibility: 'Specific date',
      preferredPickupTime: '',
    },
    {
      today: FIXED_TODAY,
      submitFn: async () => ({ ok: true }),
      analyticsEnv: env,
    }
  );

  assert.equal(invalidSubmit.ok, false);
  assert.equal(
    env.dataLayer.some((item) => item.event === 'Lead'),
    false
  );

  // 3. Failed network submission must NOT trigger Lead
  await assert.rejects(
    processRegistrationSubmission(
      {
        fullName: 'Aarav Sharma',
        phone: '9876543210',
        preferredPickupDate: '2026-12-12',
        dateFlexibility: 'Specific date',
        preferredPickupTime: 'Morning: 9 AM – 12 PM',
      },
      {
        today: FIXED_TODAY,
        submitFn: async () => {
          throw new Error('Network unavailable');
        },
        analyticsEnv: env,
      }
    )
  );

  assert.equal(
    env.dataLayer.some((item) => item.event === 'Lead'),
    false
  );

  // 4. Successful submission triggers Lead
  const validSubmit = await processRegistrationSubmission(
    {
      fullName: 'Aarav Sharma',
      phone: '9876543210',
      preferredPickupDate: '2026-12-12',
      dateFlexibility: 'Specific date',
      preferredPickupTime: 'Morning: 9 AM – 12 PM',
      pickupLocation: 'Office',
      pickupLocality: 'Koramangala',
      pickupAddress: '3rd Block',
    },
    {
      today: FIXED_TODAY,
      submitFn: async (payload) => ({ ok: true, mode: 'live', payload }),
      analyticsEnv: env,
    }
  );

  assert.equal(validSubmit.ok, true);
  const leadFbq = env.fbqCalls.find((call) => call[0] === 'track' && call[1] === 'Lead');
  assert.ok(leadFbq);
  assert.equal(env.dataLayer.filter((item) => item.event === 'Lead').length, 1);
});

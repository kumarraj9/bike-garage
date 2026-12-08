import { CONFIG } from './config.js';
import {
  formatDateDisplay,
  getMinSelectableDate,
  isDateSelectable,
  parseISODate,
} from './calendar.js';
import { trackLeadSubmission, trackPickupPreferenceSelected } from './analytics.js';

/**
 * Combines pickup address and pickup locality into a single clean string
 * for the Google Sheets `Pickup Address` column.
 */
export function formatCombinedPickupAddress(pickupAddress = '', pickupLocality = '') {
  const address = String(pickupAddress || '').trim();
  const locality = String(pickupLocality || '').trim();

  if (address && locality) {
    return `${address} (Locality: ${locality})`;
  }
  if (address) {
    return address;
  }
  if (locality) {
    return `Locality: ${locality}`;
  }
  return '';
}

/**
 * Validates customer registration + optional preferred pickup request.
 * Returns { isValid: boolean, errors: Record<string, string> }.
 */
export function validateRegistrationData(data, { today = new Date() } = {}) {
  const errors = {};

  const fullName = String(data.fullName || '').trim();
  if (fullName.length < 2) {
    errors.fullName = 'Please enter your full name.';
  }

  const rawPhone = String(data.phone || '').trim();
  const digitsOnly = rawPhone.replace(/\D/g, '');
  const normalizedPhoneDigits =
    digitsOnly.length === 12 && digitsOnly.startsWith('91')
      ? digitsOnly.slice(2)
      : digitsOnly.length === 11 && digitsOnly.startsWith('0')
        ? digitsOnly.slice(1)
        : digitsOnly;

  if (!/^[6-9]\d{9}$/.test(normalizedPhoneDigits)) {
    errors.phone = 'Please enter a valid 10-digit Indian mobile number.';
  }

  const email = String(data.email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please enter a valid email address or leave it blank.';
  }

  const preferredDate = String(data.preferredPickupDate || '').trim();
  const preferredTime = String(data.preferredPickupTime || '').trim();
  const dateFlexibility = String(data.dateFlexibility || '').trim();

  if (preferredDate) {
    const parsed = parseISODate(preferredDate);
    const minDate = getMinSelectableDate(today, CONFIG.MIN_ADVANCE_DAYS);
    if (!parsed || !isDateSelectable(parsed, minDate)) {
      errors.preferredPickupDate = `Preferred pickup date must be at least ${CONFIG.MIN_ADVANCE_DAYS} days from today.`;
    }
  }

  // Rule: If a customer chooses a specific date, require both a date and a preferred time.
  if (dateFlexibility === 'Specific date') {
    if (!preferredDate) {
      errors.preferredPickupDate =
        'Please select a preferred pickup date from the calendar for a specific date request.';
    }
    if (!preferredTime) {
      errors.preferredPickupTime =
        'Please choose a preferred pickup time slot when requesting a specific date.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Builds the exact payload expected by Google Apps Script / Google Sheets.
 * Includes the 5 required pickup preference columns alongside registration details.
 */
export function buildRegistrationPayload(data) {
  const preferredPickupDate = String(data.preferredPickupDate || '').trim();
  const preferredPickupTime = String(data.preferredPickupTime || '').trim();
  const pickupLocation = String(data.pickupLocation || '').trim();
  const pickupLocality = String(data.pickupLocality || '').trim();
  const pickupAddressRaw = String(data.pickupAddress || '').trim();
  const dateFlexibility = String(data.dateFlexibility || '').trim();

  const combinedAddress = formatCombinedPickupAddress(pickupAddressRaw, pickupLocality);

  return {
    Timestamp: new Date().toISOString(),
    'Full Name': String(data.fullName || '').trim(),
    Phone: String(data.phone || '').trim(),
    Email: String(data.email || '').trim(),
    'Bike Make & Model': String(data.bikeModel || '').trim(),
    'Service Interest': String(data.serviceInterest || '').trim(),
    'Preferred Pickup Date': preferredPickupDate,
    'Preferred Pickup Time': preferredPickupTime,
    'Pickup Location': pickupLocation,
    'Pickup Address': combinedAddress,
    'Date Flexibility': dateFlexibility,
    // CamelCase aliases for convenience in Apps Script / logging
    fullName: String(data.fullName || '').trim(),
    phone: String(data.phone || '').trim(),
    email: String(data.email || '').trim(),
    bikeModel: String(data.bikeModel || '').trim(),
    serviceInterest: String(data.serviceInterest || '').trim(),
    preferredPickupDate,
    preferredPickupTime,
    pickupLocation,
    pickupLocality,
    pickupAddress: combinedAddress,
    dateFlexibility,
  };
}

/**
 * Sends the registration payload to Google Apps Script (if configured),
 * or saves locally in preview mode when GOOGLE_APPS_SCRIPT_URL is empty.
 */
export async function submitToGoogleSheets(
  payload,
  { scriptUrl = CONFIG.GOOGLE_APPS_SCRIPT_URL, fetchFn = globalThis.fetch } = {}
) {
  if (!scriptUrl) {
    // Local preview fallback when Apps Script URL is not yet configured
    try {
      if (typeof globalThis.localStorage !== 'undefined') {
        const key = 'motomitra_preview_registrations';
        const existing = JSON.parse(globalThis.localStorage.getItem(key) || '[]');
        existing.push(payload);
        globalThis.localStorage.setItem(key, JSON.stringify(existing));
      }
    } catch {
      // Ignore storage errors in restricted environments
    }

    return { ok: true, mode: 'preview', payload };
  }

  // Use text/plain to avoid CORS preflight failures with Google Apps Script Web Apps
  const response = await fetchFn(scriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Submission failed with status ${response.status}`);
  }

  let result = null;
  try {
    result = await response.json();
  } catch {
    result = { result: 'success' };
  }

  if (result && result.result === 'error') {
    throw new Error(result.message || 'Google Sheets rejected the submission.');
  }

  return { ok: true, mode: 'live', result, payload };
}

/**
 * Pure submission coordinator used by both the DOM controller and unit tests.
 */
export async function processRegistrationSubmission(
  formData,
  { today = new Date(), submitFn = submitToGoogleSheets, analyticsEnv = globalThis } = {}
) {
  const validation = validateRegistrationData(formData, { today });
  if (!validation.isValid) {
    return {
      ok: false,
      validationErrors: validation.errors,
    };
  }

  const payload = buildRegistrationPayload(formData);
  const submissionResult = await submitFn(payload);

  // IMPORTANT: Lead fires ONLY after full registration is successfully submitted.
  trackLeadSubmission(
    {
      serviceInterest: payload.serviceInterest,
      preferredPickupDate: payload.preferredPickupDate,
      preferredPickupTime: payload.preferredPickupTime,
      dateFlexibility: payload.dateFlexibility,
      pickupLocation: payload.pickupLocation,
    },
    analyticsEnv
  );

  return {
    ok: true,
    payload,
    submissionResult,
  };
}

/**
 * Binds the registration form, calendar, preference controls, notices, and submission flow.
 */
export function initRegistrationForm({ calendar, today = new Date() } = {}) {
  const form = document.getElementById('registration-form');
  if (!form) return null;

  const state = {
    preferredPickupDate: '',
    preferredPickupTime: '',
    dateFlexibility: '',
    pickupLocation: '',
  };

  const els = {
    fullName: document.getElementById('full-name'),
    phone: document.getElementById('phone'),
    email: document.getElementById('email'),
    bikeModel: document.getElementById('bike-model'),
    serviceInterest: document.getElementById('service-interest'),
    pickupLocality: document.getElementById('pickup-locality'),
    pickupAddress: document.getElementById('pickup-address'),
    selectedDateInput: document.getElementById('preferred-pickup-date'),
    selectedDateBadge: document.getElementById('selected-date-display'),
    clearPrefBtn: document.getElementById('clear-pickup-preference'),
    timeSlotButtons: Array.from(document.querySelectorAll('[data-time-slot]')),
    timeRequiredBadge: document.getElementById('time-required-badge'),
    flexibilityButtons: Array.from(document.querySelectorAll('[data-flexibility]')),
    locationButtons: Array.from(document.querySelectorAll('[data-pickup-location]')),
    preferenceNotice: document.getElementById('pickup-preference-notice'),
    preferenceNoticeText: document.getElementById('pickup-preference-notice-text'),
    submitBtn: document.getElementById('submit-registration-btn'),
    formAlert: document.getElementById('form-alert'),
    formCard: document.getElementById('registration-card-body'),
    successPanel: document.getElementById('registration-success'),
    successSummary: document.getElementById('success-summary'),
    successModeNote: document.getElementById('success-mode-note'),
    registerAnotherBtn: document.getElementById('register-another-btn'),
  };

  function setFieldError(fieldKey, message) {
    const errorEl = document.querySelector(`[data-error-for="${fieldKey}"]`);
    if (errorEl) {
      errorEl.textContent = message || '';
      errorEl.hidden = !message;
    }

    const inputMap = {
      fullName: els.fullName,
      phone: els.phone,
      email: els.email,
      preferredPickupDate: document.getElementById('pickup-calendar'),
      preferredPickupTime: document.getElementById('time-slots-group'),
    };
    const target = inputMap[fieldKey];
    if (target) {
      target.classList.toggle('has-error', Boolean(message));
    }
  }

  function clearAllErrors() {
    ['fullName', 'phone', 'email', 'preferredPickupDate', 'preferredPickupTime'].forEach((key) =>
      setFieldError(key, '')
    );
    if (els.formAlert) {
      els.formAlert.hidden = true;
      els.formAlert.textContent = '';
    }
  }

  function hasAnyPreference() {
    return Boolean(
      state.preferredPickupDate ||
        state.preferredPickupTime ||
        state.dateFlexibility ||
        state.pickupLocation
    );
  }

  function updatePreferenceUI() {
    // Selected date label
    if (els.selectedDateInput) {
      els.selectedDateInput.value = state.preferredPickupDate;
    }
    if (els.selectedDateBadge) {
      if (state.preferredPickupDate) {
        els.selectedDateBadge.textContent = `Preferred: ${formatDateDisplay(state.preferredPickupDate)}`;
        els.selectedDateBadge.classList.add('is-active');
      } else {
        els.selectedDateBadge.textContent = 'No date selected (optional for exploring)';
        els.selectedDateBadge.classList.remove('is-active');
      }
    }

    // Time slot buttons
    els.timeSlotButtons.forEach((btn) => {
      const value = btn.dataset.timeSlot;
      const selected = state.preferredPickupTime === value;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    // Required badge for time slot when Specific date is chosen
    const timeIsRequired = state.dateFlexibility === 'Specific date';
    if (els.timeRequiredBadge) {
      els.timeRequiredBadge.textContent = timeIsRequired ? 'Required for specific date' : 'Optional';
      els.timeRequiredBadge.classList.toggle('is-required', timeIsRequired);
    }

    // Flexibility buttons
    els.flexibilityButtons.forEach((btn) => {
      const value = btn.dataset.flexibility;
      const selected = state.dateFlexibility === value;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    // Location buttons
    els.locationButtons.forEach((btn) => {
      const value = btn.dataset.pickupLocation;
      const selected = state.pickupLocation === value;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    // Clear button visibility
    if (els.clearPrefBtn) {
      els.clearPrefBtn.hidden = !hasAnyPreference();
    }

    // Required notice message after selection
    if (els.preferenceNotice && els.preferenceNoticeText) {
      const showNotice = hasAnyPreference();
      els.preferenceNotice.hidden = !showNotice;
      if (showNotice) {
        els.preferenceNoticeText.textContent = CONFIG.PREFERENCE_NOTICE_MESSAGE;
      }
    }
  }

  function recordPreferenceInteraction(interactionType) {
    updatePreferenceUI();
    trackPickupPreferenceSelected({
      interactionType,
      preferredDate: state.preferredPickupDate,
      preferredTime: state.preferredPickupTime,
      dateFlexibility: state.dateFlexibility,
      pickupLocation: state.pickupLocation,
    });
  }

  // Wire Calendar selection
  if (calendar) {
    calendar.onChange = (isoDate) => {
      state.preferredPickupDate = isoDate;
      if (isoDate && !state.dateFlexibility) {
        state.dateFlexibility = 'Flexible date';
      }
      setFieldError('preferredPickupDate', '');
      if (isoDate) {
        recordPreferenceInteraction('calendar_date_selected');
      } else {
        updatePreferenceUI();
      }
    };
  }

  // Wire Time slot pills
  els.timeSlotButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.timeSlot;
      state.preferredPickupTime = state.preferredPickupTime === value ? '' : value;
      setFieldError('preferredPickupTime', '');
      recordPreferenceInteraction('time_slot_selected');
    });
  });

  // Wire Date Flexibility pills
  els.flexibilityButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.flexibility;
      state.dateFlexibility = state.dateFlexibility === value ? '' : value;
      setFieldError('preferredPickupDate', '');
      setFieldError('preferredPickupTime', '');
      recordPreferenceInteraction('date_flexibility_selected');
    });
  });

  // Wire Pickup Location pills
  els.locationButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.pickupLocation;
      state.pickupLocation = state.pickupLocation === value ? '' : value;
      recordPreferenceInteraction('pickup_location_selected');
    });
  });

  // Clear all pickup preferences (for users who decide they are just exploring)
  if (els.clearPrefBtn) {
    els.clearPrefBtn.addEventListener('click', () => {
      state.preferredPickupDate = '';
      state.preferredPickupTime = '';
      state.dateFlexibility = '';
      state.pickupLocation = '';
      if (calendar) {
        calendar.clear({ silent: true });
      }
      setFieldError('preferredPickupDate', '');
      setFieldError('preferredPickupTime', '');
      updatePreferenceUI();
    });
  }

  // Clear inline errors on input
  [els.fullName, els.phone, els.email].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', () => {
      const map = {
        'full-name': 'fullName',
        phone: 'phone',
        email: 'email',
      };
      const key = map[input.id];
      if (key) setFieldError(key, '');
    });
  });

  function collectFormData() {
    return {
      fullName: els.fullName?.value || '',
      phone: els.phone?.value || '',
      email: els.email?.value || '',
      bikeModel: els.bikeModel?.value || '',
      serviceInterest: els.serviceInterest?.value || '',
      preferredPickupDate: state.preferredPickupDate,
      preferredPickupTime: state.preferredPickupTime,
      dateFlexibility: state.dateFlexibility,
      pickupLocation: state.pickupLocation,
      pickupLocality: els.pickupLocality?.value || '',
      pickupAddress: els.pickupAddress?.value || '',
    };
  }

  function renderSuccessSummary(payload, mode) {
    if (els.formCard) els.formCard.hidden = true;
    if (els.successPanel) els.successPanel.hidden = false;

    if (els.successSummary) {
      const rows = [
        ['Name', payload['Full Name']],
        ['Mobile', payload.Phone],
      ];
      if (payload['Bike Make & Model']) rows.push(['Two-Wheeler', payload['Bike Make & Model']]);
      if (payload['Preferred Pickup Date']) {
        rows.push(['Preferred Date', formatDateDisplay(payload['Preferred Pickup Date'])]);
      } else {
        rows.push(['Preferred Date', 'Not specified (Exploring)']);
      }
      if (payload['Date Flexibility']) rows.push(['Date Flexibility', payload['Date Flexibility']]);
      if (payload['Preferred Pickup Time']) {
        rows.push(['Preferred Time', payload['Preferred Pickup Time']]);
      }
      if (payload['Pickup Location']) rows.push(['Pickup Location', payload['Pickup Location']]);
      if (payload['Pickup Address']) rows.push(['Pickup Address', payload['Pickup Address']]);

      els.successSummary.innerHTML = '';
      rows.forEach(([label, val]) => {
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.textContent = val;
        els.successSummary.append(dt, dd);
      });
    }

    if (els.successModeNote) {
      els.successModeNote.hidden = mode !== 'preview';
    }

    els.successPanel?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAllErrors();

    const data = collectFormData();
    const originalBtnText = els.submitBtn?.textContent || 'Register Pre-Launch Interest';

    if (els.submitBtn) {
      els.submitBtn.disabled = true;
      els.submitBtn.textContent = 'Recording your request…';
    }

    try {
      const result = await processRegistrationSubmission(data, { today });

      if (!result.ok) {
        Object.entries(result.validationErrors).forEach(([key, msg]) => {
          setFieldError(key, msg);
        });
        if (els.formAlert) {
          els.formAlert.textContent = 'Please check the highlighted fields before submitting.';
          els.formAlert.hidden = false;
        }
        return;
      }

      renderSuccessSummary(result.payload, result.submissionResult?.mode);
    } catch (err) {
      if (els.formAlert) {
        els.formAlert.textContent =
          'We could not record your request right now. Please try again in a moment.';
        els.formAlert.hidden = false;
      }
      console.error('Registration submission error:', err);
    } finally {
      if (els.submitBtn) {
        els.submitBtn.disabled = false;
        els.submitBtn.textContent = originalBtnText;
      }
    }
  });

  if (els.registerAnotherBtn) {
    els.registerAnotherBtn.addEventListener('click', () => {
      form.reset();
      state.preferredPickupDate = '';
      state.preferredPickupTime = '';
      state.dateFlexibility = '';
      state.pickupLocation = '';
      if (calendar) calendar.clear({ silent: true });
      clearAllErrors();
      updatePreferenceUI();
      if (els.successPanel) els.successPanel.hidden = true;
      if (els.formCard) els.formCard.hidden = false;
    });
  }

  updatePreferenceUI();
  return { state, updatePreferenceUI };
}

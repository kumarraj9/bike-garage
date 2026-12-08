/**
 * Analytics helper for MotoMitra pre-launch validation.
 *
 * Rules:
 * 1. Track calendar / pickup preference interactions with custom event `pickup_preference_selected`.
 * 2. Never trigger the `Lead` event until the full registration form is successfully submitted.
 */

function emitToProviders(eventName, params, { isCustom = true } = {}, env = globalThis) {
  const payload = { ...params };

  // Meta Pixel
  if (typeof env.fbq === 'function') {
    if (isCustom) {
      env.fbq('trackCustom', eventName, payload);
    } else {
      env.fbq('track', eventName, payload);
    }
  }

  // Google Analytics 4 (gtag)
  if (typeof env.gtag === 'function') {
    env.gtag('event', eventName, payload);
  }

  // Google Tag Manager dataLayer
  if (Array.isArray(env.dataLayer)) {
    env.dataLayer.push({
      event: eventName,
      ...payload,
    });
  }

  // Browser CustomEvent for local verification / listeners
  if (typeof env.dispatchEvent === 'function' && typeof env.CustomEvent === 'function') {
    env.dispatchEvent(
      new env.CustomEvent('motomitra:analytics', {
        detail: { eventName, isCustom, payload },
      })
    );
  }
}

/**
 * Fires when a customer interacts with the preferred pickup calendar or preference controls.
 * Does NOT include PII and never triggers a Lead event.
 */
export function trackPickupPreferenceSelected(details = {}, env = globalThis) {
  const payload = {
    interaction_type: details.interactionType || 'calendar_selection',
    has_preferred_date: Boolean(details.preferredDate),
    preferred_date: details.preferredDate || null,
    preferred_time: details.preferredTime || null,
    date_flexibility: details.dateFlexibility || null,
    pickup_location: details.pickupLocation || null,
  };

  emitToProviders('pickup_preference_selected', payload, { isCustom: true }, env);
  return payload;
}

/**
 * Fires ONLY after the full interest registration form has passed validation
 * and been successfully submitted.
 */
export function trackLeadSubmission(details = {}, env = globalThis) {
  const payload = {
    content_name: 'MotoMitra Pre-Launch Registration',
    service_interest: details.serviceInterest || 'General Interest',
    has_pickup_preference: Boolean(
      details.preferredPickupDate || details.preferredPickupTime || details.pickupLocation
    ),
    date_flexibility: details.dateFlexibility || null,
    pickup_location: details.pickupLocation || null,
  };

  emitToProviders('Lead', payload, { isCustom: false }, env);
  return payload;
}

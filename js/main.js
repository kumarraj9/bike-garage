import { CONFIG } from './config.js';
import { PickupCalendar } from './calendar.js';
import { initRegistrationForm } from './form.js';

document.addEventListener('DOMContentLoaded', () => {
  const calendarContainer = document.getElementById('pickup-calendar');
  const today = new Date();

  const calendar = calendarContainer
    ? new PickupCalendar(calendarContainer, {
        today,
        minAdvanceDays: CONFIG.MIN_ADVANCE_DAYS,
      })
    : null;

  initRegistrationForm({ calendar, today });
});

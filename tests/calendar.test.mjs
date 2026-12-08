import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatDateDisplay,
  formatDateISO,
  getMinSelectableDate,
  getMonthGrid,
  isDateSelectable,
  parseISODate,
} from '../js/calendar.js';

test('getMinSelectableDate returns a date at least 2 days ahead', () => {
  const today = new Date(2026, 11, 8, 20, 15, 0); // Dec 8, 2026 8:15 PM
  const minDate = getMinSelectableDate(today, 2);

  assert.equal(formatDateISO(minDate), '2026-12-10');
});

test('getMinSelectableDate rolls across month and year boundaries cleanly', () => {
  const dec30 = new Date(2026, 11, 30);
  const minDate = getMinSelectableDate(dec30, 2);

  assert.equal(formatDateISO(minDate), '2027-01-01');
});

test('isDateSelectable rejects today and tomorrow, allows +2 days and beyond', () => {
  const today = new Date(2026, 11, 8);
  const minDate = getMinSelectableDate(today, 2); // 2026-12-10

  assert.equal(isDateSelectable(new Date(2026, 11, 8), minDate), false);
  assert.equal(isDateSelectable(new Date(2026, 11, 9), minDate), false);
  assert.equal(isDateSelectable(new Date(2026, 11, 10), minDate), true);
  assert.equal(isDateSelectable(new Date(2026, 11, 15), minDate), true);
});

test('parseISODate validates calendar dates strictly', () => {
  assert.equal(parseISODate('2026-02-30'), null);
  assert.equal(parseISODate('invalid'), null);

  const parsed = parseISODate('2026-12-10');
  assert.ok(parsed instanceof Date);
  assert.equal(formatDateISO(parsed), '2026-12-10');
  assert.ok(formatDateDisplay('2026-12-10').includes('2026'));
});

test('getMonthGrid marks earliest selectable date and disables earlier days', () => {
  const today = new Date(2026, 11, 8);
  const grid = getMonthGrid(2026, 11, today, 2);

  assert.equal(grid.monthLabel, 'December 2026');
  assert.equal(grid.minDateISO, '2026-12-10');

  const dec8 = grid.cells.find((c) => c.iso === '2026-12-08');
  const dec9 = grid.cells.find((c) => c.iso === '2026-12-09');
  const dec10 = grid.cells.find((c) => c.iso === '2026-12-10');

  assert.equal(dec8.isToday, true);
  assert.equal(dec8.isSelectable, false);
  assert.equal(dec9.isSelectable, false);
  assert.equal(dec10.isMinDate, true);
  assert.equal(dec10.isSelectable, true);
});

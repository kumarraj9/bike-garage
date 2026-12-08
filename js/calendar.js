import { CONFIG } from './config.js';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toLocalMidnight(date) {
  const d = date instanceof Date ? date : new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(date, days) {
  const base = toLocalMidnight(date);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

export function getMinSelectableDate(today = new Date(), minAdvanceDays = CONFIG.MIN_ADVANCE_DAYS) {
  return addDays(today, minAdvanceDays);
}

export function isDateSelectable(candidateDate, minSelectableDate) {
  const candidate = toLocalMidnight(candidateDate);
  const minimum = toLocalMidnight(minSelectableDate);
  return candidate.getTime() >= minimum.getTime();
}

export function formatDateISO(date) {
  const d = toLocalMidnight(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(isoString) {
  if (!isoString || typeof isoString !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoString.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month || parsed.getDate() !== day) {
    return null;
  }
  return parsed;
}

export function formatDateDisplay(isoString) {
  const date = parseISODate(isoString);
  if (!date) return '';
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getMonthGrid(
  year,
  monthIndex,
  today = new Date(),
  minAdvanceDays = CONFIG.MIN_ADVANCE_DAYS
) {
  const todayMid = toLocalMidnight(today);
  const minDate = getMinSelectableDate(todayMid, minAdvanceDays);
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = firstOfMonth.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i += 1) {
    const cellDate = new Date(year, monthIndex, 1 - startOffset + i);
    const inCurrentMonth = cellDate.getMonth() === monthIndex && cellDate.getFullYear() === year;
    const iso = formatDateISO(cellDate);
    const selectable = isDateSelectable(cellDate, minDate);

    cells.push({
      date: cellDate,
      iso,
      day: cellDate.getDate(),
      inCurrentMonth,
      isToday: cellDate.getTime() === todayMid.getTime(),
      isMinDate: cellDate.getTime() === minDate.getTime(),
      isSelectable: selectable,
    });
  }

  return {
    year,
    monthIndex,
    monthLabel: `${MONTH_NAMES[monthIndex]} ${year}`,
    minDateISO: formatDateISO(minDate),
    cells,
  };
}

/**
 * Accessible, mobile-friendly pre-launch preferred pickup calendar component.
 */
export class PickupCalendar {
  constructor(container, { today = new Date(), minAdvanceDays = CONFIG.MIN_ADVANCE_DAYS, onChange } = {}) {
    this.container = container;
    this.today = toLocalMidnight(today);
    this.minAdvanceDays = minAdvanceDays;
    this.minDate = getMinSelectableDate(this.today, this.minAdvanceDays);
    this.viewYear = this.minDate.getFullYear();
    this.viewMonth = this.minDate.getMonth();
    this.selectedISO = '';
    this.onChange = typeof onChange === 'function' ? onChange : () => {};

    this.render();
  }

  getSelectedDate() {
    return this.selectedISO;
  }

  setSelectedDate(isoString, { silent = false } = {}) {
    if (!isoString) {
      this.selectedISO = '';
      this.render();
      if (!silent) this.onChange('');
      return;
    }

    const parsed = parseISODate(isoString);
    if (!parsed || !isDateSelectable(parsed, this.minDate)) {
      return;
    }

    this.selectedISO = formatDateISO(parsed);
    this.viewYear = parsed.getFullYear();
    this.viewMonth = parsed.getMonth();
    this.render();
    if (!silent) this.onChange(this.selectedISO);
  }

  clear({ silent = false } = {}) {
    this.setSelectedDate('', { silent });
  }

  canGoPrevMonth() {
    const minYear = this.minDate.getFullYear();
    const minMonth = this.minDate.getMonth();
    return this.viewYear > minYear || (this.viewYear === minYear && this.viewMonth > minMonth);
  }

  goToMonth(delta) {
    const next = new Date(this.viewYear, this.viewMonth + delta, 1);
    const minMonthStart = new Date(this.minDate.getFullYear(), this.minDate.getMonth(), 1);
    if (next.getTime() < minMonthStart.getTime()) return;
    this.viewYear = next.getFullYear();
    this.viewMonth = next.getMonth();
    this.render();
  }

  render() {
    if (!this.container) return;

    const grid = getMonthGrid(this.viewYear, this.viewMonth, this.today, this.minAdvanceDays);
    const canPrev = this.canGoPrevMonth();

    this.container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'mm-cal';
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', 'Preferred pickup date calendar');

    // Header
    const header = document.createElement('div');
    header.className = 'mm-cal__header';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'mm-cal__nav-btn';
    prevBtn.setAttribute('aria-label', 'Previous month');
    prevBtn.disabled = !canPrev;
    prevBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 12L6 8L10 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    prevBtn.addEventListener('click', () => this.goToMonth(-1));

    const monthTitle = document.createElement('div');
    monthTitle.className = 'mm-cal__month-label';
    monthTitle.setAttribute('aria-live', 'polite');
    monthTitle.textContent = grid.monthLabel;

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'mm-cal__nav-btn';
    nextBtn.setAttribute('aria-label', 'Next month');
    nextBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 12L10 8L6 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    nextBtn.addEventListener('click', () => this.goToMonth(1));

    header.append(prevBtn, monthTitle, nextBtn);

    // Weekday labels
    const weekdaysRow = document.createElement('div');
    weekdaysRow.className = 'mm-cal__weekdays';
    weekdaysRow.setAttribute('role', 'row');
    WEEKDAYS.forEach((dayName) => {
      const el = document.createElement('div');
      el.className = 'mm-cal__weekday';
      el.setAttribute('role', 'columnheader');
      el.textContent = dayName;
      weekdaysRow.appendChild(el);
    });

    // Days grid
    const daysGrid = document.createElement('div');
    daysGrid.className = 'mm-cal__days';
    daysGrid.setAttribute('role', 'grid');
    daysGrid.setAttribute('aria-label', grid.monthLabel);

    grid.cells.forEach((cell) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mm-cal__day';
      btn.dataset.iso = cell.iso;
      btn.textContent = String(cell.day);

      if (!cell.inCurrentMonth) {
        btn.classList.add('is-outside');
      }
      if (cell.isToday) {
        btn.classList.add('is-today');
      }
      if (cell.isMinDate) {
        btn.classList.add('is-earliest');
      }
      if (!cell.isSelectable) {
        btn.classList.add('is-disabled');
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
      }
      if (this.selectedISO === cell.iso) {
        btn.classList.add('is-selected');
        btn.setAttribute('aria-pressed', 'true');
      } else {
        btn.setAttribute('aria-pressed', 'false');
      }

      const fullLabel = formatDateDisplay(cell.iso);
      btn.setAttribute(
        'aria-label',
        cell.isSelectable
          ? `Select preferred date ${fullLabel}`
          : `${fullLabel} (unavailable: select at least ${this.minAdvanceDays} days ahead)`
      );

      if (cell.isSelectable) {
        btn.addEventListener('click', () => {
          if (this.selectedISO === cell.iso) {
            this.setSelectedDate('');
          } else {
            this.setSelectedDate(cell.iso);
          }
        });
      }

      daysGrid.appendChild(btn);
    });

    // Footer legend
    const footer = document.createElement('div');
    footer.className = 'mm-cal__footer';
    footer.innerHTML = `
      <span class="mm-cal__legend-item">
        <span class="mm-cal__dot mm-cal__dot--selected" aria-hidden="true"></span>
        Preferred date
      </span>
      <span class="mm-cal__legend-item">
        <span class="mm-cal__dot mm-cal__dot--earliest" aria-hidden="true"></span>
        Earliest (${formatDateDisplay(grid.minDateISO)})
      </span>
    `;

    wrapper.append(header, weekdaysRow, daysGrid, footer);
    this.container.appendChild(wrapper);
  }
}

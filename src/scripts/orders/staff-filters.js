import { btn, checkbox, esc, field, icon } from './common.js';

const datePresets = {
  all: 'За всё время',
  today: 'Сегодня',
  yesterday: 'Вчера',
  week: 'Неделя',
  month: 'Месяц',
  period: 'Период'
};
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const fullDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function dropdown(name, title, options) {
  const triggerId = `staff-filter-${name}-trigger`;
  const popupId = `staff-filter-${name}-options`;
  return `<div class="staff-filter" data-staff-filter="${name}">
    <button type="button" class="btn staff-filter__trigger" id="${triggerId}" data-dropdown-target="${popupId}" aria-controls="${popupId}" aria-expanded="false">
      <span class="btn__label">${esc(title)}</span>${icon('chevron-down', 'icon--sm')}
    </button>
    <div class="dropdown staff-filter__options" id="${popupId}" role="group" aria-labelledby="${triggerId}" data-dropdown-keep-open>${options}</div>
  </div>`;
}

export function multiFilter(name, title, options, selected) {
  const values = (selected || '').split(',');
  return dropdown(name, title, options
    .map(([key, label]) => checkbox(name, esc(label), values.includes(key), key)).join(''));
}

export function renderStaffFilters(query, placeholder, controls) {
  return `<form class="staff-filters" novalidate>${field('q', 'Поиск', query.get('q'), {
    type: 'search', attrs: `placeholder="${esc(placeholder)}"`
  })}
    ${controls ? `<div class="multi-row">${controls}</div>` : ''}
    ${btn('Сбросить', 'reset', false, 'disabled')}</form>`;
}

export function hasFilters(query) {
  return !!(query.get('q')?.trim() || query.get('payment') || query.get('delivery') || dateMode(query) !== 'all');
}

export function initStaffFilters(form, onChange, today) {
  const { q, date, from, to } = form.elements;
  const reset = form.querySelector('[data-act="reset"]');
  const groups = [...form.querySelectorAll('[data-staff-filter]:not([data-staff-filter="date"])')].map(group => {
    const label = group.querySelector('.btn__label');
    return { name: group.dataset.staffFilter, label, title: label.textContent };
  });
  const setDate = date && initDateFilter(form, today, apply);

  function read() {
    const filters = new URLSearchParams();
    if (q.value.trim()) filters.set('q', q.value.trim());
    const data = new FormData(form);
    for (const { name, label, title } of groups) {
      const values = data.getAll(name);
      if (values.length) filters.set(name, values.join(','));
      label.textContent = title + (values.length ? ' · ' + values.length : '');
    }
    if (date) filters.set('date', date.value);
    if (date?.value === 'period') {
      filters.set('from', from.value);
      filters.set('to', to.value);
    }
    reset.disabled = !hasFilters(filters);
    return filters;
  }

  function apply() {
    onChange(read());
  }

  read();
  form.addEventListener('input', event => {
    if (!event.isComposing) apply();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    apply();
  });
  return function clearFilters() {
    q.value = '';
    for (const box of form.querySelectorAll('input[type=checkbox]')) box.checked = false;
    setDate?.('all');
    apply();
    q.focus({ preventScroll: true });
  };
}

export function dateMode(query) {
  const preset = query.get('date');
  if (Object.hasOwn(datePresets, preset) && preset !== 'period') return preset;
  return validDate(query.get('from')) && validDate(query.get('to')) ? 'period' : 'all';
}

const toDate = value => new Date(`${value}T00:00:00Z`);
const toISO = date => date.toISOString().slice(0, 10);

function validDate(value) {
  const date = toDate(value);
  return Number.isFinite(date.getTime()) && toISO(date) === value;
}

function addDays(value, days) {
  const date = toDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toISO(date);
}

function firstOfMonth(value, shift = 0) {
  const date = toDate(value);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + shift);
  return toISO(date);
}

export function renderDateFilter(query, { since, until }) {
  const selected = dateMode(query);
  const from = selected === 'period' && validDate(since) ? since : '';
  const to = selected === 'period' && validDate(until) ? until : '';
  const label = 'Дата · ' + datePresets[selected];
  return dropdown('date', label, `<div class="staff-date__presets" data-date-presets>${Object.entries(datePresets).map(([key, title]) =>
    `<button type="button" class="btn btn--ghost staff-date__preset" data-date-preset="${key}" aria-pressed="${selected === key}">${title}${icon('checkmark', 'icon--sm')}</button>`
  ).join('')}</div>
  <div class="staff-period" data-period hidden>
    <button type="button" class="btn btn--ghost btn--sm staff-period__back" data-date-back>${icon('chevron-left', 'icon--sm')}К вариантам даты</button>
    <div class="staff-period__month">
      <button type="button" class="btn btn--ghost btn--icon btn--sm" data-period-month="-1" aria-label="Предыдущий месяц">${icon('chevron-left', 'icon--sm')}</button>
      <strong id="staff-period-month" aria-live="polite"></strong>
      <button type="button" class="btn btn--ghost btn--icon btn--sm" data-period-month="1" aria-label="Следующий месяц">${icon('chevron-right', 'icon--sm')}</button>
    </div>
    <table class="staff-period__grid" role="grid" aria-labelledby="staff-period-month" aria-describedby="staff-period-summary">
      <thead><tr>${weekdays.map(day => `<th scope="col">${day}</th>`).join('')}</tr></thead><tbody data-period-days></tbody>
    </table>
    <p id="staff-period-summary" class="text-caption staff-period__summary" aria-live="polite"></p>
  </div>
  <input type="hidden" name="date" value="${selected}">
  <input type="hidden" name="from" value="${from}">
  <input type="hidden" name="to" value="${to}">`);
}

function initDateFilter(form, today, apply) {
  const filter = form.querySelector('[data-staff-filter="date"]');
  const trigger = filter.querySelector('.staff-filter__trigger');
  const triggerLabel = trigger.querySelector('.btn__label');
  const presets = filter.querySelector('[data-date-presets]');
  const calendar = filter.querySelector('[data-period]');
  const days = calendar.querySelector('[data-period-days]');
  const monthLabel = calendar.querySelector('#staff-period-month');
  const summary = calendar.querySelector('#staff-period-summary');
  const { date, from, to } = form.elements;
  // A partial range stays in the calendar until both days are chosen.
  let cursor, start, end;

  function setDate(preset, first = '', last = '') {
    date.value = preset;
    from.value = first;
    to.value = last;
    triggerLabel.textContent = 'Дата · ' + datePresets[preset];
    for (const button of presets.querySelectorAll('[data-date-preset]'))
      button.setAttribute('aria-pressed', String(button.dataset.datePreset === preset));
  }

  function commit(preset, first, last) {
    setDate(preset, first, last);
    trigger.click();
    trigger.focus({ preventScroll: true });
    apply();
  }

  function drawCalendar(focusDay = false) {
    const first = firstOfMonth(cursor);
    const datePrefix = first.slice(0, 7);
    const offset = (toDate(first).getUTCDay() + 6) % 7;
    const length = toDate(addDays(firstOfMonth(first, 1), -1)).getUTCDate();
    const currentDay = today();
    const rows = [];
    for (let week = 1 - offset; week <= length; week += 7) {
      const cells = weekdays.map((_, column) => {
        const day = week + column;
        if (day < 1 || day > length) return '<td></td>';
        const value = `${datePrefix}-${String(day).padStart(2, '0')}`;
        const edge = value === start || value === end;
        const between = start && value > start && value < end;
        return `<td${between ? ' data-in-range' : ''}><button type="button" class="btn btn--ghost staff-period__day" data-period-day="${value}" tabindex="${cursor === value ? 0 : -1}" aria-label="${fullDate.format(toDate(value))}" aria-pressed="${edge}"${value === currentDay ? ' aria-current="date"' : ''}>${day}</button></td>`;
      });
      rows.push(`<tr>${cells.join('')}</tr>`);
    }
    monthLabel.textContent = monthFormat.format(toDate(first));
    days.innerHTML = rows.join('');
    summary.textContent = start && end
      ? `${shortDate.format(toDate(start))} — ${shortDate.format(toDate(end))}`
      : start ? 'Выберите конец периода' : 'Выберите начало периода';
    if (focusDay) days.querySelector('[tabindex="0"]').focus({ preventScroll: true });
  }

  function showPeriod() {
    presets.hidden = true;
    calendar.hidden = false;
    start = from.value;
    end = to.value;
    cursor = start || today();
    drawCalendar(true);
  }

  filter.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.datePreset) {
      if (button.dataset.datePreset === 'period') showPeriod();
      else commit(button.dataset.datePreset);
    } else if (button === trigger || button.hasAttribute('data-date-back')) {
      calendar.hidden = true;
      presets.hidden = false;
      if (button !== trigger) presets.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    } else if (button.dataset.periodMonth) {
      cursor = firstOfMonth(cursor, Number(button.dataset.periodMonth));
      drawCalendar();
    } else if (button.dataset.periodDay) {
      cursor = button.dataset.periodDay;
      if (start && !end) return commit('period', ...[start, cursor].sort());
      start = cursor;
      end = '';
      drawCalendar(true);
    }
  });

  days.addEventListener('keydown', event => {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    cursor = addDays(event.target.dataset.periodDay, offsets[event.key]);
    drawCalendar(true);
  });
  return setDate;
}

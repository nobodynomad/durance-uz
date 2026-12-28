import { formatSum } from '../../storefront/pricing.mjs';

export const store = JSON.parse(document.getElementById('store-data').textContent);
export const locale = document.documentElement.lang === 'ru' ? 'ru' : 'uz';
export const tr = (ru, uz) => (locale === 'ru' ? ru : uz);
export const money = amount => formatSum(amount, locale);
export const esc = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );
export const path = (page, id) => {
  const shop = page === 'operator' && locale === 'uz' ? store.shop + '../' : store.shop;
  return shop + 'order/' + page + '.html' + (id ? '?id=' + encodeURIComponent(id) : '');
};
export const catalog = store.shop + 'candles.html';
export const params = new URLSearchParams(location.search);
export const apiRoot = '/api/durance/';
export const cod = 'cash_on_delivery';
export const payName = key => ({ click: 'Click', payme: 'Payme', [cod]: tr('При получении', 'Qabul qilishda') })[key];
export const deliveryName = method => (method === 'pickup' ? tr('Самовывоз', 'Olib ketish') : tr('Курьер', 'Kuryer'));
export const localized = (tariff, key) => (locale === 'uz' && tariff[key + '_uz'] ? tariff[key + '_uz'] : tariff[key]);
export const free = tr('Бесплатно', 'Bepul');
export const shipping = fee => (fee ? money(fee) : free);
export const statuses = {
  NEW: tr('Оформлен', 'Rasmiylashtirildi'),
  AWAITING_PAYMENT: tr('Ожидает оплаты', 'To‘lov kutilmoqda'),
  PAID: tr('Оплачен', 'To‘landi'),
  PROCESSING: tr('В работе', 'Tayyorlanmoqda'),
  READY: tr('Собран', 'Tayyor'),
  IN_DELIVERY: tr('Передан курьеру', 'Kuryerga topshirildi'),
  COMPLETED: tr('Выполнен', 'Bajarildi'),
  CANCELLED: tr('Отменён', 'Bekor qilindi'),
  EXPIRED: tr('Не оплачен вовремя', 'Vaqtida to‘lanmadi')
};
export const statusName = (status, method) =>
  status === 'READY' && method === 'pickup' ? tr('Готов к выдаче', 'Olib ketishga tayyor') : statuses[status];
export const reasons = {
  customer_request: tr('Клиент попросил', 'Mijoz iltimosiga ko‘ra'),
  out_of_stock: tr('Нет товара', 'Mahsulot qolmagan'),
  no_contact: tr('Не дозвонились', 'Bog‘lanib bo‘lmadi'),
  delivery_refused: tr('Отказ при доставке', 'Qabul qilish rad etildi'),
  payment_failed: tr('Оплата не прошла', 'To‘lov amalga oshmadi'),
  other: tr('Другое', 'Boshqa sabab'),
  payment_timeout: tr('Срок резерва истёк', 'Band qilish muddati tugadi')
};
export const paymentStatus = {
  CREATED: tr('Ожидает оплаты', 'To‘lov kutilmoqda'),
  PAID: tr('Оплачен', 'To‘landi'),
  FAILED: tr('Не оплачен', 'To‘lanmadi'),
  REFUNDED: tr('Деньги возвращены', 'Pul qaytarildi')
};
export const lastPay = order => order.payments[order.payments.length - 1];
export function badge(order) {
  const tones = {
    AWAITING_PAYMENT: 'attention',
    PAID: 'success',
    COMPLETED: 'success',
    CANCELLED: 'neutral',
    EXPIRED: 'neutral'
  };
  return `<span class="tag order-badge" data-tone="${tones[order.status] || 'info'}">${statusName(order.status, order.delivery.method)}</span>`;
}
export const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true"><use href="${store.photo}../sprite.svg#icon-${name}-regular"></use></svg>`;
export const btn = (label, action, primary = false, extra = '') =>
  `<button type="button" class="btn btn--${primary ? 'primary' : 'secondary'}" data-act="${action}" ${extra}>${label}</button>`;
export const link = (href, label, primary = false) =>
  `<a class="btn btn--${primary ? 'primary' : 'secondary'}" href="${esc(href)}">${label}</a>`;
export const textLink = (href, label) =>
  `<a class="text-link" href="${esc(href)}">${label}${icon('arrow-right', 'icon--sm')}</a>`;
export const notice = text => `<p class="order-notice" role="status">${text}</p>`;
export const empty = (title, body = '', actions = '', mark = 'box') =>
  `<section class="order-empty">${icon(mark, 'icon--lg')}<h2>${title}</h2>${body ? `<p>${body}</p>` : ''}<div class="order-actions">${actions}</div></section>`;
export const skeleton = () =>
  `<div class="order-skeleton" role="status" aria-label="${tr('Загрузка', 'Yuklanmoqda')}"><i></i><i></i><i></i></div>`;
export const date = ts =>
  new Intl.DateTimeFormat(tr('ru-RU', 'uz-UZ'), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Tashkent'
  }).format(ts * 1000);
export const validPhone = value => /^\+998\d{9}$/.test(value.replace(/[\s()-]/g, ''));
export const tel = raw => {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (raw?.startsWith('+') && !digits.startsWith('998')) return raw;
  if (digits.startsWith('998')) digits = digits.slice(3);
  if (digits.length > 9) return raw;
  if (!digits) return raw ? '+998' : '';
  const n = digits;
  return (
    '+998 (' +
    n.slice(0, 2) +
    (n.length > 2 ? ') ' + n.slice(2, 5) : '') +
    (n.length > 5 ? '-' + n.slice(5, 7) : '') +
    (n.length > 7 ? '-' + n.slice(7, 9) : '')
  );
};

const clock = { offset: 0 };
export const now = () => Math.floor(Date.now() / 1000) + clock.offset;
export const remaining = end => {
  const s = Math.max(0, end - now());
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
export const timer = end =>
  `<span class="reserve-time">${icon('clock', 'icon--sm')}${tr('Резерв действует ещё', 'Band qilish muddati')} <b data-until="${end}">${remaining(end)}</b></span>`;
export function updateClocks() {
  for (const el of document.querySelectorAll('[data-until]')) el.textContent = remaining(Number(el.dataset.until));
}

export async function api(route, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const options = { cache: 'no-store', signal: controller.signal };
  if (body !== undefined) {
    Object.assign(options, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  let result, response;
  try {
    response = await fetch(apiRoot + route, options);
    result = await response.json();
  } catch {
    throw Object.assign(new Error('network'), { code: 'network' });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok)
    throw Object.assign(new Error(result.error), result, { code: result.error, status: response.status });
  if (result?.now) clock.offset = result.now - Math.floor(Date.now() / 1000);
  return result;
}

let loading;
export let state;
export function acceptState(next) {
  state = next;
  try {
    localStorage.setItem(
      'durance:bag',
      JSON.stringify({ guest: !next.profile, lines: next.cart.lines.map(({ id, qty }) => ({ id, qty })) })
    );
  } catch {}
  document.dispatchEvent(new CustomEvent('durance:state'));
  return next;
}
export async function loadState(fresh = false) {
  if (loading) return loading;
  if (state && !fresh) return state;
  loading = (async () => {
    let next = await api('state');
    const legacy = {};
    try {
      for (const id of Object.keys(store.cartProducts)) {
        const qty = Number(localStorage.getItem('durance:cart:' + id));
        if (Number.isSafeInteger(qty) && qty > 0) legacy[id] = qty;
      }
    } catch {}
    if (next.needsImport || Object.keys(legacy).length) {
      let lines = legacy;
      if (!next.profile && !next.cart.lines.length && !Object.keys(legacy).length) {
        try {
          const saved = JSON.parse(localStorage.getItem('durance:bag'));
          if (saved?.guest && Array.isArray(saved.lines))
            lines = Object.fromEntries(saved.lines.map(x => [x.id, x.qty]));
        } catch {}
      }
      next = await api('cart/import', { lines });
      try {
        for (const id of Object.keys(legacy)) localStorage.removeItem('durance:cart:' + id);
      } catch {}
    }
    return acceptState(next);
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}

let fieldId = 0;
export function field(name, label, value = '', opts = {}) {
  const id = 'order-field-' + ++fieldId;
  const attrs = `id="${id}" name="${name}" aria-describedby="${id}-error${opts.hint ? ' ' + id + '-hint' : ''}" ${opts.attrs || ''}`;
  let control;
  if (opts.options) {
    const search = opts.search
      ? `data-select-search="${esc(opts.search.label)}" data-select-empty="${esc(opts.search.empty)}"`
      : '';
    const placeholder = opts.placeholder
      ? `<option value="" disabled hidden${value === '' ? ' selected' : ''}>${esc(opts.placeholder)}</option>`
      : '';
    control = `<span class="select"><select class="select__input" ${attrs} ${search}>${placeholder}${opts.options
      .map(
        ([key, text, detail]) =>
          `<option value="${esc(key)}"${String(key) === String(value) ? ' selected' : ''}${detail ? ` data-select-detail="${esc(detail)}"` : ''}>${esc(text)}</option>`
      )
      .join('')}</select>${icon('chevron-down', 'select__icon icon--sm')}</span>`;
  } else if (opts.area) control = `<textarea class="textarea" rows="3" ${attrs}>${esc(value)}</textarea>`;
  else
    control = `<span class="input-text"><input class="input-text__input" type="${opts.type || 'text'}" ${attrs} value="${esc(value)}"></span>`;
  const caption = label ? `<label class="form-control__label" for="${id}">${label}</label>` : '';
  return `<div class="form-control ${opts.wide ? 'field-wide' : ''}">${caption}${control}
    ${opts.hint ? `<span id="${id}-hint" class="form-control__hint">${opts.hint}</span>` : ''}
    <span class="field-error" id="${id}-error" data-error-for="${name}" aria-live="polite"></span></div>`;
}
export function nameParts({ name, firstName, lastName }) {
  if (firstName != null && lastName != null) return { firstName, lastName };
  const [first, ...last] = (name ?? '').trim().split(/\s+/);
  return { firstName: first, lastName: last.join(' ') };
}
export function nameFields(contact) {
  const { firstName, lastName } = nameParts(contact);
  return field('firstName', tr('Имя', 'Ism'), firstName, { attrs: 'autocomplete="given-name" required maxlength="100"' }) +
    field('lastName', tr('Фамилия', 'Familiya'), lastName, { attrs: 'autocomplete="family-name" required maxlength="100"' });
}
export function phoneField(value, { readonly = false, hint = '' } = {}) {
  return field('phone', tr('Телефон', 'Telefon'), tel(value), {
    type: 'tel', attrs: 'autocomplete="tel" required placeholder="+998 (__) ___-__-__"' + (readonly ? ' readonly' : ''), hint
  });
}
export function contactEmail(value, { required = false } = {}) {
  return field('email', 'E-mail', value, {
    type: 'email', attrs: 'autocomplete="email" maxlength="254"' + (required ? ' required' : '')
  });
}
export const checkbox = (name, label, checked = false, value = 'on') =>
  `<label class="checkbox"><input type="checkbox" class="checkbox__input" name="${esc(name)}" value="${esc(value)}"${checked ? ' checked' : ''}><span class="checkbox__box">${icon('checkmark', 'checkbox__icon')}</span><span class="checkbox__label">${label}</span></label>`;
export const radio = (name, value, label, detail, selected, mark = '') =>
  `<label class="choice-card"><input type="radio" name="${name}" value="${esc(value)}" ${selected ? 'checked' : ''}>${mark}<span><strong>${label}</strong>${detail ? `<small>${detail}</small>` : ''}</span></label>`;
export const submit = (label, disabled = false) =>
  `<button type="submit" class="btn btn--primary" ${disabled ? 'disabled' : ''}>${label}</button>`;
export const formData = form => Object.fromEntries(new FormData(form));
export const errors = {
  network: tr(
    'Ошибка сети. Проверьте соединение и попробуйте ещё раз.',
    'Tarmoq xatosi. Ulanishni tekshirib, yana urinib ko‘ring.'
  ),
  login: tr('Войдите в личный кабинет', 'Shaxsiy kabinetga kiring'),
  missing: tr('Заказ не найден', 'Buyurtma topilmadi'),
  transition: tr('Статус заказа изменился. Обновите страницу.', 'Buyurtma holati o‘zgardi. Sahifani yangilang.'),
  validation: tr('Проверьте значение', 'Qiymatni tekshiring'),
  expired: tr('Резерв истёк', 'Band qilish muddati tugadi'),
  stock_changed: tr('Недостаточно товара для резерва', 'Band qilish uchun mahsulot yetarli emas'),
  operator_login: 'Укажите e-mail оператора',
  boutique_missing: 'Бутик уже удалён. Обновите список.',
  code_expired: tr('Сеанс входа истёк. Запросите новый код.', 'Kirish seansi tugadi. Yangi kod so‘rang.'),
  payment_invalid: tr('Проверьте данные платежа', 'To‘lov ma’lumotlarini tekshiring'),
  forbidden: tr('Доступ ограничен', 'Ruxsat berilmagan')
};
export const errorText = e => errors[e.code] || errors.network;
const fieldMessages = {
  name: tr('Укажите имя и фамилию', 'Ism va familiyangizni kiriting'),
  firstName: tr('Укажите имя', 'Ismingizni kiriting'),
  lastName: tr('Укажите фамилию', 'Familiyangizni kiriting'),
  phone: tr('Проверьте номер телефона', 'Telefon raqamini tekshiring'),
  email: tr('Введите корректный e-mail', 'To‘g‘ri e-mail kiriting'),
  address: tr('Укажите улицу и дом', 'Ko‘cha va uy raqamini kiriting'),
  tariff: tr('Выберите бутик', 'Butikni tanlang'),
  reason: 'Выберите причину отмены',
  comment: tr('Проверьте комментарий', 'Izohni tekshiring'),
  method: 'Выберите способ оплаты'
};
export function fieldError(form, name, msg) {
  const node = Array.from(form.querySelectorAll('[data-error-for]')).find(el => el.dataset.errorFor === name);
  if (node) node.textContent = msg;
  const input = form.elements.namedItem(name);
  if (input?.setAttribute) input.setAttribute('aria-invalid', String(!!msg));
  return !!node;
}
function checkField(form, input) {
  if (!input.name || input.disabled || !input.willValidate) return true;
  const value = input.value.trim();
  const invalid =
    !input.validity.valid ||
    (input.required && !value) ||
    (input.name === 'name' && value.length < 2) ||
    (input.type === 'email' && !!value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ||
    (input.name === 'phone' && !validPhone(value));
  fieldError(form, input.name, invalid ? fieldMessages[input.name] || errors.validation : '');
  return !invalid;
}
export function focusField(field, options) {
  const control = field?.closest?.('.select')?.querySelector('.select__control') || field;
  control?.focus?.(options);
}
export function validate(form) {
  let first;
  for (const input of form.elements) {
    if (!checkField(form, input) && !first) first = input;
  }
  const { firstName, lastName } = form.elements;
  if (!first && firstName && lastName && [...`${firstName.value.trim()} ${lastName.value.trim()}`].length > 100) {
    fieldError(form, 'lastName', tr('Имя и фамилия вместе должны быть не длиннее 100 символов', 'Ism va familiya jami 100 belgidan oshmasligi kerak'));
    first = lastName;
  }
  focusField(first);
  return !first;
}
export function showError(container, error) {
  const form = container.matches('form') ? container : container.querySelector('form');
  if (form && error.field && fieldError(form, error.field, fieldMessages[error.field] || errorText(error))) {
    focusField(form.elements.namedItem(error.field));
    return;
  }
  let box = container.querySelector('[data-error-box]');
  if (!box) {
    box = document.createElement('p');
    box.dataset.errorBox = '';
    box.className = 'order-error';
    box.setAttribute('role', 'alert');
    container.append(box);
  }
  box.textContent = errorText(error);
}
export async function busy(el, fn, container) {
  if (el?.dataset.busy) return;
  if (el) {
    el.dataset.busy = '1';
    el.setAttribute('aria-busy', 'true');
  }
  try {
    await fn();
  } catch (e) {
    showError(container, e);
  } finally {
    if (el) {
      delete el.dataset.busy;
      el.removeAttribute('aria-busy');
    }
  }
}
export function dialog(title, content, confirm, action) {
  const el = document.createElement('dialog');
  el.className = 'order-dialog';
  const id = 'dialog-title-' + ++fieldId;
  const body = action
    ? `<form novalidate class="order-stack">${content}<div class="order-error" role="alert" data-error-box></div><div class="order-actions">${submit(confirm)}${btn(tr('Назад', 'Orqaga'), 'close')}</div></form>`
    : content;
  el.setAttribute('aria-labelledby', id);
  el.innerHTML = `<div class="dialog-head"><h2 id="${id}">${title}</h2><button class="btn btn--ghost btn--icon" type="button" data-close aria-label="${tr('Закрыть', 'Yopish')}">${icon('dismiss')}</button></div>${body}`;
  document.body.append(el);
  el.onclick = e => {
    if (e.target.closest('[data-close],[data-act="close"]')) el.close();
  };
  if (!action) {
    const isBackdrop = event => {
      if (event.target !== el) return false;
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
    };
    let pressedBackdrop = false;
    el.addEventListener('pointerdown', event => { pressedBackdrop = isBackdrop(event); });
    el.addEventListener('click', event => {
      if (pressedBackdrop && isBackdrop(event)) el.close();
      pressedBackdrop = false;
    });
  }
  el.onsubmit = e => {
    if (!action) return;
    e.preventDefault();
    const f = e.target;
    if (validate(f))
      busy(
        e.submitter || f,
        async () => {
          await action(formData(f), f);
          el.close();
        },
        f
      );
  };
  el.addEventListener('close', () => el.remove(), { once: true });
  el.showModal();
  return el;
}
export function wire(root, { click, change, input, send } = {}) {
  root.onclick = e => {
    const button = e.target.closest('button[data-act]');
    if (button && click) busy(button, () => click(button.dataset.act, button), root);
  };
  root.onsubmit = e => {
    if (!send) return;
    e.preventDefault();
    if (validate(e.target)) busy(e.submitter || e.target, () => send(e.target), e.target);
  };
  root.onfocusout = e => {
    const select = e.target.closest('.select');
    if (select?.contains(e.relatedTarget)) return;
    const input = select?.querySelector('select') || e.target;
    if (input?.form && input.closest('.form-control')) checkField(input.form, input);
  };
  root.onchange = change ? e => change(e.target) : null;
  root.oninput = e => {
    const el = e.target;
    if (el.name === 'phone') {
      const raw = el.value;
      const caret = el.selectionStart;
      const formatted = tel(raw);
      if (formatted !== raw) {
        const digits = raw.slice(0, caret).replace(/\D/g, '').length;
        const prefix = raw.startsWith('+') || raw.replace(/\D/g, '').startsWith('998') ? 0 : 3;
        const positions = [...formatted.matchAll(/\d/g)];
        const next = positions[Math.min(digits + prefix, positions.length) - 1]?.index;
        el.value = formatted;
        if (next !== undefined) el.setSelectionRange(next + 1, next + 1);
      }
    }
    if (el.form && el.name) fieldError(el.form, el.name, '');
    input?.(el);
  };
}
export function failure(root, e, retry) {
  if (e.code === 'missing') {
    root.innerHTML = empty(
      errorText(e),
      '',
      root.dataset.page === 'operator'
        ? link(path('operator'), 'К заказам', true)
        : link(path('account'), tr('Мои заказы', 'Buyurtmalarim'), true) + link(catalog, tr('В каталог', 'Katalogga'))
    );
    return;
  }
  root.innerHTML = empty(errorText(e), '', btn(tr('Повторить', 'Qayta urinish'), 'retry', true), 'warning');
  wire(root, { click: retry });
}

import {
  tr,
  esc,
  path,
  catalog,
  params,
  state,
  api,
  loadState,
  icon,
  tel,
  field,
  phoneField,
  validPhone,
  contactEmail,
  nameFields,
  formData,
  submit,
  wire,
  btn,
  link,
  empty,
  badge,
  date,
  payName,
  deliveryName,
  paymentStatus,
  lastPay,
  money,
  store,
  locale,
  now,
  dialog,
  showError
} from './common.js';
import { address, detailView, paymentAction } from './details.js';
import { beginPayment, restore, buyer } from './payment.js';
import { authDrawerId, supportContacts } from '../../storefront/order-pages.mjs';
import { showDialogDrawer } from '../components/drawer.js';
import { initAccordions } from '../components/accordion.js';
import { initTabs } from '../components/tabs.js';

const filtering = {
  all: tr('Все', 'Barchasi'),
  active: tr('Активные', 'Faol'),
  done: tr('Выполненные', 'Bajarilgan'),
  closed: tr('Отменённые', 'Bekor qilingan')
};
const sections = {
  profile: { label: tr('Профиль', 'Profil'), render: renderProfile },
  orders: { label: tr('Заказы', 'Buyurtmalar'), render: renderOrders },
  returns: { label: tr('Возвраты', 'Qaytarishlar'), render: renderReturns },
  addresses: { label: tr('Адреса', 'Manzillar'), render: renderAddresses },
  faq: { label: 'FAQ', render: renderFaq },
  support: { label: tr('Поддержка', 'Yordam'), render: renderSupport }
};

function renderAccountMenu(profile, current) {
  const name = profile.name?.trim();
  const phone = tel(profile.phone);
  return `<aside class="account-nav order-panel"><div class="account-nav__identity">
    <strong>${esc(name || phone)}</strong>${name ? `<small>${esc(phone)}</small>` : ''}
    </div><nav class="account-nav__links" aria-label="${tr('Разделы личного кабинета', 'Shaxsiy kabinet bo‘limlari')}">
    ${Object.entries(sections).map(([key, { label }]) =>
      `<button type="button" class="btn btn--ghost" data-act="${key}"${key === current ? ' aria-current="page"' : ''}>${label}</button>`
    ).join('')}
    <button type="button" class="btn btn--ghost" data-act="logout">${tr('Выйти', 'Chiqish')}</button></nav></aside>`;
}

function renderProfile({ profile }) {
  return `<form class="account-profile order-panel order-stack" novalidate><div class="field-grid">${nameFields(profile)}</div>
    ${phoneField(profile.phone, { readonly: true })}${contactEmail(profile.email)}${submit(tr('Сохранить', 'Saqlash'))}<p role="status" data-saved></p></form>`;
}

function orderCard(order, href, paymentNote = '') {
  const caption = tr('Заказ', 'Buyurtma') + ' № ' + order.number;
  const pay = lastPay(order);
  const note = paymentNote || (order.status === 'AWAITING_PAYMENT' && pay.status === 'FAILED' ? paymentStatus.FAILED : '');
  const quantity = order.items.reduce((sum, item) => sum + item.qty, 0);
  return `<article class="order-list-card" data-order-id="${order.id}"><div class="card-title"><div><a class="order-number" href="${esc(href)}">${caption}</a><small>${date(order.created)}</small></div>${badge(order)}</div>
    <div class="order-previews">${order.items.slice(0, 4).map(item =>
      `<img width="66" height="66" src="${store.photo}${item.id}.webp" alt="${esc(item.labels[locale][0])}">`
    ).join('')}</div><div class="card-title"><div><strong>${money(order.total)}</strong> · <span class="nowrap">${quantity} ${tr('шт.', 'dona')}</span> · ${payName(pay.provider)} · ${deliveryName(order.delivery.method)}${note ? `<small>${note}</small>` : ''}</div>
    <div class="order-actions">${paymentAction(order)}${link(href, tr('Подробнее', 'Batafsil'))}</div></div></article>`;
}

function renderOrders({ orders, selected }) {
  const groups = { all: orders, active: [], done: [], closed: [] };
  for (const order of orders) {
    if (order.status === 'COMPLETED') groups.done.push(order);
    else if (['EXPIRED', 'CANCELLED'].includes(order.status)) groups.closed.push(order);
    else groups.active.push(order);
  }
  const emptyOrders = empty(
    orders.length ? tr('Нет заказов с таким статусом', 'Bu holatda buyurtmalar yo‘q') : tr('Заказов пока нет', 'Hozircha buyurtmalar yo‘q'),
    '', link(catalog, tr('В каталог', 'Katalogga'), true)
  );
  return `<div class="tabs account-orders"><div class="tabs__list" aria-label="${tr('Статус заказа', 'Buyurtma holati')}">
    ${Object.entries(filtering).map(([key, label]) =>
      `<button type="button" class="tabs__trigger" id="account-filter-${key}" data-filter="${key}" aria-selected="${selected === key}">${label}</button>`
    ).join('')}</div><div class="tabs__panels">
    ${Object.entries(groups).map(([key, list]) => {
      const cards = list.map(order => orderCard(order, accountUrl({ id: order.id, filter: key })));
      return `<div class="tabs__panel order-stack" id="account-orders-${key}"${selected === key ? '' : ' hidden'}>${cards.length ? cards.join('<hr>') : emptyOrders}</div>`;
    }).join('')}</div></div>`;
}

function renderReturns({ orders, selected }) {
  const returns = orders.filter(order => lastPay(order).status === 'REFUNDED' ||
    (order.status === 'CANCELLED' && lastPay(order).status === 'PAID'));
  const terms = link(path('terms') + '#returns', tr('Условия возврата', 'Qaytarish shartlari'), true);
  if (!returns.length) return empty(tr('Возвратов пока нет', 'Hozircha qaytarishlar yo‘q'), '', terms);
  const cards = returns.map(order => orderCard(order, accountUrl({ id: order.id, section: 'returns', filter: selected }),
    lastPay(order).status === 'REFUNDED' ? paymentStatus.REFUNDED : tr('Ожидает возврата', 'Pul qaytarilishi kutilmoqda')));
  return `<div class="order-stack">${cards.join('<hr>')}</div><div>${terms}</div>`;
}

function renderAddresses({ orders }) {
  const addresses = new Set(orders.filter(order => order.delivery.method === 'courier' && order.address).map(address));
  if (!addresses.size) return empty(tr('Адресов пока нет', 'Hozircha manzillar yo‘q'), tr(
    'Здесь появятся адреса из заказов с курьерской доставкой.',
    'Kuryer orqali yetkazib berish tanlangan buyurtmalardagi manzillar shu yerda ko‘rinadi.'
  ), '', 'location');
  return `<ul class="order-stack account-addresses" role="list">${Array.from(addresses, value =>
    `<li class="order-panel"><p class="detail-label">${icon('location')}${value}</p></li>`
  ).join('')}</ul>`;
}

function renderFaq() {
  const questions = [
    [tr('Где посмотреть статус заказа?', 'Buyurtma holatini qayerdan ko‘raman?'),
      tr('Откройте «Заказы» и выберите нужный заказ.', '«Buyurtmalar» bo‘limini oching va kerakli buyurtmani tanlang.')],
    [tr('Как оплатить заказ?', 'Buyurtma uchun qanday to‘layman?'),
      tr('При оформлении выберите Click, Payme или оплату при получении.', 'Buyurtmani rasmiylashtirishda Click, Payme yoki qabul qilishda to‘lovni tanlang.')],
    [tr('Как оформить возврат?', 'Mahsulotni qanday qaytaraman?'),
      tr('Свяжитесь с поддержкой и сообщите номер заказа.', 'Yordam xizmatiga murojaat qiling va buyurtma raqamini ayting.')]
  ];
  return `<div class="accordion">${questions.map(([question, answer], index) =>
    `<div class="accordion__item"><h2><button class="accordion__item-trigger" id="faq-question-${index}" type="button" aria-expanded="false">${question}${icon('chevron-right', 'accordion__item-icon icon--sm')}</button></h2>
    <div class="accordion__item-content" id="faq-answer-${index}" hidden><p>${answer}</p></div></div>`
  ).join('')}</div>`;
}

function renderSupport() {
  const { phone, email } = supportContacts;
  return `<p>${tr('Укажите номер заказа, если вопрос связан с покупкой.', 'Savolingiz xarid haqida bo‘lsa, buyurtma raqamini ayting.')}</p>
    <address class="order-stack account-support"><a class="shop-link" href="tel:${phone.replaceAll(' ', '')}">${phone}</a>
    <a class="shop-link" href="mailto:${email}">${email}</a></address>`;
}
function readAccountView(query) {
  const requestedSection = query.get('view');
  const requestedFilter = query.get('filter');
  const section = Object.hasOwn(sections, requestedSection) ? requestedSection : 'orders';
  const id = Number(query.get('id'));
  return {
    section,
    filter: Object.hasOwn(filtering, requestedFilter) ? requestedFilter : 'all',
    id: (section === 'orders' || section === 'returns') && Number.isSafeInteger(id) && id > 0 ? id : null
  };
}

function accountUrl({ id, section = 'orders', filter = 'all' }) {
  const url = new URL(path('account', id), location.href);
  if (section !== 'orders') url.searchParams.set('view', section);
  if (filter !== 'all') url.searchParams.set('filter', filter);
  return url;
}

function loginOrderId(query) {
  const id = Number(query.get('fromOrder'));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function login(root, { operator = false, initialPhone = '', onSignedIn } = {}) {
  const key = operator ? 'email' : 'phone';
  const challengeKey = 'durance:demo-challenge';
  const saved = JSON.parse(sessionStorage.getItem(challengeKey) || 'null');
  let contact = tel(initialPhone) || (saved?.key === key ? saved.contact : '');
  let challenge = saved?.key === key && saved.expires > now() && saved.contact === contact ? saved : null;
  const remember = () =>
    challenge
      ? sessionStorage.setItem(challengeKey, JSON.stringify(challenge))
      : sessionStorage.removeItem(challengeKey);
  const ask = async value => {
    const info = await api('auth/code', { [key]: value });
    contact = value;
    challenge = { key, contact, ...info };
    remember();
    render();
    root.querySelector('input[name=digit0]')?.focus();
  };
  const title = operator ? 'Вход в кабинет оператора' : tr('Войти или зарегистрироваться', 'Kirish yoki ro‘yxatdan o‘tish');
  const intro = operator
    ? 'Для входа в демо оператора используйте operator1@test.com.'
    : tr(
        'Введите номер телефона для входа в личный кабинет.<br>Мы отправим на него <span class="nowrap">6-значный код</span>',
        'Shaxsiy kabinetga kirish uchun telefon raqamingizni kiriting.<br>Shu raqamga <span class="nowrap">6 xonali kod</span> yuboramiz'
      );
  const requestLabel = operator ? 'Продолжить' : tr('Получить код', 'Kodni olish');
  const changeLabel = operator ? 'Изменить e-mail' : tr('Изменить номер', 'Raqamni o‘zgartirish');
  const inDrawer = root.closest('dialog');
  function codeHint() {
    if (operator) return `Для входа с ${esc(contact)} введите любые шесть цифр.`;
    const phone = `<span class="nowrap">${esc(contact)}</span>`;
    return tr(
      `Мы отправили <span class="nowrap">6-значный код</span> на номер ${phone}`,
      `${phone} raqamiga <span class="nowrap">6 xonali kod</span> yubordik`
    );
  }
  function render() {
    const heading = challenge ? tr('Введите код', 'Kodni kiriting') : title;
    root.innerHTML = `<section class="order-panel auth-card">
      <span class="result-icon">${icon(challenge ? 'shield-checkmark' : 'person', 'icon--lg')}</span>
      ${inDrawer ? `<h2 id="${authDrawerId}-title">${heading}</h2>` : `<h1>${heading}</h1>`}
      <p>${challenge ? codeHint() : intro}</p>
      <form class="order-stack" novalidate>${
        challenge
          ? `<fieldset><legend>${tr('Код входа', 'Kirish kodi')}</legend><div class="otp-cells">${Array.from(
              { length: 6 },
              (_, i) =>
                `<input name="digit${i}" aria-label="${tr('Цифра', 'Raqam')} ${i + 1}" aria-describedby="otp-error" type="text" inputmode="numeric" pattern="[0-9]" autocomplete="${i ? 'off' : 'one-time-code'}">`
            ).join('')}</div>
        <p id="otp-error" class="field-error" data-error-for="code" aria-live="polite"></p></fieldset>${submit(tr('Войти', 'Kirish'), true)}`
          : (operator
              ? field('email', 'E-mail', contact, {
                  type: 'email', attrs: 'autocomplete="email" placeholder="you@example.com" required maxlength="254"'
                })
              : phoneField(contact)) + submit(requestLabel, operator ? !contact : !validPhone(contact))
      }
      <div class="order-error" role="alert" data-error-box></div></form>${challenge ? `<div class="order-actions">${btn(changeLabel, 'change')}</div>` : ''}</section>`;
    const cells = [...root.querySelectorAll('.otp-cells input')];
    const syncCodeSubmit = () => {
      root.querySelector('[type=submit]').disabled = cells.some(cell => !cell.value);
    };
    function digits(el, value) {
      const start = cells.indexOf(el);
      const numbers = value.replace(/\D/g, '').slice(0, 6 - start);
      el.value = '';
      for (let i = 0; i < numbers.length; i++) cells[start + i].value = numbers[i];
      if (numbers.length) cells[Math.min(start + numbers.length, 5)].focus();
      syncCodeSubmit();
    }
    for (const cell of cells) {
      cell.onpaste = e => {
        e.preventDefault();
        digits(cell, e.clipboardData.getData('text'));
      };
      cell.onfocus = () => cell.select();
      cell.onkeydown = e => {
        const i = cells.indexOf(cell);
        if (e.key === 'Backspace' && !cell.value && i) {
          e.preventDefault();
          cells[i - 1].value = '';
          cells[i - 1].focus();
          syncCodeSubmit();
        }
      };
    }
    wire(root, {
      input: el => {
        if (el.name === key) root.querySelector('[type=submit]').disabled = operator ? !el.validity.valid : !validPhone(el.value);
        if (cells.includes(el)) digits(el, el.value);
      },
      click: action => {
        if (action !== 'change') return;
        challenge = null;
        remember();
        render();
        root.querySelector(`input[name=${key}]`).focus();
      },
      send: async f => {
        if (!challenge) return ask(f.elements[key].value.trim());
        let session;
        try {
          session = await api('auth/verify', { [key]: contact, code: cells.map(el => el.value).join('') });
        } catch (e) {
          if (e.code !== 'code_expired') throw e;
          challenge = null;
          remember();
          render();
          showError(root, e);
          root.querySelector(`input[name=${key}]`).focus();
          return;
        }
        challenge = null;
        remember();
        if (session.operator) return location.reload();
        sessionStorage.removeItem('durance:checkout:guest');
        onSignedIn();
      }
    });
  }
  render();
}

export function initAuthDrawer() {
  const drawer = document.getElementById(authDrawerId);
  if (!drawer) return;
  const root = drawer.querySelector('[data-auth-form]');
  const accountPage = new URL(path('account'), location.href);
  const accountLinks = document.querySelectorAll(`a[href="${path('account')}"]`);
  const signedIn = () => state?.profile || state?.operator;
  let opener, destination;
  let opening = false;

  function syncLinks() {
    const guest = !signedIn();
    for (const link of accountLinks) {
      if (guest) {
        link.setAttribute('aria-haspopup', 'dialog');
        link.setAttribute('aria-controls', authDrawerId);
      } else {
        link.removeAttribute('aria-haspopup');
        link.removeAttribute('aria-controls');
      }
    }
  }

  async function open(trigger, query, replace = false) {
    if (opening || drawer.open) return;
    opening = true;
    try {
      const next = accountUrl(readAccountView(query));
      if (!state) await loadState().catch(() => {});
      if (signedIn()) {
        const target = state.operator ? path('operator') : next;
        if (replace) location.replace(target);
        else location.assign(target);
        return;
      }
      const id = loginOrderId(query);
      const order = id && await api('buyer/orders/' + id).catch(() => null);
      destination = next;
      opener = trigger;
      if (!root.firstElementChild || order?.phone) {
        login(root, {
          initialPhone: order?.phone,
          onSignedIn: () => {
            drawer.close();
            root.replaceChildren();
            location.assign(destination);
          }
        });
      }
      root.parentElement.scrollTop = 0;
      showDialogDrawer(drawer, opener);
    } finally {
      opening = false;
    }
  }

  document.addEventListener('durance:state', syncLinks);
  syncLinks();
  drawer.addEventListener('drawer:hide', () => opener?.focus({ preventScroll: true }));
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest('a[href]');
    if (link?.origin !== accountPage.origin || link.pathname !== accountPage.pathname || signedIn()) return;
    if (link.target && link.target !== '_self') return;
    event.preventDefault();
    open(link, new URL(link.href).searchParams);
  });

  const url = new URL(location.href);
  if (url.searchParams.get('auth') === 'open') {
    const query = new URLSearchParams(url.search);
    for (const key of ['auth', 'next', 'id', 'view', 'filter', 'fromOrder']) url.searchParams.delete(key);
    history.replaceState(history.state, '', url);
    open(document.querySelector('.account-tool'), query, true);
  }
}

export async function account(root) {
  if (state.operator) {
    location.replace(path('operator'));
    return;
  }
  const query = new URLSearchParams(location.search);
  let view = readAccountView(query);
  if (!state.profile) {
    const storefront = new URL(store.shop + 'index.html', location.href);
    storefront.search = accountUrl(view).search;
    const id = loginOrderId(query);
    if (id) storefront.searchParams.set('fromOrder', id);
    storefront.searchParams.set('auth', 'open');
    location.replace(storefront);
    return;
  }
  let orders = await api('me/orders');
  let profile = state.profile;
  const demoReserve = profile.demoClient && ['127.0.0.1', 'localhost'].includes(location.hostname);
  let changingReserve = false;
  let panel, renderedSection, renderedProfile;
  const showsOrders = () => ['orders', 'returns', 'addresses'].includes(view.section);
  const findOrder = id => orders.find(order => order.id === id);

  function rememberView(openingOrder = false) {
    const entry = { ...history.state };
    if (openingOrder) entry.duranceOrderDetail = true;
    if (!view.id) delete entry.duranceOrderDetail;
    if (openingOrder) history.pushState(entry, '', accountUrl(view));
    else history.replaceState(entry, '', accountUrl(view));
  }

  function render() {
    const { section, filter, id } = view;
    const { label, render: sectionContent } = sections[section];
    const focused = document.activeElement;
    const focusedTab = panel?.contains(focused) && focused.matches('.tabs__trigger');
    const focusedBack = panel?.contains(focused) && focused.matches('[data-act="order-list"]');
    if (renderedSection !== section || renderedProfile !== profile) {
      const showReserve = section === 'orders' && demoReserve;
      const reserveControls = showReserve ? `<div class="order-actions account-reserve-controls" role="group" aria-label="${tr('Резерв демо-заказов', 'Demo buyurtmalar bandi')}">
        ${btn(tr('Обновить', 'Yangilash'), 'reserve-reset')}${btn(tr('Время вышло', 'Vaqt tugadi'), 'reserve-expire')}
        </div><p class="text-caption" role="status" data-reserve-feedback></p>` : '';
      root.innerHTML = `<div class="order-heading${showReserve ? ' account-orders-heading' : ''}"><h1>${label}</h1>${reserveControls}</div><div class="account-layout">
        ${renderAccountMenu(profile, section)}<section class="order-stack" data-account-content></section></div>`;
      panel = root.querySelector('[data-account-content]');
      renderedSection = section;
      renderedProfile = profile;
    }
    if (id) {
      const order = findOrder(id);
      panel.innerHTML = `<button type="button" class="btn btn--ghost order-back" data-act="order-list">${icon('arrow-left', 'icon--sm')}${label}</button>
        ${order ? detailView(order) : empty(tr('Заказ не найден', 'Buyurtma topilmadi'))}`;
      if (focusedBack) panel.querySelector('[data-act="order-list"]').focus({ preventScroll: true });
      return;
    }
    panel.innerHTML = sectionContent({ orders, selected: filter, profile });
    if (section === 'orders') {
      initTabs(panel);
      panel.querySelector('.account-orders').addEventListener('tabs:change', event => {
        view.filter = event.detail.trigger.dataset.filter;
        rememberView();
      });
      if (focusedTab) panel.querySelector('.tabs__trigger[aria-selected="true"]').focus({ preventScroll: true });
    } else if (section === 'faq') initAccordions(panel);
  }

  function focusView(previousId) {
    if (view.id) {
      const top = panel.querySelector('#account-order-title') || panel.querySelector('[data-act="order-list"]');
      top.focus({ preventScroll: true });
      if (panel.getBoundingClientRect().top < (document.querySelector('.shop-header')?.getBoundingClientRect().bottom ?? 0))
        panel.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    const list = panel.querySelector('.tabs__panel:not([hidden])') || panel;
    const link = list.querySelector(`[data-order-id="${previousId}"] .order-number`);
    (link || panel.querySelector('[aria-selected="true"]') || root.querySelector('.account-nav [aria-current="page"]')).focus();
  }

  function closeOrder() {
    if (history.state?.duranceOrderDetail) {
      history.back();
      return;
    }
    const previousId = view.id;
    view.id = null;
    rememberView();
    render();
    focusView(previousId);
  }

  root.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.origin !== location.origin || link.pathname !== location.pathname || (link.target && link.target !== '_self')) return;
    const next = readAccountView(new URL(link.href).searchParams);
    if (!next.id) return;
    event.preventDefault();
    view = next;
    rememberView(true);
    render();
    focusView();
  });

  wire(root, {
    click: async (act, el) => {
      if (act === 'order-list') return closeOrder();
      if (act === 'reserve-reset' || act === 'reserve-expire') return changeReserve(act === 'reserve-reset' ? 'reset' : 'expire');
      if (act === 'pay') return beginPayment(findOrder(Number(el.dataset.id)));
      const order = findOrder(view.id);
      if (act === 'restore') return restore(order);
      if (act === 'cancel')
        return dialog(
          tr(`Отменить заказ № ${order.number}?`, `${order.number} raqamli buyurtma bekor qilinsinmi?`),
          '',
          tr('Отменить заказ', 'Buyurtmani bekor qilish'),
          async () => {
            const cancelled = await buyer(order.id, 'cancel');
            orders = orders.map(item => item.id === cancelled.id ? cancelled : item);
            if (showsOrders()) render();
          }
        );
      if (act === 'logout') {
        await api('auth/logout', {});
        sessionStorage.removeItem('durance:checkout:' + profile.phone);
        location.replace(path('account'));
        return;
      }
      if (!Object.hasOwn(sections, act)) return;
      if (act === view.section) {
        if (view.id) closeOrder();
        return;
      }
      view = { ...view, section: act, id: null };
      rememberView();
      render();
      root.querySelector('.account-nav [aria-current="page"]').focus({ preventScroll: true });
    },
    send: async form => {
      profile = await api('auth/profile', formData(form));
      await loadState(true);
      render();
      const saved = root.querySelector('[data-saved]');
      if (saved) saved.textContent = tr('Изменения сохранены', 'O‘zgarishlar saqlandi');
    }
  });

  window.addEventListener('popstate', () => {
    const next = readAccountView(new URLSearchParams(location.search));
    if (next.section === view.section && next.filter === view.filter && next.id === view.id) return;
    const previousId = view.id;
    view = next;
    render();
    focusView(previousId);
  });

  async function changeReserve(action) {
    if (changingReserve || !demoReserve) return;
    changingReserve = true;
    root.querySelector('.account-orders-heading [data-error-box]')?.remove();
    try {
      const result = await api('me/demo-reserve', { action });
      orders = result.orders;
      if (result.updated && view.section === 'orders' && !view.id && view.filter !== 'all') {
        view.filter = action === 'reset' ? 'active' : 'closed';
        rememberView();
      }
      if (showsOrders()) render();
      const feedback = root.querySelector('[data-reserve-feedback]');
      if (!feedback) return;
      feedback.textContent = !result.updated
        ? tr('Нет резервов для изменения', 'O‘zgartirish uchun bandlar yo‘q')
        : action === 'reset'
          ? tr('Резерв обновлён', 'Band muddati yangilandi')
          : tr('Срок резерва истёк', 'Band muddati tugadi');
    } catch (e) {
      if (e.code === 'login') location.replace(path('account'));
      else showError(root.querySelector('.account-orders-heading') || root, e);
    } finally {
      changingReserve = false;
    }
  }

  render();
  // A second browser can fulfil or cancel the order while the customer is viewing it.
  let fetching = false;
  const poll = async () => {
    if (
      fetching ||
      changingReserve ||
      document.hidden ||
      !showsOrders() ||
      document.querySelector('.order-dialog[open]')
    )
      return;
    fetching = true;
    const previous = orders;
    const version = value => JSON.stringify((view.id ? value.filter(order => order.id === view.id) : value)
      .map(o => [o.id, o.status, o.expires, lastPay(o).id, lastPay(o).status, o.updated]));
    try {
      const next = await api('me/orders');
      if (changingReserve || previous !== orders) return;
      orders = next;
      if (version(previous) !== version(next) && showsOrders()) render();
    } catch (e) {
      if (e.code === 'login') location.replace(path('account'));
      else showError(root, e);
    } finally {
      fetching = false;
    }
  };
  const interval = setInterval(poll, 4000);
  window.addEventListener('focus', poll);
  window.addEventListener('pagehide', () => clearInterval(interval), { once: true });
}

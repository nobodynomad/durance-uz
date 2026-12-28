import {
  api,
  apiRoot,
  path,
  params,
  state,
  esc,
  icon,
  field,
  btn,
  submit,
  busy,
  wire,
  formData,
  focusField,
  dialog,
  checkbox,
  radio,
  money,
  badge,
  payName,
  lastPay,
  paymentStatus,
  deliveryName,
  cod,
  tel,
  date,
  empty,
  reasons,
  showError
} from './common.js';
import { initAccordions } from '../components/accordion.js';
import { initTabs } from '../components/tabs.js';
import { login } from './account.js';
import { lineItems, totals, timeline, orderInformation, contactSummary, staffCommentList } from './details.js';
import { dateMode, hasFilters, initStaffFilters, multiFilter, renderDateFilter, renderStaffFilters } from './staff-filters.js';

const tabs = {
  all: 'Все',
  new: 'Новые',
  work: 'В работе',
  ready: 'Готовы',
  delivery: 'В доставке',
  done: 'Выполнены',
  closed: 'Отменённые / истёкшие'
};
const labels = {
  PROCESSING: 'Взять в работу',
  READY: 'Собран',
  IN_DELIVERY: 'Передан курьеру',
  COMPLETED: 'Выдан',
  cancel: 'Отменить',
  refund: 'Вернуть деньги'
};
const staffURL = (view, id) => path('operator') + (id ? '?id=' + id : view ? '?view=' + view : '');
const action = (id, name, data) => api(`admin/orders/${id}/${name}`, data);
const deliveryOptions = [['courier', 'Курьер'], ['pickup', 'Самовывоз']];

function orderURL(id, returnState) {
  return staffURL('', id) + (returnState.has('queue') ? '#' + returnState : '');
}

function queueURL(returnState) {
  if (!returnState.has('queue')) return staffURL();
  const filters = new URLSearchParams(returnState.get('queue'));
  for (const key of ['id', 'view', 'status']) filters.delete(key);
  const position = new URLSearchParams(returnState);
  position.delete('queue');
  return `${staffURL()}?${filters}#${position}`;
}

function rememberQueuePosition(event) {
  const link = event.target.closest('tr[data-order-id] a[href]');
  if (!link) return;
  const url = new URL(link.href);
  const position = new URLSearchParams(url.hash.slice(1));
  position.set('top', link.closest('tr').getBoundingClientRect().top);
  position.set('scrollY', window.scrollY);
  position.set('scrollLeft', link.closest('.table-scroll').scrollLeft);
  url.hash = position.toString();
  link.href = url.href;
}

function restoreQueuePosition(root, position) {
  const id = Number(position.get('row'));
  if (!Number.isSafeInteger(id) || id < 1) return;
  const number = (name, fallback = 0) => {
    const value = Number(position.get(name));
    return position.has(name) && Number.isFinite(value) ? value : fallback;
  };
  const table = root.querySelector('.table-scroll');
  const row = table?.querySelector(`tr[data-order-id="${id}"]`);
  const headerHeight = document.querySelector('.shop-header')?.getBoundingClientRect().height ?? 0;
  const top = row ? window.scrollY + row.getBoundingClientRect().top - number('top', headerHeight) : number('scrollY');
  if (table) table.scrollLeft = number('scrollLeft');
  window.scrollTo({ top, behavior: 'instant' });
}

function showNavigation(active) {
  const nav = document.querySelector('.shop-header .staff-nav');
  nav.querySelector(`[data-staff-view="${active}"]`).setAttribute('aria-current', 'page');
  const account = nav.querySelector('.staff-nav__account');
  account.innerHTML = `<span>${esc(state.operators[state.operator])}</span>${btn('Выйти', 'logout')}`;
  wire(account, { click: leave });
  nav.hidden = false;
}
const leave = async () => {
  await api('admin/logout', {});
  location.assign(staffURL());
};
function transitionDialog(o, target, refresh) {
  const collecting = target === 'COMPLETED' && lastPay(o).provider === cod;
  const title = collecting ? 'Отметить оплату при получении' : labels[target];
  const content =
    `<p>Заказ № ${o.number} · ${badge(o)}</p>` +
    (collecting
      ? `<p>К оплате — <strong>${money(o.total)}</strong></p><div class="choice-grid">${radio('method', 'cash', 'Наличными', '', false)}${radio('method', 'card', o.delivery.method === 'pickup' ? 'Картой в пункте выдачи' : 'Картой курьеру', '', false)}</div><p data-error-for="method" class="field-error"></p>`
      : '') +
    field('comment', 'Внутренний комментарий', '', { area: true, attrs: 'maxlength="500"', hint: 'Виден операторам' });
  dialog(title, content, collecting ? 'Подтвердить оплату и выдачу' : 'Подтвердить', async data => {
    await action(o.id, 'status', { target, ...data });
    await refresh();
  });
}
function cancelDialog(o, refresh) {
  const options = Object.entries(reasons).filter(
    ([r]) => r !== 'payment_timeout' && (o.status !== 'IN_DELIVERY' || r === 'delivery_refused')
  );
  const paid = lastPay(o).provider !== cod && lastPay(o).status === 'PAID';
  const modal = dialog(
    'Отменить заказ № ' + o.number + '?',
    field('reason', 'Причина отмены', '', { options: [['', 'Выберите причину'], ...options], attrs: 'required' }) +
      field('comment', 'Внутренний комментарий', '', {
        area: true,
        attrs: 'maxlength="500"',
        hint: 'Обязателен для причины «Другое»'
      }) +
      (paid ? checkbox('refund', 'Вернуть деньги', true) : ''),
    'Отменить заказ',
    async data => {
      await action(o.id, 'cancel', { ...data, refund: data.refund === 'on' });
      await refresh();
    }
  );
  modal.onchange = () => {
    const f = modal.querySelector('form');
    f.elements.comment.required = f.elements.reason.value === 'other';
  };
}

function assigneePanel(o, editing = false) {
  const heading = '<h2 id="staff-assignee-title">Ответственный</h2>';
  if (o.assigned && !editing) {
    return `${heading}<div class="order-actions"><span>${esc(o.operators[o.assigned])}</span>
      <button type="button" class="link link--inline" data-act="edit-assignee">Изменить</button></div>`;
  }
  return `${heading}<form class="order-stack" data-staff-form="assign" novalidate>
    ${field('assigned', '', o.assigned || '', {
      options: [['', 'Не назначен'], ...Object.entries(o.operators)],
      attrs: 'aria-labelledby="staff-assignee-title"'
    })}
    <div class="order-actions">${submit(o.assigned ? 'Сохранить' : 'Назначить', true)}
      ${o.assigned ? '<button type="button" class="link link--subtle" data-act="cancel-assignee">Отмена</button>' : ''}
    </div></form>`;
}

function commentsPanel(o, draft) {
  return `<section class="order-panel" aria-labelledby="staff-comment-title">
    <h2 id="staff-comment-title">Комментарий</h2>
    <ol class="staff-comments" role="list" aria-live="polite">${staffCommentList(o)}</ol>
    <form class="order-stack" data-staff-form="note" novalidate>
      ${field('comment', '', draft, {
        area: true, attrs: 'maxlength="500" aria-labelledby="staff-comment-title" placeholder="Новый комментарий"',
        hint: 'Виден только операторам'
      })}
      ${submit('Добавить комментарий', !draft.trim())}
    </form></section>`;
}

async function orderDetail(root, id, returnState = new URLSearchParams(location.hash.slice(1))) {
  const o = await api('admin/orders/' + id),
    refresh = () => orderDetail(root, id, returnState);
  const count = o.items.reduce((sum, item) => sum + item.qty, 0);
  const draft = root.querySelector('[data-staff-form="note"] textarea')?.value || '';
  const relatedExpanded = root.querySelector('#staff-related-orders-trigger')?.getAttribute('aria-expanded') === 'true';
  const relatedOrders = o.related.length
    ? `<div class="accordion staff-related-orders"><div class="accordion__item">
      <h3><button type="button" class="accordion__item-trigger" id="staff-related-orders-trigger" aria-expanded="${relatedExpanded}">
        Другие заказы клиента${icon('chevron-right', 'accordion__item-icon icon--sm')}</button></h3>
      <div class="accordion__item-content" id="staff-related-orders"${relatedExpanded ? '' : ' hidden'}>
        <ul class="staff-related-orders__list" role="list">${o.related.map(order =>
          `<li><a class="link" href="${esc(orderURL(order.id, returnState))}">${esc(order.number)}</a></li>`
        ).join('')}</ul>
      </div>
    </div></div>`
    : '<p class="muted">Других заказов нет</p>';
  root.innerHTML =
    `<div class="order-heading"><div>
      <a class="btn btn--ghost order-back" href="${esc(queueURL(returnState))}">${icon('arrow-left', 'icon--sm')}К заказам</a>
      <div class="order-heading__title"><h1>Заказ № ${o.number}</h1>${badge(o)}</div>
      <p>${date(o.created)}</p>
    </div></div>
    <div class="staff-detail"><aside class="order-stack"><section class="order-panel staff-client"><h2>Клиент</h2>${contactSummary(o, true)}${relatedOrders}</section>
    <section class="order-panel staff-assignee" aria-labelledby="staff-assignee-title">${assigneePanel(o)}</section>
    ${commentsPanel(o, draft)}</aside>
    <div class="order-stack"><div class="order-panel">
      ${o.actions.length ? '<h2>Действия</h2>' : ''}
      <div class="order-actions">${o.actions.map((a, i) => btn(labels[a], a, i === 0)).join('')}${btn('История заказа', 'history', false, 'aria-haspopup="dialog"')}</div>
    </div>${orderInformation(o, true)}
    <section class="order-panel"><h2>Состав заказа</h2>${lineItems(o.items, true)}${totals(o.amount, o.fee, o.total, { count, separateCount: true })}</section></div></div>`;
  initAccordions(root);
  const assignee = root.querySelector('.staff-assignee');
  const comments = root.querySelector('.staff-comments');
  function showAssignee(editing) {
    assignee.innerHTML = assigneePanel(o, editing);
    focusField(assignee.querySelector('select, [data-act="edit-assignee"]'), { preventScroll: true });
  }
  wire(root, {
    click: async act => {
      if (act === 'edit-assignee' || act === 'cancel-assignee') return showAssignee(act === 'edit-assignee');
      if (act === 'history') return dialog('История заказа', timeline(o, true));
      if (act === 'cancel') return cancelDialog(o, refresh);
      if (act === 'refund')
        return dialog(
          'Вернуть деньги',
          `<p>${payName(lastPay(o).provider)} · ${money(o.total)}</p>`,
          'Подтвердить возврат',
          async () => {
            await action(id, 'refund', {});
            await refresh();
          }
        );
      transitionDialog(o, act, refresh);
    },
    input: el => {
      if (el.name === 'comment') el.form.querySelector('[type=submit]').disabled = !el.value.trim();
      if (el.name === 'assigned') el.form.querySelector('[type=submit]').disabled = el.value === (o.assigned || '');
    },
    send: async f => {
      const route = f.dataset.staffForm,
        data = formData(f);
      if (route === 'assign') data.assigned = data.assigned || null;
      const updated = await action(id, route, data);
      const assigneeChanged = o.assigned !== updated.assigned;
      o.history = updated.history;
      o.assigned = updated.assigned;
      comments.innerHTML = staffCommentList(o);
      if (route === 'assign') return showAssignee(false);
      if (assigneeChanged) assignee.innerHTML = assigneePanel(o);
      const input = f.elements.comment;
      if (input.value === data.comment) {
        input.value = '';
        f.querySelector('[type=submit]').disabled = true;
      }
      input.focus({ preventScroll: true });
    }
  });
}
async function queue(root) {
  let query = new URLSearchParams(location.search);
  query.delete('view');
  query.delete('id');
  if (!Object.hasOwn(tabs, query.get('tab'))) query.set('tab', 'all');
  query.set('date', dateMode(query));
  if (query.has('status')) {
    query.delete('status');
    history.replaceState(history.state, '', staffURL() + '?' + query);
  }
  let result, version, pending = 0;
  function paintRows() {
    for (const count of root.querySelectorAll('[data-tab-count]')) {
      count.textContent = result.counts[count.dataset.tabCount];
    }
    for (const panel of root.querySelectorAll('[data-queue][hidden]:not(:empty)')) panel.replaceChildren();
    root.querySelector('[data-queue]:not([hidden])').innerHTML = result.rows.length
      ? `<div class="table-scroll"><table class="staff-table"><thead><tr>${['№ заказа / дата', 'Клиент', 'Сумма', 'Оплата', 'Доставка', 'Статус', 'Ответственный', 'Действия'].map(x => '<th scope="col">' + x + '</th>').join('')}</tr></thead><tbody>${result.rows
          .map(o => {
            const href = esc(orderURL(o.id, new URLSearchParams({ queue: query.toString(), row: String(o.id) })));
            return `<tr data-order-id="${o.id}" ${['PAID', 'NEW'].includes(o.status) ? 'class="new-order"' : ''}><td><a class="shop-link" href="${href}"><strong>${o.number}</strong></a><small>${date(o.created)}</small></td>
      <td>${esc(o.name)}<small>${tel(o.phone)}</small></td><td class="nowrap">${money(o.total)}</td><td>${payName(lastPay(o).provider)}<small>${paymentStatus[lastPay(o).status]}</small></td>
      <td>${deliveryName(o.delivery.method)}<small>${esc(o.delivery.method === 'pickup' ? o.pickup.ru : o.delivery.city)}</small></td><td>${badge(o)}</td><td>${esc(result.operators[o.assigned] || '—')}</td><td class="staff-order-actions">
      <a class="link link--subtle" href="${href}">Открыть</a></td></tr>`;
          })
          .join('')}</tbody></table></div>`
      : empty(hasFilters(query) ? 'Нет заказов по фильтру' : 'Нет заказов');
  }
  async function fetchRows() {
    const n = ++pending,
      next = await api('admin/orders?' + query);
    if (pending !== n) return;
    const refreshView = !result || result.canResetDemo !== next.canResetDemo;
    result = next;
    const updated = JSON.stringify([
      query.toString(),
      next.counts,
      next.rows.map(o => [o.id, o.status, o.assigned, lastPay(o).status])
    ]);
    if (refreshView) render();
    if (refreshView || version !== updated) {
      version = updated;
      paintRows();
    }
  }
  function apply(next) {
    if (next.toString() === query.toString()) return;
    query = next;
    history.replaceState(null, '', staffURL() + '?' + next);
    return fetchRows();
  }
  function render() {
    const activeTab = query.get('tab');
    const focusedTab = root.contains(document.activeElement) && document.activeElement.matches('.tabs__trigger');
    const resetDemo = result.canResetDemo
      ? `${btn('Обновить', 'reset-demo', false, 'title="Вернуть демо-заказы в исходные состояния"')}<span class="text-caption" role="status" data-demo-feedback></span>`
      : '';
    root.innerHTML = `<div class="order-heading"><div class="order-heading__title"><h1>Заказы</h1>${resetDemo}</div>${btn(icon('arrow-download', 'icon--sm') + 'Экспорт в Excel', 'export')}</div>
      <p class="order-error" role="alert" data-error-box></p>
      ${renderStaffFilters(query, '№ заказа, телефон, e-mail, ФИО', [
        renderDateFilter(query, result),
        multiFilter('payment', 'Способ оплаты', ['click', 'payme', cod].map(p => [p, payName(p)]), query.get('payment')),
        multiFilter('delivery', 'Способ доставки', deliveryOptions, query.get('delivery'))
      ].join(''))}
      <div class="tabs staff-tabs"><div class="tabs__list" aria-label="Статус заказа">${Object.entries(tabs).map(([v, label]) =>
        `<button type="button" class="tabs__trigger" id="staff-filter-${v}" aria-selected="${activeTab === v}">${label} <span data-tab-count="${v}"></span></button>`
      ).join('')}</div>
      <div class="tabs__panels">${Object.keys(tabs).map(v =>
        `<section class="tabs__panel" id="staff-queue-${v}" data-queue="${v}"${activeTab === v ? '' : ' hidden'}></section>`
      ).join('')}</div></div>`;
    const clearFilters = initStaffFilters(root.querySelector('.staff-filters'), next => {
      next.set('tab', query.get('tab'));
      busy(null, () => apply(next), root);
    }, () => result.today);
    initTabs(root);
    root.querySelector('.staff-tabs').addEventListener('tabs:change', event => {
      const { panel } = event.detail;
      const next = new URLSearchParams(query);
      next.set('tab', panel.dataset.queue);
      busy(null, () => apply(next), panel);
    });
    if (focusedTab) root.querySelector('.tabs__trigger[aria-selected="true"]').focus({ preventScroll: true });
    wire(root, {
      click: async act => {
        if (act === 'reset') return clearFilters();
        if (act === 'reset-demo') {
          root.querySelector('[data-error-box]').textContent = '';
          root.querySelector('[data-demo-feedback]').textContent = '';
          const { updated } = await api('admin/demo-orders/reset', {});
          await fetchRows();
          const feedback = root.querySelector('[data-demo-feedback]');
          if (feedback) feedback.textContent = updated ? 'Демо-заказы обновлены' : 'Нет демо-заказов для обновления';
          return;
        }
        if (act === 'export') {
          const response = await fetch(apiRoot + 'admin/export?' + query);
          if (!response.ok) throw Object.assign(new Error(), { code: 'network' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(await response.blob());
          a.download = 'durance-orders.xlsx';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }
      }
    });
  }
  await fetchRows();
  root.addEventListener('pointerdown', rememberQueuePosition);
  root.addEventListener('click', rememberQueuePosition);
  const returnHash = location.hash;
  const position = new URLSearchParams(returnHash.slice(1));
  if (position.has('row')) {
    await document.fonts.ready;
    if (location.hash === returnHash) {
      restoreQueuePosition(root, position);
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  }
  const poll = setInterval(() => {
    if (!document.hidden && !document.querySelector('.order-dialog[open]')) fetchRows().catch(e => showError(root, e));
  }, 4000);
  window.addEventListener('pagehide', () => clearInterval(poll), { once: true });
}

const normalizeStaffSearch = value => value.toLocaleLowerCase().normalize('NFKC').replace(/[‘’ʻʼ]/g, "'").replace(/ё/g, 'е').trim();

function matchesSearch(terms, ...fields) {
  const text = normalizeStaffSearch(fields.join(' '));
  return terms.every(term => text.includes(term));
}

async function pickup(root) {
  let all = await api('admin/boutiques');
  const query = new URLSearchParams({ view: 'pickup' });
  if (params.get('q')) query.set('q', params.get('q'));
  root.innerHTML = `<div class="order-heading"><h1>Самовывоз</h1>${btn(icon('add', 'icon--sm') + 'Добавить бутик', 'add', true)}</div>
    ${renderStaffFilters(query, 'Название бутика или адрес')}
    <section class="staff-list-results" aria-label="Бутики самовывоза"></section>`;
  function render() {
    history.replaceState(history.state, '', `${path('operator')}?${query}`);
    const terms = normalizeStaffSearch(query.get('q') || '').split(/\s+/);
    const rows = all.filter(t => matchesSearch(terms, t.city, t.address, t.city_uz, t.address_uz));
    root.querySelector('.staff-list-results').innerHTML = rows.length
        ? `<div class="table-scroll"><table class="staff-table staff-boutiques"><thead><tr>${['Бутик', 'Адрес', 'Часы работы', 'Действия'].map(s => '<th scope="col">' + s + '</th>').join('')}</tr></thead>
          <tbody>${rows.map(t => `<tr><td>${esc(t.city)}</td><td>${esc(t.address)}</td><td>${esc(t.eta || '—')}</td>
          <td><button type="button" class="link link--subtle" data-act="edit" data-id="${t.id}">Редактировать</button></td></tr>`).join('')}</tbody></table></div>`
        : empty(all.length ? 'Бутики не найдены' : 'Бутиков пока нет', '', '', 'location');
  }
  const clearFilters = initStaffFilters(root.querySelector('.staff-filters'), filters => {
    if (filters.has('q')) query.set('q', filters.get('q'));
    else query.delete('q');
    render();
  });
  render();
  wire(root, {
    click: (act, el) => {
      if (act === 'reset') return clearFilters();
      const t = act === 'add' ? {} : all.find(item => item.id === Number(el.dataset.id));
      const translation = key => t[key + '_uz'] === t[key] ? '' : t[key + '_uz'];
      const editor = dialog(
        t.id ? 'Редактировать бутик' : 'Добавить бутик',
        `<div class="field-grid">
          ${field('city', 'Название бутика', t.city, { attrs: 'required maxlength="100"' })}
          ${field('city_uz', 'Название бутика (UZ)', translation('city'), { attrs: 'maxlength="100"' })}
          ${field('address', 'Адрес бутика', t.address, { attrs: 'required maxlength="200"' })}
          ${field('address_uz', 'Адрес бутика (UZ)', translation('address'), { attrs: 'maxlength="200"' })}
          ${field('eta', 'Часы работы', t.eta, { attrs: 'maxlength="120"' })}
          ${field('eta_uz', 'Часы работы (UZ)', translation('eta'), { attrs: 'maxlength="120"' })}
        </div>`,
        'Сохранить',
        async data => {
          all = await api('admin/boutiques', { ...data, id: t.id });
          if (t.id) render();
          else clearFilters();
        }
      );
      if (!t.id) return;
      editor.querySelector('.order-actions').insertAdjacentHTML(
        'beforeend', '<button type="button" class="link staff-boutique-remove" data-act="remove">Удалить</button>'
      );
      editor.querySelector('[data-act="remove"]').onclick = () => dialog(
        'Удалить бутик?',
        `<p>${esc(t.city)}<br>${esc(t.address)}</p><p>Бутик исчезнет из списка самовывоза. В оформленных заказах адрес сохранится.</p>`,
        'Удалить',
        async () => {
          all = await api('admin/boutiques/remove', { id: t.id });
          editor.close();
          render();
        }
      );
    }
  });
}

export function operator(root) {
  if (!state.operator) return login(root, { operator: true });
  const id = params.get('id');
  const isPickup = !id && ['pickup', 'tariffs'].includes(params.get('view'));
  showNavigation(isPickup ? 'pickup' : 'queue');
  if (id) return orderDetail(root, Number(id));
  if (isPickup) return pickup(root);
  if (params.get('view') === 'stock') history.replaceState(history.state, '', staffURL());
  return queue(root);
}

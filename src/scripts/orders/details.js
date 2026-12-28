import {
  tr,
  esc,
  money,
  shipping,
  locale,
  localized,
  statusName,
  badge,
  date,
  payName,
  deliveryName,
  cod,
  radio,
  paymentStatus,
  lastPay,
  icon,
  path,
  btn,
  link,
  timer,
  reasons,
  store,
  tel
} from './common.js';

const deliveryTitle = tr('Доставка', 'Yetkazib berish');
const paymentTitle = tr('Оплата', 'To‘lov');

export function paymentChoices(selected, delivery, labelId) {
  const online = tr('Онлайн', 'Onlayn');
  const cashLabel = delivery === 'pickup'
    ? tr('Наличными или картой в пункте выдачи', 'Olib ketish joyida naqd pul yoki karta bilan')
    : tr('Наличными или картой курьеру', 'Kuryerga naqd pul yoki karta bilan');
  return `<div class="choice-grid" role="radiogroup" aria-labelledby="${labelId}">
    ${radio('payment', 'click', `<img class="pay-brand" src="${store.photo}click-logo.png" alt="Click" width="80" height="23">`, online, selected === 'click')}
    ${radio('payment', 'payme', `<img class="pay-brand" src="${store.photo}payme-logo.svg" alt="Payme" width="72" height="24">`, online, selected === 'payme')}
    ${radio('payment', cod, payName(cod), cashLabel, selected === cod)}
  </div>`;
}

export function totals(amount, fee, total, { count, estimate = false, separateCount = false } = {}) {
  const countText = count === undefined ? '' : `${count} ${tr('шт.', 'dona')}`;
  const costLabel = separateCount
    ? tr('Стоимость товаров', 'Mahsulotlar qiymati')
    : tr('Товары', 'Mahsulotlar') + (countText ? ` (${countText})` : '');
  return `<dl class="order-totals">${separateCount ? `<div><dt>${tr('Количество товаров', 'Mahsulotlar soni')}</dt><dd>${countText}</dd></div>` : ''}
    <div><dt>${costLabel}</dt><dd>${money(amount)}</dd></div>
    <div><dt>${deliveryTitle}</dt><dd>${estimate && fee ? tr('от ', 'kamida ') : ''}${shipping(fee)}</dd></div>
    <div class="grand-total"><dt>${tr('Итого', 'Jami')}</dt><dd>${money(total)}</dd></div></dl>`;
}
export function lineItems(items, skus = false) {
  return `<ul class="receipt-items">${items
    .map(x => {
      const [name, size] = x.labels?.[locale] || store.cartProducts[x.id];
      return `<li>
        <div class="receipt-photo"><img src="${store.photo}${encodeURIComponent(x.id)}.webp" width="64" height="64" alt=""></div>
        <div><strong>${esc(name)}</strong><small>${esc(size)} · ${x.qty} × ${money(x.price)}</small>${skus ? `<small>Артикул 1С · ${esc(x.sku)}</small>` : ''}</div>
        <b>${money(x.price * x.qty)}</b>
      </li>`;
    })
    .join('')}</ul>`;
}

export function createOrderSummary(itemsId) {
  let expanded = true;
  let count;
  const toggleLabel = () => `${expanded ? tr('Свернуть', 'Yashirish') : tr('Развернуть', 'Ko‘rsatish')} (${count})`;
  return {
    render({ items, amount, fee, total, count: itemCount = items.reduce((sum, item) => sum + item.qty, 0) }) {
      count = itemCount;
      return `<div class="card-title checkout-summary-title"><h2>${tr('Ваш заказ', 'Buyurtmangiz')}</h2>
        <button type="button" class="link link--subtle" aria-controls="${itemsId}" aria-expanded="${expanded}">${toggleLabel()}</button>
      </div>
      <div id="${itemsId}"${expanded ? '' : ' hidden'}>${lineItems(items)}</div>
      ${totals(amount, fee, total, { count, separateCount: true })}`;
    },
    bind(root) {
      const toggle = root.querySelector(`[aria-controls="${itemsId}"]`);
      const list = root.querySelector(`#${itemsId}`);
      toggle.addEventListener('click', () => {
        expanded = !expanded;
        list.hidden = !expanded;
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.textContent = toggleLabel();
      });
    }
  };
}

export function address(o) {
  const d = o.delivery;
  return d.method === 'pickup'
    ? [localized(d, 'city'), o.pickup[locale], localized(d, 'eta')].filter(Boolean).map(esc).join(' · ')
    : [localized(d, 'city'), o.address, o.apartment && tr('Кв. / офис ', 'Xonadon / ofis ') + o.apartment, o.landmark]
        .filter(Boolean)
        .map(esc)
        .join(', ');
}
function deliveryDetails(o) {
  const method = o.delivery.method;
  return `<p class="detail-label">${icon(method === 'pickup' ? 'location' : 'vehicle-truck-cube')}${deliveryName(method)}</p><p>${address(o)}</p>${o.comment ? `<p class="muted">${esc(o.comment)}</p>` : ''}`;
}

function paymentDetails(pay) {
  return `<p class="detail-label">${payName(pay.provider)} · ${paymentStatus[pay.status]}</p>${pay.method ? `<p>${pay.method === 'cash' ? tr('Наличными', 'Naqd pul') : tr('Картой', 'Karta orqali')}</p>` : ''}`;
}

export function contactSummary(o, staff = false) {
  return `<p>${esc(o.name)}</p><a class="${staff ? 'link' : 'shop-link'}" href="tel:${esc(o.phone)}">${tel(o.phone)}${staff ? ' · Позвонить' : ''}</a>
    ${staff && o.email ? `<p>${esc(o.email)}</p>` : ''}`;
}

export function orderInformation(o, staff = false) {
  const paymentHistory = staff
    ? o.payments.map(pay => `<p class="muted">${payName(pay.provider)} · ${paymentStatus[pay.status]}${pay.txn ? ' · ' + esc(pay.txn) : ''}</p>`).join('')
    : '';
  return `<section class="order-panel"><h2>${tr('Информация о заказе', 'Buyurtma haqida ma’lumot')}</h2>
    <div class="order-information__groups">
      <section><h3>${deliveryTitle}</h3>${deliveryDetails(o)}</section>
      ${staff ? '' : `<section><h3>${tr('Получатель', 'Qabul qiluvchi')}</h3>${contactSummary(o)}</section>`}
      <section><h3>${paymentTitle}</h3>${paymentDetails(lastPay(o))}${paymentHistory}</section>
    </div></section>`;
}

export function staffCommentList(o) {
  return o.history.filter(event => event.comment).map(event => {
    const author = event.actor
      ? `<strong>${esc(o.operators[event.actor] || event.actor)}</strong><small>${date(event.at)}</small>`
      : '<small>Автор и время неизвестны</small>';
    return `<li><div>${author}</div><p class="staff-comment-text">${esc(event.comment)}</p></li>`;
  }).join('');
}

export function timeline(o, staff = false) {
  const actors = { system: 'Система', customer: 'Клиент', click: 'Click', payme: 'Payme', ...o.operators };
  const actor = id => esc(actors[id] || id);
  const title = h => {
    if (h.kind === 'note') return 'Добавлен комментарий';
    if (h.kind === 'assignment') {
      if (!h.assigned) return `Снят ответственный · ${actor(h.previousAssigned)}`;
      if (!h.previousAssigned) return `Назначен ответственный · ${actor(h.assigned)}`;
      return `Ответственный · ${actor(h.previousAssigned)} → ${actor(h.assigned)}`;
    }
    const previous = staff && h.previous ? statusName(h.previous, o.delivery.method) + ' → ' : '';
    return previous + statusName(h.status, o.delivery.method);
  };
  return `<ol class="order-timeline">${o.history.map((h, i) => {
    const details = h.at == null ? 'Автор и время неизвестны' : date(h.at) + (staff ? ' · ' + actor(h.actor) : '');
    return `<li ${i === o.history.length - 1 ? 'class="current"' : ''}><strong>${title(h)}</strong><small>${details}</small>
      ${h.reason ? `<p>${reasons[h.reason]}</p>` : ''}${staff && h.comment ? `<p class="staff-comment-text">${esc(h.comment)}</p>` : ''}</li>`;
  }).join('')}</ol>`;
}

export function paymentAction(order) {
  if (!order.actions.includes('pay')) return '';
  const control = lastPay(order).status === 'FAILED'
    ? link(path('payment', order.id), tr('Повторить оплату', 'Qayta to‘lash'), true)
    : btn(tr('Оплатить', 'To‘lash'), 'pay', true, `data-id="${order.id}"`);
  return timer(order.expires) + control;
}

export function detailView(o) {
  const actions = o.actions;
  const count = o.items.reduce((sum, item) => sum + item.qty, 0);
  const controls = paymentAction(o)
    + (actions.includes('cancel') ? btn(tr('Отменить заказ', 'Buyurtmani bekor qilish'), 'cancel') : '')
    + (actions.includes('restore') ? btn(tr('Оформить заново', 'Qayta rasmiylashtirish'), 'restore', true) : '');
  return `<article class="order-stack account-order-detail" aria-labelledby="account-order-title">
    <div class="card-title"><div><h2 id="account-order-title" tabindex="-1">${tr('Заказ', 'Buyurtma')} № ${o.number}</h2><small>${date(o.created)}</small></div>${badge(o)}</div>
    <div class="order-columns"><div class="order-stack">${orderInformation(o)}
    <section class="order-panel"><h2>${tr('Состав заказа', 'Buyurtma tarkibi')}</h2>${lineItems(o.items)}${totals(o.amount, o.fee, o.total, { count, separateCount: true })}</section>
    </div><aside class="order-stack"><section class="order-panel"><h2>${tr('История заказа', 'Buyurtma tarixi')}</h2>${timeline(o)}</section>
    ${controls ? `<div class="order-panel order-actions">${controls}</div>` : ''}</aside></div></article>`;
}

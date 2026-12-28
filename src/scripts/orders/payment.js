import {
  tr,
  money,
  path,
  catalog,
  params,
  api,
  state,
  acceptState,
  lastPay,
  payName,
  deliveryName,
  cod,
  btn,
  link,
  wire,
  icon,
  field,
  submit,
  formData,
  timer,
  now,
  badge,
  paymentStatus,
  reasons,
  showError
} from './common.js';
import { createOrderSummary, address, paymentChoices } from './details.js';
import { openCart, queueCartOperation } from '../storefront-cart.js';

export const buyer = (id, action, data = {}) => api(`buyer/orders/${id}/${action}`, data);
export async function beginPayment(order, provider) {
  const next = await buyer(order.id, 'pay', { provider: provider || lastPay(order).provider });
  location.assign(path('payment', next.id) + '&start=1');
}
const providerURL = o => path('provider', o.id) + '&attempt=' + encodeURIComponent(lastPay(o).id);
const credentials = o => ({ payment: lastPay(o).id, provider: lastPay(o).provider, amount: o.total });
const resultIllustrations = { success: 'checkmark-circle', failure: 'dismiss-circle' };
const retryLabel = provider => provider === cod
  ? tr('Оплатить при получении', 'Qabul qilishda to‘lash')
  : tr('Повторить оплату', 'Qayta to‘lash');

export async function restore(o) {
  const trigger = document.activeElement;
  await queueCartOperation(async () => acceptState(await buyer(o.id, 'restore')));
  openCart(trigger);
}
export async function payment(root, providerPage) {
  const id = Number(params.get('id'));
  const summary = createOrderSummary('payment-items');
  let order = await api('buyer/orders/' + id);
  if (
    providerPage &&
    order.status === 'AWAITING_PAYMENT' &&
    lastPay(order).status === 'CREATED' &&
    params.get('attempt') === lastPay(order).id
  ) {
    order = await buyer(id, 'prepare', credentials(order));
  }
  const links = ({ useOrderPhone = false } = {}) => {
    const guestOrder = useOrderPhone && !state?.profile && !state?.operator;
    const account = path('account') + (guestOrder ? '?fromOrder=' + order.id : '');
    return link(account, tr('Мои заказы', 'Buyurtmalarim'), true) +
      link(catalog, tr('Продолжить покупки', 'Xaridni davom ettirish'));
  };
  const longWait = () => now() - lastPay(order).created >= 60;
  const signature = () => {
    const pay = lastPay(order);
    return [order.status, pay.id, pay.status, pay.status === 'CREATED' && longWait()].join('/');
  };
  function content(title, body, { buttons = '', showNumber = true, payLabel = '', result = '' } = {}) {
    const success = result === 'success';
    const hasPaymentForm = Boolean(payLabel);
    const illustration = resultIllustrations[result];
    const number = showNumber ? `<p class="muted">${tr('Заказ', 'Buyurtma')} № ${order.number}</p>` : '';
    const panelBody = hasPaymentForm ? body + number + timer(order.expires) : number + body;
    const pay = lastPay(order);
    const paymentAndDelivery = success ? '' : `<p><strong>${payName(pay.provider)}</strong> · ${paymentStatus[pay.status]}</p>
      <p>${deliveryName(order.delivery.method)}<br>${address(order)}</p>`;
    const panel = `<section class="order-panel payment-panel${success ? ' payment-panel--success' : ''}${hasPaymentForm ? ' payment-panel--provider' : ''}">
      ${illustration ? `<span class="result-icon result-icon--${result}">${icon(illustration, 'icon--lg')}</span>` : ''}
      ${title ? `<h2>${title}</h2>` : ''}${panelBody}
      ${hasPaymentForm ? `${paymentAndDelivery}<button type="submit" class="btn btn--primary" form="provider-form">${payLabel}</button>` : ''}
      ${buttons ? `<div class="order-actions">${buttons}</div>` : ''}</section>`;
    if (success) {
      root.innerHTML = panel;
      return;
    }

    root.innerHTML = `<div class="payment-layout">${panel}
      <aside class="order-panel checkout-summary">${summary.render(order)}
      ${hasPaymentForm ? '' : paymentAndDelivery}</aside></div>`;
    summary.bind(root);
  }
  function render() {
    const pay = lastPay(order);
    if (order.status === 'EXPIRED') {
      content(
        tr('Резерв истёк', 'Band qilish muddati tugadi'),
        `<p>${tr('Время на оплату вышло, заказ отменён. Товары снова в продаже', 'To‘lov muddati tugadi, buyurtma bekor qilindi. Mahsulotlar yana sotuvda')}</p>`,
        { buttons: btn(tr('Оформить заново', 'Qayta rasmiylashtirish'), 'restore', true) }
      );
    } else if (order.status === 'CANCELLED') {
      content(
        tr('Заказ отменён', 'Buyurtma bekor qilindi'),
        `<p>${reasons[order.reason]}</p>`,
        { buttons: links() }
      );
    } else if (pay.provider === cod || pay.status === 'PAID') {
      const accepted = pay.provider === cod;
      const title = accepted
        ? tr('Заказ принят', 'Buyurtma qabul qilindi')
        : tr('Заказ № ' + order.number + ' оплачен', order.number + ' raqamli buyurtma to‘landi');
      const place =
        order.delivery.method === 'pickup' ? tr('в пункте выдачи', 'olib ketish joyida') : tr('курьеру', 'kuryerga');
      const note =
        accepted && order.status === 'NEW'
          ? `<p>${tr(`Заказ № ${order.number} оформлен. Оператор позвонит для подтверждения`, `${order.number} raqamli buyurtmangiz rasmiylashtirildi. Operator tasdiqlash uchun qo‘ng‘iroq qiladi`)}</p>`
          : '';
      content(
        title,
        note +
          (accepted && pay.status !== 'PAID'
            ? `<p>${tr('К оплате при получении', 'Qabul qilishda to‘lanadi')} — ${money(order.total)}, ${tr('наличными или картой', 'naqd pul yoki karta bilan')} ${place}.</p>`
            : '') +
          (['NEW', 'PAID'].includes(order.status) ? '' : badge(order)),
        { buttons: links({ useOrderPhone: true }), showNumber: accepted && order.status !== 'NEW', result: accepted ? '' : 'success' }
      );
    } else if (pay.status === 'FAILED') {
      content(
        tr('Оплата не прошла', 'To‘lov amalga oshmadi'),
        `${timer(order.expires)}
        <form id="retry-payment-form" class="order-stack" novalidate>
          <div class="form-control">
            <p class="form-control__label" id="retry-payment-label">${tr('Способ повторной оплаты', 'Qayta to‘lash usuli')}</p>
            ${paymentChoices(pay.provider, order.delivery.method, 'retry-payment-label')}
          </div>
          ${submit(retryLabel(pay.provider))}
        </form>`,
        { result: 'failure' }
      );
    } else if (providerPage && params.get('attempt') === pay.id) {
      const options = [
        ['success', tr('Успех', 'Muvaffaqiyat')],
        ['failure', tr('Отказ', 'Rad etish')],
        ['delay', tr('Подтверждение через 8 секунд', '8 soniyadan so‘ng tasdiqlash')],
        ['expire', tr('Истечение резерва', 'Band qilish muddatini tugatish')]
      ];
      content(
        '',
        `<form id="provider-form" novalidate>${field('outcome', tr('Сценарий демооплаты', 'Sinov to‘lovi ssenariysi'), 'success', { options })}</form>`,
        { payLabel: tr('Оплатить', 'To‘lash') + ' ' + money(order.total) }
      );
    } else {
      content(
        tr('Проверяем оплату…', 'To‘lov tekshirilmoqda…'),
        `<div class="order-spinner"></div>${timer(order.expires)}<p>${
          longWait()
            ? tr(
                'Оплата обрабатывается. Её статус можно проверить в личном кабинете.',
                'To‘lov qayta ishlanmoqda. Holatini shaxsiy kabinetda tekshiring.'
              )
            : tr('Ожидаем подтверждения от ', 'Tasdiq kutilmoqda: ') + payName(pay.provider)
        }</p>`,
        { buttons: link(providerURL(order), tr('На страницу оплаты', 'To‘lov sahifasiga')) +
            link(path('account'), tr('Мои заказы', 'Buyurtmalarim')) }
      );
    }
    wire(root, {
      click: action => {
        if (action === 'restore') return restore(order);
      },
      change: input => {
        if (input.name === 'payment') input.form.querySelector('[type=submit]').textContent = retryLabel(input.value);
      },
      send: async form => {
        const { payment, outcome } = formData(form);
        if (form.id === 'retry-payment-form') {
          if (payment !== cod) return beginPayment(order, payment);
          order = await buyer(id, 'cod');
          render();
          return;
        }
        await buyer(id, outcome === 'expire' ? 'expire' : 'provider', { ...credentials(order), outcome });
        location.assign(path('payment', id));
      }
    });
  }
  if (
    !providerPage &&
    params.has('start') &&
    order.status === 'AWAITING_PAYMENT' &&
    lastPay(order).status === 'CREATED'
  ) {
    content(
      tr('Переходим на страницу оплаты…', 'To‘lov sahifasiga o‘tilmoqda…'),
      `<p>${payName(lastPay(order).provider)}</p><div class="order-spinner"></div>`
    );
    setTimeout(() => {
      if (root.closest('dialog').open) location.replace(providerURL(order));
    }, 350);
    return;
  }
  render();
  let seen = signature(),
    fetching = false;
  const poll = setInterval(async () => {
    if (order.status !== 'AWAITING_PAYMENT') {
      clearInterval(poll);
      return;
    }
    if (fetching || document.hidden) return;
    fetching = true;
    try {
      order = await api('buyer/orders/' + id);
      if (signature() !== seen) {
        seen = signature();
        render();
      }
      root.querySelector('[data-error-box]')?.remove();
    } catch (e) {
      showError(root, e);
    } finally {
      fetching = false;
    }
  }, 1000);
  window.addEventListener('pagehide', () => clearInterval(poll), { once: true });
}

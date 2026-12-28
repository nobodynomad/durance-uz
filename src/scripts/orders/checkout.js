import {
  tr,
  esc,
  catalog,
  localized,
  shipping,
  path,
  state,
  store,
  icon,
  field,
  nameParts,
  nameFields,
  radio,
  checkbox,
  submit,
  cod,
  formData,
  focusField,
  wire,
  dialog,
  notice,
  phoneField,
  contactEmail,
  api,
  loadState,
  failure,
  skeleton
} from './common.js';
import { emptyCart, openCart, queueCartOperation } from '../storefront-cart.js';
import { createOrderSummary, paymentChoices, totals } from './details.js';
import { cartDrawerId, cartDrawerTrigger } from '../../storefront/cart-drawer.mjs';
import { checkoutDialogId } from '../../storefront/order-pages.mjs';

export function initCheckout() {
  const modal = document.getElementById(checkoutDialogId);
  const root = modal.querySelector('#checkout-app');
  const drawer = document.getElementById(cartDrawerId);
  const standalone = modal.hasAttribute('data-checkout-standalone');
  let session;

  async function render(signal) {
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = skeleton();
    try {
      await queueCartOperation(() => loadState(true));
      if (!signal.aborted) await checkout(root, signal);
    } catch (error) {
      if (!signal.aborted) failure(root, error, () => render(signal));
    } finally {
      if (!signal.aborted) root.setAttribute('aria-busy', 'false');
    }
  }

  function show() {
    if (modal.open) return;
    if (drawer.open) drawer.close();
    session?.abort();
    session = new AbortController();
    modal.showModal();
    modal.scrollTop = 0;
    render(session.signal);
  }

  modal.querySelector('[data-checkout-close]').addEventListener('click', () => modal.close());
  modal.addEventListener('close', () => {
    if (modal.open) return;
    session.abort();
    if (standalone) {
      location.replace(catalog + '?cart=open');
      return;
    }
    if (history.state?.duranceCheckout) history.back();
    openCart(document.querySelector('[data-cart-link]'));
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.target.closest('[data-checkout-open]')) return;
    event.preventDefault();
    history.pushState({ ...history.state, duranceCheckout: true }, '');
    show();
  });
  window.addEventListener('popstate', () => {
    if (history.state?.duranceCheckout) show();
    else if (!standalone && modal.open) modal.close();
  });
  if (standalone || history.state?.duranceCheckout) show();
}

async function checkout(root, signal) {
  let cart = state.cart,
    tariffs = state.tariffs;
  const summary = createOrderSummary('checkout-items');
  const profile = state.profile || {};
  const memory = 'durance:checkout:' + (profile.phone || 'guest');
  let saved = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(memory)) || {};
  } catch {}
  const selectedTariffs = { ...saved.selectedTariffs };
  if (saved.delivery && saved.tariff) selectedTariffs[saved.delivery] ??= Number(saved.tariff);
  const { name: savedName, ...savedFields } = saved;
  let draft = {
    ...nameParts(savedName == null ? profile : { name: savedName }),
    email: profile.email || '',
    payment: 'click',
    ...savedFields
  };
  if (profile.phone) draft.phone = profile.phone;
  const key = draft.key || crypto.randomUUID();
  const receipt = order => {
    sessionStorage.removeItem(memory);
    const start = order.status === 'AWAITING_PAYMENT' && order.payments[order.payments.length - 1].status === 'CREATED';
    location.assign(path('payment', order.id) + (start ? '&start=1' : ''));
  };
  if (saved.submitting && saved.key) {
    const { order } = await api('buyer/receipt?' + new URLSearchParams({ key: saved.key }));
    if (signal.aborted) return;
    if (order) {
      receipt(order);
      return;
    }
  }
  const remember = form => {
    const values = formData(form);
    const tariff = tariffs.find(t => t.id === Number(values.tariff));
    if (tariff) selectedTariffs[tariff.method] = tariff.id;
    draft = {
      ...draft,
      ...values,
      selectedTariffs,
      offer: form.elements.offer.checked,
      privacy: form.elements.privacy.checked,
      key
    };
    try {
      sessionStorage.setItem(memory, JSON.stringify(draft));
    } catch {}
  };
  function render() {
    if (!cart.count) {
      root.innerHTML = emptyCart();
      return;
    }
    const methods = ['courier', 'pickup'].filter(m => tariffs.some(t => t.method === m));
    if (!methods.includes(draft.delivery)) draft.delivery = methods[0];
    const eta = t => localized(t, 'eta');
    const pickup = draft.delivery === 'pickup';
    const choices = tariffs.filter(t => t.method === draft.delivery);
    const tariff = choices.find(t => t.id === selectedTariffs[draft.delivery]) || (pickup ? undefined : choices[0]);
    const fee = tariff?.fee ?? 0;
    const items = cart.lines.filter(x => x.available);
    const option = (method, title, mark) => {
      const t = (method === draft.delivery && tariff) || tariffs.find(t => t.method === method);
      return t
        ? radio(
            'delivery',
            method,
            title,
            [shipping(t.fee), method === 'courier' && eta(t)].filter(Boolean).map(esc).join(' · '),
            draft.delivery === method,
            icon(mark)
          )
        : '';
    };
    const deliveryFields = pickup
      ? field('tariff', tr('Пункт самовывоза', 'Olib ketish joyi'), tariff?.id, {
          wide: true,
          attrs: 'required',
          placeholder: tr('Выберите бутик', 'Butikni tanlang'),
          search: {
            label: tr('Поиск по названию или адресу', 'Nom yoki manzil bo‘yicha qidirish'),
            empty: tr('Бутики не найдены', 'Butiklar topilmadi')
          },
          options: choices.map(t => [t.id, localized(t, 'city'), localized(t, 'address')])
        }) + (tariff
          ? `<div class="pickup-card field-wide">${icon('location')}<div><strong>${esc(localized(tariff, 'city'))}</strong><p>${esc(localized(tariff, 'address'))}</p><small>${esc(eta(tariff))}</small></div></div>`
          : '')
      : field('tariff', tr('Город / район', 'Shahar / tuman'), tariff?.id, {
          wide: true,
          options: choices.map(t => [t.id, localized(t, 'city')])
        }) + field('address', tr('Улица, дом', 'Ko‘cha, uy'), draft.address, {
          wide: true,
          attrs: 'autocomplete="street-address" maxlength="200" required'
        }) + field('apartment', tr('Квартира / офис', 'Xonadon / ofis'), draft.apartment, { attrs: 'maxlength="20"' }) +
        field('landmark', tr('Ориентир', 'Mo‘ljal'), draft.landmark, { attrs: 'maxlength="200"' });
    const agreement = (id, label) => `<a href="${path('terms')}#${id}" target="_blank" rel="noopener">${label}</a>`;
    const payLabel =
      draft.payment === cod ? tr('Оформить заказ', 'Buyurtma berish') : tr('Перейти к оплате', 'To‘lovga o‘tish');
    root.innerHTML = `<form class="order-columns checkout-layout" novalidate><div class="order-stack checkout-fields">
      <section class="order-panel"><h2>${tr('Контакты', 'Aloqa ma’lumotlari')}</h2><div class="field-grid">
      ${nameFields(draft)}
      ${phoneField(draft.phone, { readonly: !!profile.phone, hint: profile.phone ? '' : tr(
        'По этому номеру можно войти в личный кабинет и найти заказ',
        'Bu raqam orqali shaxsiy kabinetga kirib, buyurtmangizni topasiz'
      ) })}
      ${contactEmail(draft.email, { required: true })}
      </div></section>
      <section class="order-panel"><h2>${tr('Доставка', 'Yetkazib berish')}</h2><div class="choice-grid">${option('courier', tr('Курьер', 'Kuryer'), 'vehicle-truck-cube')}${option('pickup', tr('Самовывоз', 'Olib ketish'), 'location')}</div>
      ${
        choices.length
          ? `<div class="field-grid">${deliveryFields}
      ${field('comment', tr('Комментарий к заказу', 'Buyurtmaga izoh'), draft.comment, { wide: true, area: true, attrs: 'maxlength="500"' })}</div>`
          : notice(tr('Нет доступных способов доставки', 'Yetkazib berish usullari mavjud emas'))
      }</section>
      <section class="order-panel"><h2 id="checkout-payment-label">${tr('Оплата', 'To‘lov')}</h2>
      ${paymentChoices(draft.payment, draft.delivery, 'checkout-payment-label')}</section></div>
      <aside class="order-panel checkout-summary">
      ${summary.render({ items, amount: cart.amount, fee, total: cart.amount + fee, count: cart.count })}<div class="consents">
      ${checkbox('offer', tr('Принимаю условия ', 'Men ') + agreement('offer', tr('оферты', 'oferta shartlarini')) + tr('', ' qabul qilaman'), draft.offer)}
      ${checkbox('privacy', tr('Даю согласие на ', 'Men ') + agreement('privacy', tr('обработку персональных данных', 'shaxsiy ma’lumotlarim qayta ishlanishiga')) + tr('', ' roziman'), draft.privacy)}</div>
      <div class="order-error" role="alert" data-error-box></div>${submit(payLabel, !draft.offer || !draft.privacy || !choices.length)}
      ${draft.payment !== cod ? `<small>${tr('Товары зарезервированы на 30 минут для оплаты', 'Mahsulotlar to‘lov uchun 30 daqiqaga band qilinadi')}</small>` : ''}
      </aside></form>`;
    summary.bind(root);
    wire(root, {
      input: el => {
        if (el.form) remember(el.form);
      },
      change: el => {
        remember(el.form);
        if (['delivery', 'tariff', 'payment'].includes(el.name)) {
          render();
          focusField(root.querySelector(`[name="${el.name}"]${el.type === 'radio' ? ':checked' : ''}`), {
            preventScroll: true
          });
        } else root.querySelector('[type=submit]').disabled = !draft.offer || !draft.privacy || !choices.length;
      },
      send: async form => {
        draft.submitting = true;
        remember(form);
        try {
          const order = await api('orders', {
            ...formData(form),
            offer: draft.offer,
            privacy: draft.privacy,
            tariff: tariff.id,
            fee,
            key,
            lines: items.map(({ id, qty, price }) => ({ id, qty, price }))
          });
          receipt(order);
        } catch (e) {
          if (!['price_changed', 'stock_changed', 'tariff_changed'].includes(e.code)) throw e;
          draft.submitting = false;
          remember(form);
          const next = await loadState(true);
          if (signal.aborted) return;
          cart = next.cart;
          tariffs = next.tariffs;
          render();
          const stockError = e.code === 'stock_changed';
          const tariffError = e.code === 'tariff_changed';
          const chosen = tariffs.find(t => t.id === tariff.id) || tariffs.find(t => t.method === draft.delivery);
          const newFee = chosen?.fee ?? 0;
          let title = tr('Цены изменились', 'Narxlar o‘zgardi');
          let message = totals(cart.amount, newFee, cart.amount + newFee);
          if (stockError) {
            title = tr('Товара недостаточно', 'Mahsulot yetarli emas');
            message = cart.lines.map(l =>
              `<p>${esc(store.cartProducts[l.id][0])} · ${tr('Доступно', 'Mavjud')} ${l.available} ${tr('шт.', 'dona')}</p>`
            ).join('');
          } else if (tariffError && pickup) {
            title = tr('Бутик больше недоступен', 'Butik endi mavjud emas');
            message = `<p>${tr('Выберите другой пункт самовывоза.', 'Boshqa olib ketish joyini tanlang.')}</p>`;
          }
          dialog(
            title,
            message + `<button type="button" class="btn btn--secondary" data-close ${cartDrawerTrigger}>${tr('Вернуться в корзину', 'Savatga qaytish')}</button>`,
            tr('Продолжить', 'Davom etish'),
            () => {}
          );
        }
      }
    });
  }
  render();
  document.addEventListener('durance:state', () => {
    if (profile.phone !== state.profile?.phone) {
      location.reload();
      return;
    }
    if (root.querySelector('[type=submit][aria-busy=true]')) return;
    if (JSON.stringify([cart, tariffs]) === JSON.stringify([state.cart, state.tariffs])) return;

    const form = root.querySelector('.checkout-layout');
    const active = document.activeElement;
    const activeField = form?.contains(active) ? active.closest('.select')?.querySelector('select') || active : null;
    if (form) remember(form);
    ({ cart, tariffs } = state);
    render();
    if (activeField?.name) {
      const selector = `[name="${CSS.escape(activeField.name)}"]${activeField.type === 'radio' ? ':checked' : ''}`;
      focusField(root.querySelector(selector), { preventScroll: true });
    }
  }, { signal });
}

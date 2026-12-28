import {
  tr,
  esc,
  money,
  icon,
  path,
  catalog,
  store,
  loadState,
  state,
  api,
  acceptState,
  empty,
  link,
  notice,
  dialog,
  wire,
  busy,
  skeleton,
  showError
} from './orders/common.js';
import { totals } from './orders/details.js';
import { initTooltips } from './components/tooltip.js';
import { showDialogDrawer } from './components/drawer.js';
import { cartDrawerId } from '../storefront/cart-drawer.mjs';
import { checkoutDialogId } from '../storefront/order-pages.mjs';
import { initCartRecommendations } from './cart-recommendations.js';

export const emptyCart = (action = link(catalog, tr('В каталог', 'Katalogga'), true)) =>
  empty(tr('Корзина пуста', 'Savat bo‘sh'), '', action, 'cart');
const soldOut = tr('Нет в наличии', 'Sotuvda yo‘q');
const limitText = n => tr(`Доступно только ${n} шт.`, `Faqat ${n} dona mavjud`);
const removeLabel = tr('Удалить', 'Olib tashlash');
const closeCart = label => `<button type="button" class="btn btn--primary" data-drawer-hide="${cartDrawerId}">${label}</button>`;
let cartOperations = Promise.resolve();

export function queueCartOperation(operation) {
  const result = cartOperations.then(operation);
  cartOperations = result.catch(() => {});
  return result;
}

export function openCart(trigger) {
  showDialogDrawer(document.getElementById(cartDrawerId), trigger);
}

function cartRows(cart) {
  return `<ul class="bag-list">${cart.lines
    .map(line => {
      const [name, size] = store.cartProducts[line.id];
      return `<li class="bag-row${line.available ? '' : ' unavailable'}" data-item="${line.id}"><div class="bag-photo product-pack"><img width="80" height="80" src="${store.photo}${line.id}.webp" alt=""></div>
      <div class="bag-product"><h3>${esc(name)}</h3><small>${esc(size)} · ${money(line.price)} / ${tr('шт.', 'dona')}</small>
      ${line.available ? `<div class="bag-step"><button type="button" class="btn btn--ghost btn--icon" data-act="minus" aria-label="${tr('Уменьшить количество', 'Miqdorini kamaytirish')}">${icon('subtract', 'icon--sm')}</button><span>${line.qty}</span><button type="button" class="btn btn--ghost btn--icon" data-act="plus" aria-label="${tr('Увеличить количество', 'Miqdorini oshirish')}">${icon('add', 'icon--sm')}</button></div>` : `<p>${soldOut}</p>`}</div>
      <div class="bag-amount"><strong>${money(line.available ? line.qty * line.price : 0)}</strong>
      <button type="button" data-act="remove" class="btn btn--ghost btn--icon btn--sm" data-tooltip-target="bag-remove-${line.id}" data-tooltip-placement="left" aria-label="${removeLabel} · ${esc(name)}">${icon('delete', 'btn__icon icon--sm')}</button>
      <span class="tooltip" id="bag-remove-${line.id}" role="tooltip">${removeLabel}</span></div>
      ${line.available && line.limited != null ? notice(limitText(line.limited)) : ''}
      ${line.oldPrice != null && line.oldPrice !== line.price ? notice(tr(`Цена изменилась: было ${money(line.oldPrice)}, стало ${money(line.price)}`, `Narx o‘zgardi: avval ${money(line.oldPrice)}, hozir ${money(line.price)}`)) : ''}</li>`;
    })
    .join('')}</ul>`;
}

function summary(cart, tariffs, onCheckout) {
  const couriers = tariffs.filter(t => t.method === 'courier');
  const fee = couriers.length ? Math.min(...couriers.map(t => t.fee)) : 0;
  const thresholds = couriers.filter(t => t.threshold != null).map(t => t.threshold);
  const left = Math.min(...thresholds) - cart.amount;
  const checkout = onCheckout
    ? closeCart(tr('Продолжить оформление', 'Rasmiylashtirishni davom ettirish'))
    : `<a class="btn btn--primary" href="${path('checkout')}" data-checkout-open aria-haspopup="dialog" aria-controls="${checkoutDialogId}">${tr('Оформить заказ', 'Buyurtma berish')}</a>`;
  return `${totals(cart.amount, fee, cart.amount + fee, { count: cart.count, estimate: true, separateCount: true })}
    ${fee && thresholds.length && left > 0 ? `<p class="muted">${tr('До бесплатной доставки осталось', 'Bepul yetkazib berishgacha')} ${money(left)}</p>` : ''}
    ${cart.count && tariffs.length ? checkout : notice(tr('Оформление сейчас недоступно', 'Hozir buyurtma berish imkonsiz'))}`;
}
function initCartDrawer(cartButton, refresh) {
  const drawer = document.getElementById(cartDrawerId);
  const items = drawer.querySelector('[data-cart-items]');
  const recommendationSection = drawer.querySelector('.cart-recommendations');
  const footer = drawer.querySelector('[data-cart-summary]');
  const clear = drawer.querySelector('[data-act="clear"]');
  const retry = drawer.querySelector('[data-act="retry"]');
  const errorBox = drawer.querySelector('[data-error-box]');
  const close = drawer.querySelector('[autofocus]');
  const paintRecommendations = initCartRecommendations(recommendationSection, close);
  const checkout = document.getElementById(checkoutDialogId);
  let version;
  let disposeTooltips;
  let opener;

  function paint() {
    if (!drawer.open || !state) return;
    const { cart, tariffs, inventory } = state;
    const active = document.activeElement;
    const recommendationTop = recommendationSection.contains(active) ? recommendationSection.getBoundingClientRect().top : null;
    paintRecommendations(cart, inventory);
    const nextVersion = JSON.stringify([cart, tariffs, checkout.open]);
    if (version === nextVersion) return;
    version = nextVersion;

    const row = active?.closest('[data-item]');
    const action = row && items.contains(active) ? active.dataset.act : null;
    disposeTooltips?.();
    const hasItems = cart.lines.length > 0;
    items.innerHTML = hasItems ? cartRows(cart) : emptyCart(closeCart(tr('Продолжить покупки', 'Xaridni davom ettirish')));
    footer.innerHTML = hasItems ? summary(cart, tariffs, checkout.open) : '';
    footer.hidden = clear.hidden = !hasItems;
    disposeTooltips = initTooltips(items);

    if (recommendationTop !== null && !recommendationSection.hidden) {
      items.parentElement.scrollTop += recommendationSection.getBoundingClientRect().top - recommendationTop;
    }
    if (action) {
      const replacement = items.querySelector(`[data-item="${CSS.escape(row.dataset.item)}"] [data-act="${action}"]`);
      (replacement || close).focus({ preventScroll: true });
    } else if (active === clear && clear.hidden) close.focus({ preventScroll: true });
  }

  async function refreshDrawer() {
    if (!state) items.innerHTML = skeleton();
    errorBox.textContent = '';
    if (document.activeElement === retry) close.focus({ preventScroll: true });
    retry.hidden = true;
    try {
      await refresh();
    } catch (error) {
      if (!state) items.innerHTML = '';
      showError(drawer, error);
      retry.hidden = false;
    }
  }

  drawer.addEventListener('drawer:show', event => {
    opener = event.detail.triggerElement || cartButton;
    paint();
    refreshDrawer();
  });
  drawer.addEventListener('drawer:hide', () => {
    disposeTooltips?.();
    disposeTooltips = null;
    version = null;
    const fallback = document.querySelector('.checkout-dialog[open] [data-checkout-close], .quick-view[open] [autofocus]') || cartButton;
    (opener?.getClientRects().length ? opener : fallback)?.focus({ preventScroll: true });
  });
  document.addEventListener('durance:state', paint);

  wire(drawer, {
    click: async (action, el) => {
      if (action === 'retry') return refreshDrawer();
      errorBox.textContent = '';
      if (action === 'clear') {
        const confirm = dialog(
          tr('Удалить все товары из корзины?', 'Savatdagi barcha mahsulotlar olib tashlansinmi?'),
          '',
          tr('Очистить', 'Tozalash'),
          () => queueCartOperation(() => mutate({}, 'cart/clear'))
        );
        confirm.addEventListener('close', () => {
          if (drawer.open && !drawer.contains(document.activeElement)) close.focus({ preventScroll: true });
        }, { once: true });
        return;
      }
      const id = el.closest('[data-item]').dataset.item;
      if (!state.cart.lines.some(line => line.id === id)) return;
      const change = action === 'remove' ? { id, qty: 0 } : { id, delta: action === 'plus' ? 1 : -1 };
      await queueCartOperation(() => mutate(change));
    }
  });
}
async function mutate(body, route = 'cart') {
  await loadState();
  return acceptState(await api(route, body));
}

const availableLine = id => state?.cart.lines.find(line => line.id === id && line.available);

export function syncCartAction(button, fallbackAvailable = true) {
  const id = button.dataset.cartAdd;
  const line = availableLine(id);
  const item = state?.inventory[id];
  const available = item ? item.available > 0 : fallbackAvailable;
  const action = button.parentElement;
  const stepper = action.querySelector('[data-cart-stepper]');
  const added = stepper || action.querySelector('[data-cart-go]');
  const focused = document.activeElement;
  if (button.hidden !== !!line) action.querySelector('[data-error-box]').textContent = '';
  button.hidden = !!line;
  button.disabled = !!line || !available;
  if (added) {
    added.hidden = !line;
    if (line && stepper) {
      const quantity = stepper.querySelector('[data-cart-quantity]');
      const plus = stepper.querySelector('[data-cart-step="plus"]');
      if (quantity.textContent !== String(line.qty)) quantity.textContent = line.qty;
      plus.disabled = line.qty >= line.available;
      if (focused === button || (focused === plus && plus.disabled)) {
        (plus.disabled ? stepper.querySelector('[data-cart-step="minus"]') : plus).focus({ preventScroll: true });
      }
    } else if (line && focused === button) {
      added.focus({ preventScroll: true });
    } else if (!line && available && added.contains(focused)) {
      button.focus({ preventScroll: true });
    }
  }

  const label = button.querySelector('[data-cart-label]');
  if (label) label.textContent = available ? store.basketAdd : soldOut;
  else {
    button.dataset.availableLabel ||= button.getAttribute('aria-label');
    button.setAttribute('aria-label', available ? button.dataset.availableLabel : soldOut);
    const caption = button.closest('[data-card]').querySelector('.product-caption');
    let stock = caption.querySelector('[data-stock-label]');
    if (!stock && !available) {
      stock = document.createElement('span');
      stock.className = 'stock-label';
      stock.dataset.stockLabel = '';
      stock.textContent = soldOut;
      caption.append(stock);
    }
    if (stock) stock.hidden = available;
  }
  return line;
}

export function initCart(data, formatMoney) {
  const cartButton = document.querySelector('[data-cart-link]');
  const counter = cartButton?.querySelector('[data-cart-count]');
  const purchase = document.querySelector('form[data-cart-product]');
  const submit = purchase?.querySelector('[data-cart-add]');
  const toast = document.querySelector('[data-cart-toast]');
  const toastPhoto = toast.querySelector('[data-cart-toast-photo]');
  const toastProduct = toast.querySelector('[data-cart-toast-product]');
  const toastSize = toast.querySelector('[data-cart-toast-size]');
  const shopHeader = document.querySelector('.shop-header');
  const drawerHeader = document.querySelector('.cart-drawer__header');
  const refresh = () => queueCartOperation(() => loadState(true));
  let toastTimer;
  initCartDrawer(cartButton, refresh);

  function positionToast() {
    if (toast.hidden) return;
    const header = toast.parentElement.id === cartDrawerId ? drawerHeader : shopHeader;
    toast.style.setProperty('--cart-toast-anchor', `${header?.getBoundingClientRect().bottom ?? 0}px`);
  }

  function showAdded(id, dialog) {
    clearTimeout(toastTimer);
    const [name, size] = store.cartProducts[id];
    const host = dialog?.open ? dialog : document.body;
    if (toast.parentElement !== host) host.append(toast);
    toastPhoto.src = `${store.photo}${id}.webp`;
    toast.hidden = false;
    positionToast();
    toast.showPopover?.();
    toastProduct.textContent = name;
    toastSize.textContent = size;
    toastTimer = setTimeout(() => {
      toast.hidePopover?.();
      toast.hidden = true;
    }, 4500);
  }

  function syncQuantity(line) {
    const { quantity, decrease, increase } = purchase.elements;
    if (line) quantity.value = line.qty;
    else if (quantity.readOnly && !submit.disabled) quantity.value = quantity.min;
    quantity.readOnly = submit.disabled;
    quantity.setCustomValidity('');
    decrease.disabled = submit.disabled || quantity.valueAsNumber <= 1;
    increase.disabled = submit.disabled;
  }

  function refreshView() {
    const count = state.cart.count;
    if (counter) {
      counter.textContent = count;
      counter.hidden = !count;
      cartButton.setAttribute('aria-label', data.cart + (count ? ' · ' + count : ''));
    }
    for (const button of document.querySelectorAll('[data-cart-add]')) {
      const line = syncCartAction(button);
      if (button === submit) syncQuantity(line);
    }
    for (const card of document.querySelectorAll('[data-card]')) {
      const price = card.querySelector('.offer-price');
      if (price?.firstChild?.nodeType === Node.TEXT_NODE)
        price.firstChild.textContent = formatMoney(state.inventory[card.dataset.card].price) + ' ';
    }
    for (const [selector, id] of [
      ['.product-pricing strong', 'jasmine'],
      ['.product-action > p', 'cotton']
    ]) {
      const price = document.querySelector(selector);
      if (price) price.textContent = formatMoney(state.inventory[id].price);
    }
  }

  function add(button, qty) {
    if (button.disabled) return;
    const id = button.dataset.cartAdd;
    const action = button.parentElement;
    const feedback = action.querySelector('[data-error-box]');
    const dialog = button.closest('dialog[open]');
    busy(button, () => {
      feedback.textContent = '';
      return queueCartOperation(async () => {
        await loadState();
        if (availableLine(id)) return;
        await mutate({ id, delta: qty });
        const line = availableLine(id);
        if (line?.limited != null) feedback.textContent = limitText(line.limited);
        if (line) showAdded(id, dialog);
      });
    }, action);
  }

  function changeQuantity(button) {
    if (button.disabled) return;
    const { cartStepper: id } = button.closest('[data-cart-stepper]').dataset;
    const delta = button.dataset.cartStep === 'plus' ? 1 : -1;
    const action = button.closest('.cart-action');
    const feedback = action.querySelector('[data-error-box]');
    busy(button, () => queueCartOperation(async () => {
      feedback.textContent = '';
      const line = availableLine(id);
      if (!line || (delta > 0 && line.qty >= line.available)) return;
      await mutate({ id, delta });
      const updated = availableLine(id);
      if (updated?.limited != null) feedback.textContent = limitText(updated.limited);
    }), action);
  }

  if (purchase) {
    const { quantity, decrease, increase } = purchase.elements;
    decrease.onclick = () => {
      quantity.stepDown();
      syncQuantity();
    };
    increase.onclick = () => {
      quantity.stepUp();
      syncQuantity();
    };
    quantity.oninput = () => syncQuantity();
    quantity.oninvalid = () => quantity.setCustomValidity(purchase.dataset.quantityError);
    purchase.onsubmit = e => {
      e.preventDefault();
      add(submit, quantity.valueAsNumber);
    };
  }
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-cart-add][type="button"]');
    if (button) add(button, 1);
    const step = e.target.closest('[data-cart-step]');
    if (step) changeQuantity(step);
  });
  document.addEventListener('durance:state', refreshView);
  window.addEventListener('scroll', positionToast, { passive: true });
  window.addEventListener('resize', positionToast);
  const refreshInBackground = () => refresh().catch(() => {});
  window.addEventListener('pageshow', refreshInBackground);
  window.addEventListener('focus', refreshInBackground);
  window.addEventListener('storage', e => {
    if (e.key === 'durance:bag') refreshInBackground();
  });
  loadState().catch(() => {});

  const url = new URL(location.href);
  if (url.searchParams.get('cart') === 'open') {
    url.searchParams.delete('cart');
    history.replaceState(history.state, '', url);
    openCart(cartButton);
  }
}

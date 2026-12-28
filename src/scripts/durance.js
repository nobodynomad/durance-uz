import { initOrderPages } from './orders/index.js';
import { initCheckout } from './orders/checkout.js';
import { initAuthDrawer } from './orders/account.js';
import { state } from './orders/common.js';
import { initCart, syncCartAction } from './storefront-cart.js';
import { initCatalog } from './storefront-catalog.js';
import { formatSum } from '../storefront/pricing.mjs';
import { cartDrawerId } from '../storefront/cart-drawer.mjs';

const data = JSON.parse(document.getElementById('store-data').textContent);
const items = { ...data.candles, ...data.extraOffers };
const ids = Object.keys(items);
const favorites = new Set();
const storagePrefix = 'durance:favorite:';
const dialog = document.querySelector('.quick-view');
const cartDrawer = document.getElementById(cartDrawerId);
const previewCartAction = dialog.querySelector('.cart-action').cloneNode(true);
const formatMoney = amount => formatSum(amount, document.documentElement.lang);
initCart(data, formatMoney);
initCheckout();
initAuthDrawer();
initOrderPages();
const updateCatalog = initCatalog(data, items, favorites, updateLanguageLinks);

document.addEventListener('durance:state', () => {
  let pricesChanged = false;
  for (const [id, stock] of Object.entries(state.inventory)) {
    const item = items[id];
    if (!item) continue;
    if (item.price !== stock.price) pricesChanged = true;
    Object.assign(item, { price: stock.price, inStock: stock.available > 0 });
  }
  updateCatalog?.(pricesChanged);
});

function readFavorites() {
  try {
    for (const id of ids) {
      if (localStorage.getItem(storagePrefix + id)) favorites.add(id);
      else favorites.delete(id);
    }
  } catch {
    // Browsers with storage disabled can still keep a selection on this page.
  }
}

function updateLanguageLinks() {
  for (const link of document.querySelectorAll('.language-option')) {
    const url = new URL(link.href);
    url.search = location.search;
    url.hash = location.hash;
    link.href = url.href;
  }
}

document.addEventListener('click', event => {
  if (event.target.closest('.language-option')) updateLanguageLinks();
}, true);

function paintFavorites() {
  for (const button of document.querySelectorAll('[data-save]')) {
    const id = button.dataset.save;
    const selected = favorites.has(id);
    button.setAttribute('aria-pressed', String(selected));
    const [name] = data.products[id] ?? data.cartProducts[id];
    button.setAttribute('aria-label', (selected ? data.remove : data.add) + ' · ' + name);
    const label = button.querySelector('[data-save-label]');
    if (label) label.textContent = selected ? data.added : data.add;
    const use = button.querySelector('use');
    const href = use.getAttribute('href').replace(/#icon-heart-(regular|filled)$/, selected ? '#icon-heart-filled' : '#icon-heart-regular');
    use.setAttribute('href', href);
  }
  const count = document.querySelector('[data-saved-count]');
  if (count) {
    count.textContent = favorites.size;
    count.hidden = !favorites.size;
    document.querySelector('[data-saved-link]').setAttribute('aria-label', data.favorites + (favorites.size ? ' · ' + favorites.size : ''));
  }
  updateCatalog?.();
}

function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  try {
    if (favorites.has(id)) localStorage.setItem(storagePrefix + id, '1');
    else localStorage.removeItem(storagePrefix + id);
  } catch {
    // The in-memory selection still works if storage is unavailable.
  }
  paintFavorites();
}

function openPreview(id) {
  const item = items[id];
  const [cartName, size] = data.cartProducts[id];
  const [name, description] = data.products[id] ?? [cartName, `${data.bonus} · ${item.points} (${formatMoney(item.rewardValue)})`];
  dialog.querySelector('#preview-title').textContent = name;
  dialog.querySelector('[data-preview-description]').textContent = description;
  dialog.querySelector('[data-preview-price]').textContent = formatMoney(item.price);
  const collections = data.extraOffers[id] ? data.offerCollections : data.collections;
  dialog.querySelector('[data-preview-collection]').textContent = collections[item.christmas ? 'christmas' : item.collection];
  dialog.querySelector('[data-preview-meta]').textContent = [size, data.family[item.family]].filter(Boolean).join(' · ');
  const img = dialog.querySelector('[data-preview-photo]');
  img.alt = data.sceneAlts[id] || name;
  img.src = data.photo + id + (data.sceneAlts[id] ? '-scene.webp' : '.webp');
  img.parentElement.classList.toggle('product-pack', !data.sceneAlts[id]);
  dialog.querySelector('[data-save]').dataset.save = id;
  const action = previewCartAction.cloneNode(true);
  dialog.querySelector('.cart-action').replaceWith(action);
  const buyButton = action.querySelector('[data-cart-add]');
  buyButton.dataset.cartAdd = id;
  syncCartAction(buyButton, item.inStock !== false);
  paintFavorites();
  dialog.showModal();
}

dialog.addEventListener('click', event => {
  if (cartDrawer.open && event.target.closest('[data-cart-go]')) dialog.close();
});
dialog.addEventListener('close', () => {
  if (cartDrawer.open && !cartDrawer.contains(document.activeElement)) {
    cartDrawer.querySelector('[autofocus]').focus({ preventScroll: true });
  }
});

const gallery = document.querySelector('.shop-gallery');
if (gallery) {
  const viewer = gallery.querySelector('.gallery-dialog');
  const trigger = gallery.querySelector('.gallery-zoom-trigger');
  const photos = gallery.querySelectorAll('.gallery-stage img');
  const strips = gallery.querySelectorAll('.gallery-thumbs');
  const statuses = gallery.querySelectorAll('[role="status"]');
  const count = strips[0].children.length;
  let selected = 0;

  function showPhoto(index) {
    const next = (index + count) % count;
    const { gallerySrc, galleryAlt, pack } = strips[0].children[next].dataset;
    for (const photo of photos) {
      photo.src = gallerySrc;
      photo.alt = galleryAlt;
      photo.closest('.gallery-stage').classList.toggle('product-pack', pack === 'true');
    }
    for (const strip of strips) {
      strip.children[selected].setAttribute('aria-pressed', 'false');
      strip.children[next].setAttribute('aria-pressed', 'true');
    }
    selected = next;
    for (const status of statuses) status.textContent = `${selected + 1} / ${count}. ${galleryAlt}`;
  }

  trigger.addEventListener('click', () => viewer.showModal());
  viewer.addEventListener('close', () => trigger.focus({ preventScroll: true }));

  gallery.addEventListener('click', event => {
    const control = event.target.closest('[data-gallery-src], [data-gallery-step]');
    if (!control) return;
    if (control.hasAttribute('data-gallery-step')) showPhoto(selected + Number(control.dataset.galleryStep));
    else showPhoto([...control.parentElement.children].indexOf(control));
  });

  gallery.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!viewer.open && !event.target.matches('[data-gallery-src], [data-gallery-step], .gallery-zoom-trigger')) return;
    event.preventDefault();
    const forwardKey = gallery.matches(':dir(rtl)') ? 'ArrowLeft' : 'ArrowRight';
    showPhoto(selected + (event.key === forwardKey ? 1 : -1));
    if (event.target.hasAttribute('data-gallery-src')) event.target.parentElement.children[selected].focus();
  });
}

document.addEventListener('click', event => {
  const save = event.target.closest('[data-save]');
  if (save) toggleFavorite(save.dataset.save);
  const preview = event.target.closest('[data-preview]');
  if (preview) openPreview(preview.dataset.preview);
  if (event.target.matches('.quick-view, .gallery-dialog')) {
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) event.target.close();
  }
});

const budget = new URLSearchParams(location.search).get('budget');
const budgetLabels = [...document.querySelectorAll('.budget-filter [data-budget]')];
const selectedBudget = budgetLabels.find(label => label.dataset.budget === budget || label.dataset.legacyBudget === budget);
if (selectedBudget) {
  selectedBudget.parentElement.hidden = false;
  for (const label of budgetLabels) label.hidden = label !== selectedBudget;
  for (const card of document.querySelectorAll('#festive [data-price]')) card.hidden = Number(card.dataset.price) > Number(selectedBudget.dataset.budget);
}

function refresh() {
  readFavorites();
  paintFavorites();
  updateLanguageLinks();
}
window.addEventListener('pageshow', refresh);
window.addEventListener('hashchange', updateLanguageLinks);
window.addEventListener('storage', event => {
  if (!event.key || event.key.startsWith(storagePrefix)) refresh();
});
refresh();

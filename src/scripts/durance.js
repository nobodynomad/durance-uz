import { initCart } from './storefront-cart.js';
import { initCatalog } from './storefront-catalog.js';
import { formatSum } from '../storefront/pricing.mjs';

const data = JSON.parse(document.getElementById('store-data').textContent);
const items = { ...data.candles, ...data.extraOffers };
const ids = Object.keys(items);
const favorites = new Set();
const storagePrefix = 'durance:favorite:';
const dialog = document.querySelector('.quick-view');
const navigation = document.querySelector('.shop-nav');
const menuToggle = document.querySelector('.nav-toggle');
const language = document.querySelector('.language-toggle');
const hoverMenu = window.matchMedia('(width > 75rem) and (any-hover: hover)');
let menuTimer;
let hoverOpenedBranch;
const formatMoney = amount => formatSum(amount, document.documentElement.lang);
initCart(data, formatMoney);
const updateCatalog = initCatalog(data, items, favorites, updateLanguageLinks);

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
  count.textContent = favorites.size;
  count.hidden = !favorites.size;
  document.querySelector('[data-saved-link]').setAttribute('aria-label', data.favorites + (favorites.size ? ' · ' + favorites.size : ''));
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
  dialog.querySelector('[data-cart-add]').dataset.cartAdd = id;
  dialog.querySelector('[data-cart-add]').disabled = item.inStock === false;
  paintFavorites();
  dialog.showModal();
}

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
  if (menuToggle.contains(event.target)) {
    const open = menuToggle.getAttribute('aria-expanded') === 'false';
    navigation.toggleAttribute('data-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    if (!open) closeBranch();
  } else if (!navigation.contains(event.target)) closeMenu();
  const save = event.target.closest('[data-save]');
  if (save) toggleFavorite(save.dataset.save);
  const preview = event.target.closest('[data-preview]');
  if (preview) openPreview(preview.dataset.preview);
  if (event.target.matches('.quick-view, .gallery-dialog')) {
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) event.target.close();
  }
});

function closeBranch(returnFocus = false) {
  clearTimeout(menuTimer);
  hoverOpenedBranch = null;
  const branch = navigation.querySelector('details[open]');
  if (!branch) return false;
  if (returnFocus) {
    const summary = branch.querySelector('summary');
    const trigger = summary.getClientRects().length ? summary : branch.parentElement.querySelector('.nav-label');
    trigger.focus({preventScroll: true});
  }
  branch.open = false;
  return true;
}

function closeMenu() {
  closeBranch();
  navigation.removeAttribute('data-open');
  menuToggle.setAttribute('aria-expanded', 'false');
}

for (const entry of navigation.querySelectorAll('.nav-entry')) {
  entry.addEventListener('pointerenter', event => {
    if (!hoverMenu.matches || event.pointerType !== 'mouse') return;
    clearTimeout(menuTimer);
    const next = entry.querySelector('details');
    if (next?.open) return;
    const previous = navigation.querySelector('details[open]');
    function switchBranch() {
      closeBranch(previous?.querySelector('.mega-panel').contains(document.activeElement));
      if (next) {
        next.open = true;
        hoverOpenedBranch = next;
      }
    }
    // Let the pointer cross a neighbouring tab on its way into the open panel.
    if (previous) menuTimer = setTimeout(switchBranch, 120);
    else switchBranch();
  });
}
navigation.addEventListener('pointerenter', () => clearTimeout(menuTimer));
navigation.addEventListener('pointerleave', event => {
  if (!hoverMenu.matches || event.pointerType !== 'mouse') return;
  clearTimeout(menuTimer);
  menuTimer = setTimeout(() => {
    if (!navigation.querySelector('.mega-panel :focus-visible')) closeBranch(!!navigation.querySelector('.mega-panel :focus'));
  }, 120);
});
navigation.addEventListener('click', event => {
  const summary = event.target.closest('summary');
  if (!summary) return;
  clearTimeout(menuTimer);
  // A mouse click can follow the same pointer entry that just opened the panel.
  if (summary.parentElement === hoverOpenedBranch && summary.parentElement.open && event.detail && (!event.pointerType || event.pointerType === 'mouse')) {
    event.preventDefault();
  }
  hoverOpenedBranch = null;
});
const linkedBranch = navigation.querySelector('.nav-entry--linked details');
const catalogLink = linkedBranch.previousElementSibling;
linkedBranch.addEventListener('toggle', () => catalogLink.setAttribute('aria-expanded', String(linkedBranch.open)));
navigation.addEventListener('keydown', event => {
  if (event.key !== 'ArrowDown' || !event.target.matches('.nav-label, .nav-subtoggle')) return;
  const branch = event.target.closest('.nav-entry').querySelector('details');
  if (!branch) return;
  event.preventDefault();
  clearTimeout(menuTimer);
  hoverOpenedBranch = null;
  branch.open = true;
  branch.querySelector('.mega-panel :is(a, button)').focus();
});
language.addEventListener('click', closeMenu);
document.addEventListener('focusin', event => {
  if (!navigation.contains(event.target) && !menuToggle.contains(event.target)) closeMenu();
  else {
    const branch = navigation.querySelector('details[open]');
    if (branch && !branch.parentElement.contains(event.target)) closeBranch();
    if (event.target === catalogLink && hoverMenu.matches && catalogLink.matches(':focus-visible')) linkedBranch.open = true;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (closeBranch(navigation.contains(document.activeElement))) event.preventDefault();
  else if (navigation.hasAttribute('data-open')) {
    closeMenu();
    menuToggle.focus();
  }
});
window.matchMedia('(max-width: 75rem)').addEventListener('change', closeMenu);

const budget = new URLSearchParams(location.search).get('budget');
const budgetLabels = [...document.querySelectorAll('.budget-filter [data-budget]')];
const selectedBudget = budgetLabels.find(label => label.dataset.budget === budget || label.dataset.legacyBudget === budget);
if (selectedBudget) {
  selectedBudget.parentElement.hidden = false;
  for (const label of budgetLabels) label.hidden = label !== selectedBudget;
  for (const card of document.querySelectorAll('#festive [data-price]')) card.hidden = Number(card.dataset.price) > Number(selectedBudget.dataset.budget);
}

document.querySelector('.newsletter-form').addEventListener('submit', event => event.preventDefault());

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

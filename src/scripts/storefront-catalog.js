import { sumsFromPence } from '../storefront/pricing.mjs';

function normalize(text) {
  return text.toLocaleLowerCase().normalize('NFKC').replace(/[‘’ʻʼ]/g, "'").replace(/ё/g, 'е').trim();
}

function setCurrentLink(link, active, currentValue) {
  link.className = active ? 'btn btn--sm btn--primary' : 'link';
  if (active) link.setAttribute('aria-current', currentValue);
  else link.removeAttribute('aria-current');
}

export function initCatalog(data, items, favorites, updateLanguageLinks) {
  const catalog = document.querySelector('[data-catalog]');
  if (!catalog) return;
  const form = catalog.querySelector('.catalog-controls');
  const fields = form.elements;
  const sort = catalog.querySelector('[name="sort"]');
  const grid = catalog.querySelector('.catalog-grid');
  const pageSize = Number(catalog.dataset.pageSize);
  const details = catalog.querySelector('.catalog-filters');
  const empty = catalog.querySelector('.empty-state');
  const initialURL = new URL(location.href);
  const params = initialURL.searchParams;
  params.delete('show');
  // Bookmarks made before local pricing used UK pounds in min_price and max_price.
  for (const bound of ['min', 'max']) {
    const oldKey = bound + '_price';
    const key = bound + '_uzs';
    if (!params.has(oldKey)) continue;
    const pounds = priceLimit(params.get(oldKey), null);
    if (pounds !== null && !params.has(key)) params.set(key, sumsFromPence(Math.round(pounds * 100)));
    params.delete(oldKey);
  }
  if (initialURL.search !== location.search) history.replaceState(null, '', initialURL);
  const savedOnly = params.get('saved') === '1';
  const offerCards = savedOnly ? [...catalog.querySelector('#saved-offers').content.children] : [];
  grid.append(...offerCards);
  const original = [...grid.children];
  const ids = new Map(original.map(card => [card.dataset.card, card]));
  let ordered = original;
  let order = 'default';

  function withParams(changes) {
    const url = new URL(location.href);
    url.searchParams.delete('page');
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    return url;
  }

  function apply(changes) {
    history.replaceState(null, '', withParams(changes));
    updateLanguageLinks();
    showResults();
  }

  function showResults(pricesChanged = false) {
    const query = new URLSearchParams(location.search);
    const needle = normalize(query.get('q') || '');
    const family = Object.hasOwn(data.family, query.get('family')) ? query.get('family') : '';
    const type = Object.hasOwn(data.collections, query.get('type')) ? query.get('type') : 'all';
    const min = priceLimit(query.get('min_uzs'), 0);
    const max = priceLimit(query.get('max_uzs'), Infinity);
    if (order !== sort.value || (pricesChanged && ['price', 'price-desc'].includes(order))) {
      order = sort.value;
      if (Object.hasOwn(data.catalog.orders, order)) {
        ordered = [...data.catalog.orders[order].map(id => ids.get(id)), ...offerCards];
      } else {
        ordered = [...original];
        if (order === 'price' || order === 'price-desc') {
          const direction = order === 'price' ? 1 : -1;
          ordered.sort((a,b) => direction * (items[a.dataset.card].price - items[b.dataset.card].price));
        }
      }
      grid.append(...ordered);
    }
    const matches = ordered.filter(card => {
      const id = card.dataset.card;
      const item = items[id];
      const [name] = data.products[id] ?? data.cartProducts[id];
      return (!savedOnly || favorites.has(id)) && (!family || item.family === family)
        && (type === 'all' || type === item.collection || (type === 'christmas' && item.christmas))
        && item.price >= min && item.price <= max && (query.get('stock') !== '1' || item.inStock !== false)
        && [name, data.otherNames[id], id].some(term => normalize(term).includes(needle));
    });
    const pages = Math.ceil(matches.length / pageSize);
    const page = Math.min(positiveNumber(query.get('page')), pages || 1);
    const first = (page - 1) * pageSize;
    const last = Math.min(matches.length, first + pageSize);
    const visible = new Set(matches.slice(first, last));
    for (const card of original) card.hidden = !visible.has(card);
    catalog.querySelector('output').textContent = matches.length
      ? data.catalog.range.replace('{start}', first + 1).replace('{end}', last).replace('{total}', matches.length)
      : data.countLabel + ' · 0';
    for (const link of catalog.querySelectorAll('[data-collection]')) {
      setCurrentLink(link, link.dataset.collection === type, 'true');
      const url = withParams({type: link.dataset.collection === 'all' ? '' : link.dataset.collection});
      url.hash = '';
      link.href = url.href;
    }
    catalog.querySelector('.catalog-pagination').hidden = pages <= 1;
    for (const link of catalog.querySelectorAll('[data-page]')) {
      const n = Number(link.dataset.page);
      link.hidden = n > pages;
      setCurrentLink(link, page === n, 'page');
      const url = withParams({page: n === 1 ? '' : n});
      url.hash = 'catalog-results';
      link.href = url.href;
    }
    empty.hidden = matches.length > 0;
    if (!matches.length) {
      const noFavorites = savedOnly && !favorites.size;
      empty.querySelector('[data-empty-title]').textContent = noFavorites ? data.savedEmpty : data.empty;
      empty.querySelector('[data-empty-help]').textContent = noFavorites ? data.savedHint : data.emptyHint;
      const reset = empty.querySelector('[data-reset]');
      reset.textContent = noFavorites ? data.allCandles : data.reset;
      reset.href = savedOnly && !noFavorites ? 'candles.html?saved=1' : 'candles.html';
    }
  }

  function priceLimit(value, fallback) {
    const n = Number(value);
    return value?.trim() && Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function positiveNumber(value) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : 1;
  }

  function validateRange() {
    const reversed = fields.max_uzs.valueAsNumber < fields.min_uzs.valueAsNumber;
    fields.max_uzs.setCustomValidity(reversed ? data.catalog.priceRangeError : '');
  }

  fields.q.value = params.get('q') || '';
  fields.family.value = Object.hasOwn(data.family, params.get('family')) ? params.get('family') : '';
  fields.min_uzs.value = params.get('min_uzs') || '';
  fields.max_uzs.value = params.get('max_uzs') || '';
  fields.stock.checked = params.get('stock') === '1';
  sort.value = [...sort.options].some(option => option.value === params.get('sort')) ? params.get('sort') : 'default';
  sort.dispatchEvent(new Event('morph:select-sync'));
  validateRange();
  if (savedOnly) {
    catalog.querySelector('[data-catalog-title]').textContent = data.savedTitle;
    catalog.querySelector('[data-catalog-intro]').textContent = data.savedIntro;
    catalog.querySelector('.crumbs [aria-current]').textContent = data.favorites;
    catalog.querySelector('#catalog-results').setAttribute('aria-label', data.favorites);
    catalog.querySelector('[data-collection="all"]').textContent = data.catalog.allProducts;
    catalog.querySelector('[data-collection="christmas"]').textContent = data.offerCollections.christmas;
    catalog.querySelector('[data-filter-reset]').href = 'candles.html?saved=1';
    for (const block of catalog.querySelectorAll('[data-browse-only]')) block.hidden = true;
    document.querySelector('#shop-menu a[aria-current]')?.removeAttribute('aria-current');
    document.title = data.savedTitle + ' · ' + data.shopTitle;
  }
  const wide = window.matchMedia('(min-width: 64rem)');
  details.open = wide.matches || location.hash === '#search';
  wide.addEventListener('change', () => { details.open = wide.matches; });
  if (location.hash === '#search') fields.q.focus({preventScroll: true});
  fields.q.addEventListener('input', () => apply({q: fields.q.value.trim()}));
  form.addEventListener('input', validateRange);
  form.addEventListener('submit', event => {
    event.preventDefault();
    apply({ q: fields.q.value.trim(), family: fields.family.value, min_uzs: fields.min_uzs.value,
      max_uzs: fields.max_uzs.value, stock: fields.stock.checked ? '1' : '' });
    if (!wide.matches) {
      details.open = false;
      catalog.querySelector('#catalog-results').focus();
    }
  });
  sort.addEventListener('change', () => apply({sort: sort.value === 'default' ? '' : sort.value}));
  return showResults;
}

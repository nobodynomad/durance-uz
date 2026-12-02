import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { candles, catalogOrders, copy } from './content.mjs';
import { edition, holidayIds, offers } from './edition.mjs';
import { formatSum } from './pricing.mjs';
import { renderHome } from './home.mjs';
import { renderCatalog } from './catalog.mjs';
import { renderCotton, renderJasmine } from './product.mjs';
import { renderHeader, renderServices, renderFooter, renderCart } from './shell.mjs';

const productFiles = { jasmine: 'jasmine.html', cotton: 'cotton.html' };
const files = { home: 'index.html', catalog: 'candles.html', ...productFiles };
const renderers = { home: renderHome, catalog: renderCatalog, jasmine: renderJasmine, cotton: renderCotton };
const extraOffers = Object.fromEntries(Object.entries(offers)
  .filter(([id]) => !Object.hasOwn(candles, id))
  .map(([id, item]) => [id, { ...item, collection: holidayIds.includes(id) ? 'christmas' : 'daily' }]));

function renderPage(locale, page) {
  const t = copy[locale];
  const e = edition[locale];
  const root = locale === 'ru' ? '../' : '../../';
  const photo = root + 'assets/images/durance/';
  const sprite = root + 'assets/images/sprite.svg#icon-';
  const other = (locale === 'ru' ? 'uz/' : '../') + files[page];
  const title = { home: t.shopTitle, catalog: t.catalogTitle, jasmine: t.productTitle, cotton: t.cotton.title }[page];
  const description = { home: e.hero[2], catalog: t.catalogBody, jasmine: t.pdpBody, cotton: t.cotton.description }[page];
  const formatMoney = amount => formatSum(amount, t.lang);
  const sizeLabel = id => candles[id].grams ? `${candles[id].grams} ${locale === 'ru' ? 'г' : 'g'}` : t.mass;

  function icon(name, classes = '', regular = true) {
    return `<svg class="icon ${classes}" aria-hidden="true" focusable="false" width="20" height="20"><use href="${sprite}${name}${regular ? '-regular' : ''}"></use></svg>`;
  }

  function photoTag(file, alt = '') {
    return `<img src="${photo}${file}.webp" alt="${alt}" width="800" height="800" loading="lazy" decoding="async">`;
  }

  function brand(link = true) {
    const logo = `<img src="${photo}wordmark.webp" width="600" height="101" alt="Durance Provence France">`;
    return link ? `<a href="index.html" class="shop-brand" aria-label="Durance · ${t.home}">${logo}</a>` : `<span class="shop-brand">${logo}</span>`;
  }

  function languages() {
    return ['ru', 'uz'].map(key => {
      const active = key === locale;
      const attrs = active ? 'aria-current="true"' : 'data-language-link';
      const label = key === 'ru' ? 'Русский' : 'O‘zbekcha';
      return `<a class="language-option link link--subtle" href="${active ? files[page] : other}" lang="${copy[key].lang}" hreflang="${copy[key].lang}" aria-label="${label}" ${attrs}>${label}${active ? icon('checkmark','icon--sm') : ''}</a>`;
    }).join('');
  }

  function breadcrumbs(items) {
    return `<nav class="crumbs text-caption" aria-label="${t.crumbs}"><ol><li><a class="shop-link" href="index.html">${t.home}</a></li>${items.map(([label, url]) =>
      `<li>${icon('chevron-right', 'icon--xs')}${url ? `<a class="shop-link" href="${url}">${label}</a>` : `<span aria-current="page">${label}</span>`}</li>`
    ).join('')}</ol></nav>`;
  }

  function saveButton(id, compact = false) {
    const classes = compact ? 'btn btn--ghost btn--icon tile-save' : 'btn save-action';
    const [name] = t.products[id] ?? e.products[id];
    return `<button type="button" class="${classes}" data-save="${id}" aria-pressed="false" aria-label="${t.add} · ${name}">
      ${icon('heart')}${compact ? '' : `<span data-save-label>${t.add}</span>`}
    </button>`;
  }

  function cardMedia(id, name, { previous, inStock = true }, showSpecial = true) {
    return `<div class="product-media product-pack">${photoTag(id, name)}
      ${showSpecial && previous ? `<span class="offer-tag text-caption">${e.special}</span>` : ''}
      ${inStock ? `<button type="button" class="btn btn--primary btn--icon tile-cart" data-cart-add="${id}" aria-label="${e.basketAdd} · ${name}" aria-haspopup="dialog" aria-controls="shop-cart">${icon('cart')}</button>` : ''}
    </div>`;
  }

  function purchaseDetails({ price, previous, points, rewardValue, inStock = true }) {
    return `<div class="offer-facts stack"><p class="offer-price text-label">${formatMoney(price)}${previous ? ` <del>${formatMoney(previous)}</del>` : ''}</p>
      <p class="offer-bonus text-caption">${icon('star', 'icon--xs')}${e.bonus} · ${points} (${formatMoney(rewardValue)})</p>
      ${inStock ? '' : `<span class="text-label">${t.catalog.soldOut}</span>`}</div>`;
  }

  function card(id, variant = 'related') {
    const listing = variant !== 'related';
    const offer = variant === 'offer';
    const item = offer ? offers[id] : candles[id];
    const [name] = offer ? e.products[id] : t.products[id];
    const category = listing ? t.catalog.collections[item.christmas ? 'christmas' : item.collection] : t.family[item.family];
    const caption = offer ? e.products[id][1] : `${category} · ${sizeLabel(id)}`;
    const offerAttrs = offer ? ` id="offer-${id}" data-offer="${id}" data-price="${item.price}"` : '';
    const target = productFiles[id]
      ? `<a class="product-target" href="${productFiles[id]}">${name}</a>`
      : `<button class="product-target" type="button" data-preview="${id}" aria-haspopup="dialog">${name}</button>`;
    return `<article class="product-card" data-card="${id}"${offerAttrs}>
      ${cardMedia(id, name, item, listing)}
      ${saveButton(id, true)}
      <div class="product-caption stack">${listing ? `<p class="text-caption">${caption}</p>` : ''}
        <h3 class="text-label">${target}</h3>
        ${listing ? '' : `<p class="text-label">${caption}</p>`}
      </div>
      ${listing ? purchaseDetails(item) : ''}
    </article>`;
  }

  function addToCart(id) {
    return `<button class="btn btn--primary buy-action" type="button" data-cart-add="${id}">${icon('cart','icon--sm')}${e.basketAdd}</button>`;
  }

  function quickView() {
    return `<dialog class="quick-view" aria-labelledby="preview-title">
      <form method="dialog"><button class="btn btn--icon btn--ghost preview-close" aria-label="${t.close}" autofocus>${icon('dismiss')}</button></form>
      <div class="preview-content"><div class="preview-photo"><img data-preview-photo width="600" height="600" alt=""></div>
        <div class="preview-copy"><p class="eyebrow" data-preview-collection></p><h2 id="preview-title"></h2><p class="text-label" data-preview-meta></p>
          <p data-preview-description></p><p class="text-label" data-preview-price></p>${addToCart('fig')}${saveButton('fig')}</div>
      </div></dialog>`;
  }

  const otherLocale = locale === 'ru' ? 'uz' : 'ru';
  const otherNames = Object.fromEntries(Object.entries({ ...edition[otherLocale].products, ...copy[otherLocale].products }).map(([id, [name]]) => [id, name]));
  const shell = { t, e, locale, page, photo, photoTag, icon, brand, languages, breadcrumbs, card, extraOfferIds: Object.keys(extraOffers), addToCart, saveButton, formatMoney };
  const cartProducts = Object.fromEntries([
    ...Object.entries(t.products).map(([id, [name]]) => [id, [name, sizeLabel(id), candles[id].price]]),
    ...Object.entries(e.products).map(([id, [name, size]]) => [id, [name, size, offers[id].price]])
  ]);
  const data = { cartProducts, cart: e.cart, products: t.products, candles, extraOffers, offerCollections: { christmas: e.ribbonLink, daily: e.daily[1] }, bonus: e.bonus, collections: t.catalog.collections, otherNames, sceneAlts: t.sceneAlts, family: t.family, photo, add: t.add, added: t.added, remove: t.remove,
    catalog: page === 'catalog' ? { orders: catalogOrders, range: t.catalog.range, priceRangeError: t.catalog.priceRangeError, allProducts: t.allProducts } : undefined,
    favorites: t.favorites, countLabel: t.countLabel, shopTitle: t.shopTitle, savedTitle: t.savedTitle, savedIntro: t.savedIntro, empty: t.empty,
    emptyHint: t.emptyHint, savedEmpty: t.savedEmpty, savedHint: t.savedHint, allCandles: t.allCandles, reset: t.reset };
  return `<!doctype html>
<html lang="${t.lang}" data-theme="custom">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${description}">
  <link rel="icon" type="image/png" sizes="32x32" href="${photo}favicon.png">
  <title>${page === 'home' ? title : title + ' · ' + t.shopTitle}</title>
  <link rel="alternate" hreflang="ru" href="${locale === 'ru' ? files[page] : other}">
  <link rel="alternate" hreflang="uz-Latn" href="${locale === 'uz' ? files[page] : other}">
  <link rel="stylesheet" href="${root}assets/styles/main.css">
  <link rel="stylesheet" href="${root}theme.css" id="project-theme">
  <link rel="stylesheet" href="${root}assets/styles/durance.css">
  <script src="${root}assets/scripts/main.js" defer></script>
  <script src="${root}studio.js" defer></script>
  <script src="${root}assets/scripts/durance.js" defer></script>
</head>
<body class="storefront">
  ${renderHeader(shell)}
  <main id="main">${renderers[page](shell)}</main>
  ${renderServices(shell)}
  ${renderFooter(shell)}
  ${renderCart(shell)}
  ${quickView()}
  <script id="store-data" type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
</body>
</html>
`;
}

export async function buildStorefront(root) {
  for (const locale of Object.keys(copy)) {
    const dir = path.join(root, 'durance', locale === 'ru' ? '' : locale);
    await mkdir(dir, { recursive: true });
    for (const [page, file] of Object.entries(files)) {
      await writeFile(path.join(dir, file), renderPage(locale, page));
    }
  }
}

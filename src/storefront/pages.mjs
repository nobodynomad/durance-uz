import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { candles, catalogOrders, copy } from './content.mjs';
import { edition, holidayIds, offers } from './edition.mjs';
import { formatSum } from './pricing.mjs';
import { renderHome } from './home.mjs';
import { renderCatalog } from './catalog.mjs';
import { renderCotton, renderJasmine } from './product.mjs';
import { renderHeader, renderServices, renderFooter } from './shell.mjs';
import { cartDrawerTrigger, renderCartDrawer } from './cart-drawer.mjs';

import { isPaymentPage, orderPages, renderAuthDrawer, renderCheckoutDialog, renderOrderPage, renderPaymentDialog } from './order-pages.mjs';

const productFiles = { jasmine: 'jasmine.html', cotton: 'cotton.html' };
const files = { home: 'index.html', catalog: 'candles.html', ...productFiles,
  ...Object.fromEntries(Object.keys(orderPages).map(page => [page, `order/${page}.html`])) };
const renderers = { home: renderHome, catalog: renderCatalog, jasmine: renderJasmine, cotton: renderCotton };
const extraOffers = Object.fromEntries(Object.entries(offers)
  .filter(([id]) => !Object.hasOwn(candles, id))
  .map(([id, item]) => [id, { ...item, collection: holidayIds.includes(id) ? 'christmas' : 'daily' }]));

function renderPage(locale, page) {
  const t = copy[locale];
  const e = edition[locale];
  const nested = Object.hasOwn(orderPages, page);
  const paymentPage = isPaymentPage(page);
  const fullScreen = page === 'checkout' || paymentPage;
  const shop = nested ? '../' : '';
  const root = shop + (locale === 'ru' ? '../' : '../../');
  const photo = root + 'assets/images/durance/';
  const sprite = root + 'assets/images/sprite.svg#icon-';
  const other = shop + (locale === 'ru' ? 'uz/' : '../') + files[page];
  const title = nested ? orderPages[page][locale === 'ru' ? 0 : 1] : { home: t.shopTitle, catalog: t.catalogTitle, jasmine: t.productTitle, cotton: t.cotton.title }[page];
  const description = nested ? title : { home: e.hero[2], catalog: t.catalogBody, jasmine: t.pdpBody, cotton: t.cotton.description }[page];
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
    return link ? `<a href="${shop}index.html" class="shop-brand" aria-label="Durance · ${t.home}">${logo}</a>` : `<span class="shop-brand">${logo}</span>`;
  }

  function languages() {
    return (page === 'operator' ? ['ru'] : ['ru', 'uz']).map(key => {
      const active = key === locale;
      const attrs = active ? 'aria-current="true"' : 'data-language-link';
      const label = key === 'ru' ? 'Русский' : 'O‘zbekcha';
      return `<a class="language-option link link--subtle" href="${active ? shop + files[page] : other}" lang="${copy[key].lang}" hreflang="${copy[key].lang}" aria-label="${label}" ${attrs}>${label}${active ? icon('checkmark','icon--sm') : ''}</a>`;
    }).join('');
  }

  function breadcrumbs(items) {
    return `<nav class="crumbs text-caption" aria-label="${t.crumbs}"><ol><li><a class="shop-link" href="${shop}index.html">${t.home}</a></li>${items.map(([label, url]) =>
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
      ${inStock ? addToCart(id, { tileLabel: name }) : ''}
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

  function addToCart(id, { tileLabel, quantity = false } = {}) {
    const classes = 'buy-action' + (quantity ? ' btn--lg' : '');
    const mark = icon('cart', tileLabel ? '' : 'icon--sm');
    const added = tileLabel
      ? `<span class="bag-step" data-cart-stepper="${id}" role="group" aria-label="${t.product.quantity} · ${tileLabel}" hidden>
        <button type="button" class="btn btn--ghost btn--icon" data-cart-step="minus" aria-label="${e.minus}">${icon('subtract', 'icon--sm')}</button>
        <span class="text-numeric" data-cart-quantity aria-live="polite" aria-atomic="true"></span>
        <button type="button" class="btn btn--ghost btn--icon" data-cart-step="plus" aria-label="${e.plus}">${icon('add', 'icon--sm')}</button>
      </span>`
      : `<button type="button" class="btn btn--primary ${classes}" data-cart-go ${cartDrawerTrigger} hidden>${mark}${e.basketOpen}</button>`;
    return `<span class="cart-action${tileLabel ? ' tile-cart' : ''}">
      <button class="btn btn--primary ${tileLabel ? 'btn--icon' : classes}" type="${quantity ? 'submit' : 'button'}" data-cart-add="${id}"${tileLabel ? ` aria-label="${e.basketAdd} · ${tileLabel}"` : ''}>${mark}${tileLabel ? '' : `<span data-cart-label>${e.basketAdd}</span>`}</button>
      ${added}
      <span class="cart-feedback" data-error-box role="status"></span></span>`;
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
  const shell = { shop, t, e, locale, page, photo, photoTag, icon, brand, languages, breadcrumbs, card, extraOfferIds: Object.keys(extraOffers), addToCart, saveButton, formatMoney };
  const cartProducts = Object.fromEntries([
    ...Object.entries(t.products).map(([id, [name]]) => [id, [name, sizeLabel(id), candles[id].price]]),
    ...Object.entries(e.products).map(([id, [name, size]]) => [id, [name, size, offers[id].price]])
  ]);
  const data = { shop, cartProducts, cart: e.cart, basketAdd: e.basketAdd, products: t.products, candles, extraOffers, offerCollections: { christmas: e.ribbonLink, daily: e.daily[1] }, bonus: e.bonus, collections: t.catalog.collections, otherNames, sceneAlts: t.sceneAlts, family: t.family, photo, add: t.add, added: t.added, remove: t.remove,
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
  <link rel="alternate" hreflang="ru" href="${locale === 'ru' ? shop + files[page] : other}">
  ${page === 'operator' ? '' : `<link rel="alternate" hreflang="uz-Latn" href="${locale === 'uz' ? shop + files[page] : other}">`}
  <link rel="stylesheet" href="${root}assets/styles/main.css">
  <link rel="stylesheet" href="${root}theme.css" id="project-theme">
  <link rel="stylesheet" href="${root}assets/styles/durance.css">
  <script src="${root}assets/scripts/main.js" defer></script>
  <script src="${root}studio.js" defer></script>
  <script src="${root}assets/scripts/durance.js" defer></script>
</head>
<body class="storefront${page === 'operator' ? ' staff-page' : ''}">
  ${fullScreen ? '' : `${renderHeader(shell)}
  <main id="main">${nested ? renderOrderPage(shell) : renderers[page](shell)}</main>
  ${['account', 'terms'].includes(page) ? '' : renderServices(shell)}
  ${renderFooter(shell)}`}
  ${paymentPage ? renderPaymentDialog(shell) : ''}
  ${renderCheckoutDialog(shell)}
  ${quickView()}
  ${renderCartDrawer(shell)}
  ${page === 'checkout' || page === 'operator' ? '' : renderAuthDrawer(shell)}
  <div class="cart-toast" data-cart-toast popover="manual" role="status" hidden>
    <span class="cart-toast__photo product-pack"><img data-cart-toast-photo width="64" height="64" alt=""></span>
    <div class="cart-toast__details">
      <span class="cart-toast__status">${icon('cart', 'icon--xs')}${e.basketAdded}</span>
      <strong class="cart-toast__product" data-cart-toast-product></strong>
      <small class="cart-toast__size" data-cart-toast-size></small>
    </div>
  </div>
  <script id="store-data" type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
</body>
</html>
`;
}

export async function buildStorefront(root) {
  for (const locale of Object.keys(copy)) {
    const dir = path.join(root, 'durance', locale === 'ru' ? '' : locale);
    await mkdir(path.join(dir, 'order'), { recursive: true });
    await rm(path.join(dir, 'order', 'mail.html'), { force: true });
    const cartUrl = '../candles.html?cart=open';
    const { cart } = edition[locale];
    await writeFile(path.join(dir, 'order', 'cart.html'), `<!doctype html>
<html lang="${copy[locale].lang}">
<head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${cartUrl}"><title>${cart} · Durance</title></head>
<body><a href="${cartUrl}">${cart}</a></body>
</html>
`);
    const accountLabel = orderPages.account[locale === 'ru' ? 0 : 1];
    await writeFile(path.join(dir, 'order', 'detail.html'), `<!doctype html>
<html lang="${copy[locale].lang}">
<head><meta charset="utf-8"><title>${accountLabel} · Durance</title>
<script>location.replace('account.html' + location.search + location.hash);</script></head>
<body><a href="account.html">${accountLabel}</a></body>
</html>
`);
    for (const [page, file] of Object.entries(files)) {
      if (page === 'operator' && locale !== 'ru') continue;
      await writeFile(path.join(dir, file), renderPage(locale, page));
    }
  }

  const inventory = Object.entries({ ...offers, ...candles }).map(([id, item]) => {
    const labels = Object.fromEntries(Object.keys(copy).map(locale => {
      const t = copy[locale];
      const size = item.grams ? `${item.grams} ${locale === 'ru' ? 'г' : 'g'}` : t.mass;
      return [locale, edition[locale].products[id] ?? [t.products[id][0], size]];
    }));
    return { id, sku: item.sku ?? `DUR-${id.toUpperCase()}`, labels, price: item.price, stock: item.inStock === false ? 0 : 12 };
  });
  await writeFile(path.join(root, 'durance', 'inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
}

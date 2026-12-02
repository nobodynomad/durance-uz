import { candles } from './content.mjs';
import { renderJournal } from './home.mjs';

function galleryArrows({ t, icon }, photoId) {
  return `<button type="button" class="btn btn--icon gallery-arrow" data-gallery-step="-1" aria-controls="${photoId}" aria-label="${t.product.previousPhoto}">${icon('chevron-left')}</button>
        <button type="button" class="btn btn--icon gallery-arrow" data-gallery-step="1" aria-controls="${photoId}" aria-label="${t.product.nextPhoto}">${icon('chevron-right')}</button>`;
}

function renderGallery(shell, shots, controls = '') {
  const { t, photo, photoTag, icon } = shell;
  const [cover, , alt] = shots[0];
  const thumbnails = photoId => `<div class="gallery-thumbs">${shots.map(([key, label, description], i) =>
    `<button type="button" data-gallery-src="${photo}${key}.webp" data-gallery-alt="${description}" data-pack="${i === 0}" aria-controls="${photoId}" aria-label="${label}" aria-pressed="${i === 0}">${photoTag(key, '')}</button>`).join('')}</div>
      <span class="sr-only" role="status"></span>`;
  return `<section class="shop-gallery" aria-label="${t.gallery}">
      <div class="gallery-stage product-pack">
        <button type="button" class="gallery-zoom-trigger" aria-haspopup="dialog" aria-controls="gallery-dialog" aria-label="${t.zoomPhoto}" aria-describedby="product-photo">
          <img id="product-photo" src="${photo}${cover}.webp" alt="${alt}" width="960" height="960" fetchpriority="high"></button>
        ${controls}</div>
      ${thumbnails('product-photo')}
      <dialog id="gallery-dialog" class="gallery-dialog" aria-label="${t.gallery}">
        <div class="gallery-stage product-pack">
          <img id="zoom-photo" src="${photo}${cover}.webp" alt="${alt}" width="960" height="960" loading="lazy">
          <form method="dialog"><button type="submit" class="btn btn--icon btn--ghost preview-close" aria-label="${t.close}" autofocus>${icon('dismiss')}</button></form>
          ${galleryArrows(shell, 'zoom-photo')}</div>
        ${thumbnails('zoom-photo')}
      </dialog>
    </section>`;
}

function attributes(rows, classes = 'product-attributes text-label') {
  return `<dl class="${classes}">${rows.map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function renderAccordion(panels, icon, heading) {
  return `<div class="accordion" data-accordion-type="multiple">${panels.map(([label, content], i) =>
    `<div class="accordion__item"><${heading}><button type="button" class="accordion__item-trigger" aria-expanded="${i === 0}">
            ${label}${icon('chevron-right','accordion__item-icon icon--sm')}</button></${heading}>
            <div class="accordion__item-content"${i ? ' hidden' : ''}>${content}</div></div>`).join('')}</div>`;
}

function relatedCandles({ t, icon, card }, heading, ids) {
  return `<section class="wrapper shop-wrap shop-section product-related" aria-labelledby="selection-title">
      <div class="section-heading"><h2 id="selection-title">${heading}</h2>
        <a class="text-link" href="candles.html">${t.allCandles}${icon('arrow-right', 'icon--sm')}</a></div>
      <div class="grid product-grid">${ids.map(id => card(id)).join('')}</div>
    </section>`;
}

// Product reference: https://durance-uk.com/product/perfumed-candle-180g-cotton-flower/
export function renderCotton(shell) {
  const { t, breadcrumbs, icon, addToCart, saveButton, formatMoney } = shell;
  const c = t.cotton;
  const item = candles.cotton;
  const name = t.products.cotton[0];
  const gallery = [
    ['cotton', t.packView, c.packAlt], ['cotton-scene', t.sceneView, t.sceneAlts.cotton], ['workshop', c.making, t.houseAlt]
  ];
  const panels = [
    [t.notes, attributes(c.scentNotes, 'scent-notes')],
    [c.making, `<p>${t.madeText} ${t.product.sku} ${item.sku}.</p>`], [t.care, `<p>${t.careText}</p>`]
  ];

  return `<div class="wrapper shop-wrap product-page product-page--compact">
    ${breadcrumbs([[t.candles, 'candles.html'], [name]])}
    <div class="product-layout">${renderGallery(shell, gallery)}
      <section class="product-info" aria-labelledby="product-name"><p class="eyebrow">${t.collection}</p><h1 id="product-name">${name}</h1>
        <p class="product-kind text-label">${t.candle} · ${t.mass}</p><p class="product-description">${c.description}</p>
        <div class="product-facts text-label"><span>${icon('leaf-one', 'icon--sm')}${t.family[item.family]}</span><span>${icon('clock', 'icon--sm')}${c.duration}</span></div>
        <div class="product-action"><p class="text-label">${formatMoney(item.price)}</p>${addToCart('cotton')}${saveButton('cotton')}</div>
        ${renderAccordion(panels, icon, 'h2')}
      </section></div></div>
    ${relatedCandles(shell, c.related, ['fig', 'jasmine', 'lavender'])}`;
}

// Product reference: https://durance-uk.com/product/perfumed-candle-180g-jasmine/
export function renderJasmine(shell) {
  const { t, e, photoTag, icon, breadcrumbs, saveButton, formatMoney } = shell;
  const p = t.product;
  const item = candles.jasmine;
  const name = t.products.jasmine[0];
  const gallery = [
    ['jasmine', t.packView, t.packAlt], ['jasmine-scene', t.sceneView, t.sceneAlt],
    ['jasmine-detail', p.detailView, p.detailAlt], ['jasmine-flower', p.flowerView, p.flowerAlt],
    ['workshop', t.houseTitle, t.houseAlt]
  ];
  const galleryControls = `${saveButton('jasmine', true)}${galleryArrows(shell, 'product-photo')}`;

  const panels = [
    [p.description, `<p>${p.story}</p>`], [t.notes, attributes(t.scentNotes)],
    [t.making, `<p>${t.madeText}</p>`], [t.care, `<p>${t.careText}</p>`],
    [p.specs, attributes([[p.sku, item.sku], [p.weight, t.mass], [t.catalog.collection, t.collection],
      [p.origin, t.place], [e.bonus, `${item.points} (${formatMoney(item.rewardValue)})`]])]
  ];

  return `<div class="wrapper shop-wrap product-page">
    ${breadcrumbs([[t.candles, 'candles.html'], [name]])}
    <div class="product-layout">${renderGallery(shell, gallery, galleryControls)}
    <section class="product-info" aria-labelledby="product-name">
      <p class="eyebrow">${t.collection}</p><h1 id="product-name">${name}</h1>
      <p class="product-kind text-label">${t.candle} · ${t.mass}</p>
      <p class="product-description">${t.pdpBody}</p>
      <p class="product-pricing"><strong class="text-metric">${formatMoney(item.price)}</strong></p>
      ${attributes([[p.profile, p.character], [t.filter, t.family[item.family]], [p.burn, t.duration]])}
      <form class="product-purchase" data-cart-product="jasmine" data-quantity-error="${p.quantityError}" data-quantity-limit="${p.quantityLimit}">
        <label class="text-label" for="product-quantity">${p.quantity}</label><div class="purchase-controls">
          <div class="input-text quantity-control">
            <button type="button" class="btn btn--ghost btn--icon" name="decrease" aria-label="${e.minus}" aria-controls="product-quantity" disabled>${icon('subtract', 'icon--sm')}</button>
            <input id="product-quantity" class="input-text__input text-numeric" type="number" inputmode="numeric" name="quantity" min="1" max="${Number.MAX_SAFE_INTEGER}" step="1" value="1" required>
            <button type="button" class="btn btn--ghost btn--icon" name="increase" aria-label="${e.plus}" aria-controls="product-quantity">${icon('add', 'icon--sm')}</button>
          </div><button type="submit" class="btn btn--primary btn--lg buy-action">${icon('cart', 'icon--sm')}${e.basketAdd}</button>
        </div></form>
      <p class="product-sku text-caption">${p.sku} ${item.sku}</p>
    </section></div>
    <div class="product-editorial">
      <section class="product-family" aria-labelledby="floral-title">
        ${photoTag('jasmine-flower', '')}<div class="family-copy"><p class="eyebrow">${t.filter}</p>
          <h2 id="floral-title">${p.discovery}</h2><p class="section-description">${p.discoveryText}</p>
          <a class="text-link" href="candles.html?family=${item.family}">${p.explore}${icon('arrow-right', 'icon--sm')}</a>
        </div>
      </section>
      <section class="product-details" aria-labelledby="product-details-title"><h2 id="product-details-title">${p.about}</h2>
        ${renderAccordion(panels, icon, 'h3')}
      </section>
    </div></div>
    ${relatedCandles(shell, t.related, ['rose', 'orange-flower', 'relaxing-candle'])}
    ${renderJournal(shell)}`;
}

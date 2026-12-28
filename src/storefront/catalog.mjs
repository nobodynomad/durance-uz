import { candles } from './content.mjs';

export function renderCatalog({ t, icon, breadcrumbs, card, extraOfferIds }) {
  const c = t.catalog;
  const ids = Object.keys(candles);
  const pageSize = 12;
  const discoveries = ['index.html#festive', 'index.html#collections', 'index.html#gift-guide'];
  const families = { '': t.all, ...t.family };

  function priceField(name, label, placeholder) {
    return `<label class="price-field"><span class="text-caption">${label}</span><span class="input-text">
      <input class="input-text__input" type="number" inputmode="numeric" min="0" step="1" name="${name}" placeholder="${placeholder}"></span></label>`;
  }

  return `<div class="wrapper shop-wrap catalog-section" data-catalog data-page-size="${pageSize}">
    ${breadcrumbs([[t.candles]])}
    <header class="catalog-intro"><h1 data-catalog-title>${t.catalogTitle}</h1>
      <p class="section-description" data-catalog-intro>${t.catalogBody}</p>
      <nav class="candle-collections text-label" aria-label="${c.collection}">${Object.entries(c.collections).map(([id, name]) =>
        `<a class="${id === 'all' ? 'btn btn--sm btn--primary' : 'link'}" href="candles.html${id === 'all' ? '' : '?type=' + id}" data-collection="${id}"${id === 'all' ? ' aria-current="true"' : ''}>${name}</a>`).join('')}</nav>
    </header>
    <div class="catalog-layout">
      <aside class="catalog-sidebar"><details class="catalog-filters" open>
        <summary class="text-label">${icon('filter','icon--sm')}${c.filters}${icon('chevron-down','icon--sm')}</summary>
        <form action="candles.html" method="get" class="catalog-controls">
          <label class="catalog-search"><span class="text-label">${t.find}</span><span class="input-text">
            ${icon('search','input-text__icon icon--sm')}<input class="input-text__input" id="search" type="search" name="q" placeholder="${t.placeholder}" autocomplete="off"></span></label>
          <fieldset><legend class="text-label">${t.filter}</legend>${Object.entries(families).map(([key, name]) =>
            `<label class="radio"><input class="radio__input" type="radio" name="family" value="${key}"${key ? '' : ' checked'}><span class="radio__box"></span><span class="radio__label">${name}</span></label>`).join('')}</fieldset>
          <fieldset><legend class="text-label">${c.price}</legend><div class="catalog-prices">
            ${priceField('min_uzs',c.from,'0')}${priceField('max_uzs',c.to,c.any)}</div></fieldset>
          <fieldset><legend class="text-label">${c.stock}</legend><label class="checkbox"><input type="checkbox" class="checkbox__input" name="stock" value="1">
            <span class="checkbox__box">${icon('checkmark','checkbox__icon')}</span><span class="checkbox__label">${c.inStock}</span></label></fieldset>
          <div class="catalog-filter-actions"><button type="submit" class="btn btn--primary">${c.apply}</button>
            <a class="link link--subtle" href="candles.html" data-filter-reset>${t.reset}</a></div>
        </form>
        <nav class="catalog-discover" aria-label="${c.discover}" data-browse-only><h2 class="text-label">${c.discover}</h2>
          ${c.discoveries.map((label, i) => `<a class="link link--subtle" href="${discoveries[i]}">${label}</a>`).join('')}</nav></details>
      </aside>
      <section id="catalog-results" aria-label="${t.catalogTitle}" tabindex="-1">
        <div class="catalog-toolbar"><output class="result-count text-label" aria-live="polite">${t.countLabel} · ${ids.length}</output>
          <div class="catalog-sort"><label for="catalog-sort" class="sr-only">${c.sort}</label><span class="select"><select class="select__input" id="catalog-sort" name="sort">
            ${Object.entries(c.sorts).map(([key,label]) => `<option value="${key}">${label}</option>`).join('')}</select>${icon('chevron-down','select__icon icon--sm')}</span></div>
        </div>
        <div class="grid product-grid catalog-grid">${ids.map(id => card(id, 'catalog')).join('\n')}</div>
        <template id="saved-offers">${extraOfferIds.map(id => card(id, 'offer')).join('\n')}</template>
        <div class="empty-state" hidden><h2 class="text-heading" data-empty-title>${t.empty}</h2><p data-empty-help>${t.emptyHint}</p>
          <a class="btn" href="candles.html" data-reset>${t.reset}</a></div>
        <nav class="catalog-pagination text-label" aria-label="${c.pages}" hidden>
          ${Array.from({ length: Math.ceil((ids.length + extraOfferIds.length) / pageSize) }, (_, i) =>
            `<a class="link" href="candles.html?page=${i+1}#catalog-results" data-page="${i+1}" aria-label="${c.page} ${i+1}">${i+1}</a>`).join('')}</nav>
      </section>
    </div>
    <section class="catalog-guide" data-browse-only><div><h2>${c.about}</h2><p class="section-description">${c.guide}</p></div>
      <div class="accordion"><div class="accordion__item"><h3><button class="accordion__item-trigger" type="button" aria-expanded="false">${t.houseTitle}${icon('chevron-right','accordion__item-icon icon--sm')}</button></h3>
        <div class="accordion__item-content" hidden><p>${c.origin}</p></div></div></div></section>
  </div>`;
}

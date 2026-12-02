import { menuFor } from './menu.mjs';

function itemList(items) {
  return items.map(item => typeof item === 'string'
    ? `<li><button type="button" class="link link--subtle">${item}</button></li>`
    : `<li><a class="link link--subtle" href="${item.href}">${item.label}</a></li>`).join('');
}

export function renderHeader({ t, e, locale, page, photo, icon, brand, languages }) {
  function menuEntry({ id, name, image, groups }) {
    const linked = id === 'candles';
    if (!groups.length) {
      return `<li class="nav-entry"><button type="button" class="nav-label link link--subtle">${name}</button></li>`;
    }
    return `<li class="nav-entry${linked ? ' nav-entry--linked' : ''}">
      ${linked ? `<a class="nav-label link link--subtle" href="candles.html" aria-controls="menu-${id}" aria-expanded="false"${page === 'catalog' ? ' aria-current="page"' : ''}>${name}</a>` : ''}
      <details class="nav-branch" name="shop-branches">
      ${linked
        ? `<summary class="nav-subtoggle link link--subtle" aria-controls="menu-${id}" aria-label="${t.menu} · ${name}">${icon('add', 'icon--sm')}</summary>`
        : `<summary class="nav-label link link--subtle" aria-controls="menu-${id}">${name}</summary>`}
      <div id="menu-${id}" class="mega-panel"><div class="wrapper shop-wrap mega-grid">${groups.map(group => `<div><h3 class="text-label">${group.title}</h3>
        <ul>${itemList(group.items)}</ul></div>`).join('')}
        <button type="button" class="mega-feature link link--subtle"><img src="${photo}${image}.webp" width="520" height="330" alt="" loading="lazy">
        <span class="text-label">${name}</span></button></div></div></details></li>`;
  }

  return `<a class="skip-link btn btn--primary" href="#main">${t.skip}</a>
    <div class="market-bar"><div class="wrapper shop-wrap market-inner"><span class="market-place">${icon('location','icon--xs')}${t.region}</span>
      <span>${e.ribbon}</span><span class="ribbon-season">${e.hero[0]}</span><a href="index.html#festive">${e.ribbonLink}${icon('arrow-right','icon--xs')}</a></div></div>
    <header class="shop-header"><div class="wrapper shop-wrap masthead">
      <form class="masthead-search" action="candles.html" role="search" aria-label="${e.findCandles}">
        <div class="input-text"><label class="sr-only" for="header-query">${e.findCandles}</label><input id="header-query" class="input-text__input" type="search" name="q" placeholder="${e.findCandles}">
          <button type="submit" class="btn btn--ghost btn--icon" aria-label="${t.search}">${icon('search','icon--sm')}</button></div></form>
      <button class="btn btn--ghost btn--icon nav-toggle" type="button" aria-controls="shop-menu" aria-expanded="false" aria-label="${t.menu}">${icon('navigation')}</button>
      ${brand()}
      <div class="header-actions">
        <div class="language-control">
          <button type="button" class="btn btn--ghost header-tool language-toggle" data-dropdown-target="shop-languages" data-dropdown-placement="bottom-start" aria-controls="shop-languages" aria-expanded="false" aria-label="${t.language} · ${locale === 'ru' ? 'Русский' : 'O‘zbekcha'}" title="${t.language}">
            ${icon('globe')}<span>${locale.toUpperCase()}</span>${icon('chevron-down','icon--xs')}</button>
          <nav class="dropdown shop-languages" id="shop-languages" aria-label="${t.language}">${languages()}</nav>
        </div>
        <a href="candles.html#search" class="btn btn--ghost btn--icon header-tool mobile-search" aria-label="${t.search}" title="${t.search}">${icon('search')}</a>
        <a href="candles.html?saved=1" class="btn btn--ghost btn--icon header-tool" data-saved-link aria-label="${t.favorites}" title="${t.favorites}">${icon('heart')}<span class="tool-count" data-saved-count hidden></span></a>
        <button type="button" class="btn btn--ghost btn--icon header-tool account-tool" aria-label="${e.account}" title="${e.account}">${icon('person')}</button>
        <button type="button" class="btn btn--ghost btn--icon header-tool" data-open-cart aria-controls="shop-cart" aria-haspopup="dialog" aria-label="${e.cart}" title="${e.cart}">${icon('cart')}<span class="tool-count" data-cart-count hidden></span></button>
      </div></div>
      <nav class="shop-nav" id="shop-menu" aria-label="${t.nav}"><ul class="wrapper shop-wrap shop-menu">${menuFor(locale).map(menuEntry).join('')}</ul></nav>
    </header>`;
}

export function renderServices({ e, icon }) {
  const icons = ['vehicle-truck-cube','box','star'];
  return `<section class="service-bar" aria-label="${e.servicesLabel}"><ul class="wrapper shop-wrap services" role="list">${e.services.map(([name,body],i) =>
    `<li><button type="button" class="service-item link link--subtle">${icon(icons[i], 'icon--lg')}<span><span class="text-label">${name}</span><span class="text-caption">${body}</span></span></button></li>`).join('')}</ul></section>`;
}

export function renderFooter({ t, e, photo, icon, brand }) {
  const social = [['tiktok','TikTok'],['youtube','YouTube'],['facebook','Facebook'],['instagram','Instagram']];
  const n = e.news;
  return `<footer class="shop-footer">
    <div class="newsletter"><div class="wrapper shop-wrap"><details class="newsletter-details">
      <summary><span class="newsletter-title">${icon('mail','icon--lg')}<span>${n[0]}</span></span><span class="btn btn--primary">${n[1]}${icon('chevron-down','icon--sm')}</span></summary>
      <div class="newsletter-panel"><div><h2 class="text-heading">${n[2]}</h2><p class="section-description">${n[3]}</p></div>
        <form class="newsletter-form" aria-label="${n[2]}"><label class="newsletter-email"><span class="text-label">${n[4]}</span>
        <span class="input-text"><input class="input-text__input" type="email" autocomplete="email" aria-describedby="news-status"></span></label>
        <label class="checkbox"><input type="checkbox" class="checkbox__input"><span class="checkbox__box">${icon('checkmark','checkbox__icon')}</span><span class="checkbox__label">${n[5]}</span></label>
        <p class="text-caption"><button type="button" class="link link--subtle">${n[7]}</button></p><button class="btn btn--primary" type="submit" disabled>${n[1]}</button><p class="text-caption" id="news-status">${n[6]}</p></form>
      </div></details></div></div>
    <div class="footer-body"><div class="wrapper shop-wrap">
      <div class="footer-lead"><div>${brand(false)}<p class="section-description">${e.about}</p></div>
      <div class="footer-social"><p class="text-label">${e.socials}</p><ul>${social.map(([id,name]) =>
        `<li><button type="button" class="btn btn--ghost btn--icon" aria-label="${name}" title="${name}">${icon(id,'',false)}</button></li>`).join('')}</ul></div></div>
      <div class="footer-columns" aria-label="${t.footer}">${e.footGroups.map(([name,items]) =>
        `<section><h2 class="text-label">${name}</h2><ul>${itemList(items)}</ul></section>`).join('')}
        <section><h2 class="text-label">${e.contacts}</h2><address><p>${e.hours}</p><p><button type="button" class="link link--subtle">info@durance-uk.com</button></p>
          <button type="button" class="link link--subtle">Imperial RK Ltd<br>20–22 Wenlock Road<br>London N1 7GU</button></address>
          <button type="button" class="btn btn--primary footer-review"><img src="${photo}uk-review.webp" alt="${e.reviews}" width="147" height="107" loading="lazy"></button></section>
      </div>
      <div class="footer-legal text-caption"><div><p>© 2026 Durance UK · Imperial RK Ltd</p><p>${e.company}</p></div><ul>${itemList(e.legal)}</ul></div>
    </div></div></footer>`;
}

export function renderCart({ t, e, icon }) {
  return `<dialog class="cart-sheet" id="shop-cart" aria-labelledby="cart-title">
    <div class="cart-head"><h2 id="cart-title">${e.cart}</h2><form method="dialog"><button class="btn btn--icon btn--ghost" aria-label="${t.close}" autofocus>${icon('dismiss')}</button></form></div>
    <div class="cart-empty" data-cart-empty>${icon('cart','icon--lg')}<p>${e.bagEmpty}</p><a class="text-link" href="candles.html">${e.browse}${icon('arrow-right','icon--sm')}</a></div>
    <ul class="cart-lines" aria-label="${e.cart}"></ul>
    <div class="cart-foot" data-cart-foot hidden><p class="text-label" aria-live="polite">${e.cartTotal} <strong data-cart-total></strong></p><p class="text-caption">${e.localBasket}</p></div>
    <template id="cart-line"><li class="cart-line">
      <img width="80" height="80" alt=""><div><h3 class="text-label"></h3><p class="text-caption" data-line-size></p><p class="text-label" data-line-price></p>
      <div class="line-controls"><button type="button" class="btn btn--icon btn--ghost" data-cart-step="-1" aria-label="${e.minus}">${icon('subtract','icon--sm')}</button>
      <span class="text-label" data-line-count aria-live="polite"></span><button type="button" class="btn btn--icon btn--ghost" data-cart-step="1" aria-label="${e.plus}">${icon('add','icon--sm')}</button>
      <button type="button" class="btn btn--icon btn--ghost" data-cart-remove aria-label="${e.remove}">${icon('delete','icon--sm')}</button></div></div>
    </li></template></dialog>`;
}

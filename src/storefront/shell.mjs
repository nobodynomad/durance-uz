import { menuFor } from './menu.mjs';
import { cartDrawerTrigger } from './cart-drawer.mjs';

function itemList(items, shop = '') {
  return items.map(item => typeof item === 'string'
    ? `<li><button type="button" class="link link--subtle">${item}</button></li>`
    : `<li><a class="link link--subtle" href="${shop}${item.href}">${item.label}</a></li>`).join('');
}

export function renderHeader({ shop, t, e, locale, page, photo, icon, brand, languages }) {
  const skipLink = `<a class="skip-link btn btn--primary" href="#main">${t.skip}</a>`;
  if (page === 'operator') {
    const links = [['queue', 'Заказы'], ['pickup', 'Самовывоз']];
    return `${skipLink}<header class="shop-header"><div class="wrapper shop-wrap masthead">${brand()}
      <div class="staff-nav" hidden>
        <nav class="site-nav" aria-label="Кабинет оператора"><ul class="site-nav__items" role="list">${links.map(([view, title]) =>
          `<li class="site-nav__item"><a class="site-nav__label link link--subtle" data-staff-view="${view}" href="${shop}order/operator.html?view=${view}">${title}</a></li>`
        ).join('')}</ul></nav>
        <div class="staff-nav__account"></div>
      </div></div></header>`;
  }

  function menuEntry({ id, name, image, groups }) {
    const linked = id === 'candles';
    if (!groups.length) {
      return `<li class="site-nav__item"><button type="button" class="site-nav__label link link--subtle">${name}</button></li>`;
    }
    return `<li class="site-nav__item${linked ? ' site-nav__item--split' : ''}">
      ${linked ? `<a class="site-nav__label link link--subtle" href="${shop}candles.html" aria-controls="menu-${id}" aria-expanded="false"${page === 'catalog' ? ' aria-current="page"' : ''}>${name}</a>` : ''}
      <details class="site-nav__branch" name="shop-branches">
      ${linked
        ? `<summary class="site-nav__subtoggle link link--subtle" aria-controls="menu-${id}" aria-label="${t.menu} · ${name}">${icon('add', 'icon--sm')}</summary>`
        : `<summary class="site-nav__label link link--subtle" aria-controls="menu-${id}">${name}</summary>`}
      <div id="menu-${id}" class="site-nav__panel"><div class="site-nav__panel-body wrapper shop-wrap mega-grid">${groups.map(group => `<div><h3 class="text-label">${group.title}</h3>
        <ul class="site-nav__group" role="list">${itemList(group.items, shop)}</ul></div>`).join('')}
        <button type="button" class="mega-feature link link--subtle"><img src="${photo}${image}.webp" width="520" height="330" alt="" loading="lazy">
        <span class="text-label">${name}</span></button></div></div></details></li>`;
  }

  return `${skipLink}
    <div class="market-bar"><div class="wrapper shop-wrap market-inner"><span class="market-place">${icon('location','icon--xs')}${t.region}</span>
      <span>${e.ribbon}</span><span class="ribbon-season">${e.hero[0]}</span><a href="${shop}index.html#festive">${e.ribbonLink}${icon('arrow-right','icon--xs')}</a></div></div>
    <header class="shop-header"><div class="wrapper shop-wrap masthead">
      <form class="masthead-search" action="${shop}candles.html" role="search" aria-label="${e.findCandles}">
        <div class="input-text"><label class="sr-only" for="header-query">${e.findCandles}</label><input id="header-query" class="input-text__input" type="search" name="q" placeholder="${e.findCandles}">
          ${icon('search','input-text__icon icon--sm')}</div></form>
      <button class="btn btn--ghost btn--icon site-nav__toggle" type="button" aria-controls="shop-menu" aria-expanded="false" aria-label="${t.menu}">${icon('navigation')}</button>
      ${brand()}
      <div class="header-actions">
        <div class="language-control">
          <button type="button" class="btn btn--ghost header-tool language-toggle" data-dropdown-target="shop-languages" data-dropdown-placement="bottom-start" aria-controls="shop-languages" aria-expanded="false" aria-label="${t.language} · ${locale === 'ru' ? 'Русский' : 'O‘zbekcha'}" title="${t.language}">
            ${icon('globe')}<span>${locale.toUpperCase()}</span>${icon('chevron-down','icon--xs')}</button>
          <nav class="dropdown shop-languages" id="shop-languages" aria-label="${t.language}">${languages()}</nav>
        </div>
        <a href="${shop}candles.html#search" class="btn btn--ghost btn--icon header-tool mobile-search" aria-label="${t.search}" title="${t.search}">${icon('search')}</a>
        <a href="${shop}candles.html?saved=1" class="btn btn--ghost btn--icon header-tool" data-saved-link aria-label="${t.favorites}" title="${t.favorites}">${icon('heart')}<span class="tool-count" data-saved-count hidden></span></a>
        <a href="${shop}order/account.html" class="btn btn--ghost btn--icon header-tool account-tool" aria-label="${e.account}" title="${e.account}">${icon('person')}</a>
        <button type="button" class="btn btn--ghost btn--icon header-tool" data-cart-link ${cartDrawerTrigger} aria-label="${e.cart}" title="${e.cart}">${icon('cart')}<span class="tool-count" data-cart-count hidden></span></button>
      </div></div>
      <nav class="site-nav" id="shop-menu" aria-label="${t.nav}"><ul class="site-nav__items wrapper shop-wrap" role="list">${menuFor(locale).map(menuEntry).join('')}</ul></nav>
    </header>`;
}

export function renderServices({ e, icon }) {
  const icons = ['vehicle-truck-cube','box','star'];
  return `<section class="service-bar" aria-label="${e.servicesLabel}"><ul class="wrapper shop-wrap services" role="list">${e.services.map(([name,body],i) =>
    `<li><button type="button" class="service-item link link--subtle">${icon(icons[i], 'icon--lg')}<span><span class="text-label">${name}</span><span class="text-caption">${body}</span></span></button></li>`).join('')}</ul></section>`;
}

export function renderFooter({ shop, locale, t, e, photo, icon, brand }) {
  const social = [['tiktok','TikTok'],['youtube','YouTube'],['facebook','Facebook'],['instagram','Instagram']];
  function footerLinks(items) {
    if (items !== e.footGroups[1][1]) return itemList(items, shop);
    const links = items.map((item, index) => [2,3].includes(index) ? { label: item, href: 'order/account.html' } : item);
    links.push({ label: locale === 'ru' ? 'Кабинет оператора' : 'Operator kabineti', href: (locale === 'ru' ? '' : '../') + 'order/operator.html' });
    return itemList(links, shop);
  }
  return `<footer class="shop-footer">
    <div class="footer-body"><div class="wrapper shop-wrap">
      <div class="footer-lead"><div>${brand(false)}<p class="section-description">${e.about}</p></div>
      <div class="footer-social"><p class="text-label">${e.socials}</p><ul>${social.map(([id,name]) =>
        `<li><button type="button" class="btn btn--ghost btn--icon" aria-label="${name}" title="${name}">${icon(id,'',false)}</button></li>`).join('')}</ul></div></div>
      <div class="footer-columns" aria-label="${t.footer}">${e.footGroups.map(([name,items]) =>
        `<section><h2 class="text-label">${name}</h2><ul>${footerLinks(items)}</ul></section>`).join('')}
        <section><h2 class="text-label">${e.contacts}</h2><address><p>${e.hours}</p><p><button type="button" class="link link--subtle">info@durance-uk.com</button></p>
          <button type="button" class="link link--subtle">Imperial RK Ltd<br>20–22 Wenlock Road<br>London N1 7GU</button></address>
          <button type="button" class="btn btn--primary footer-review"><img src="${photo}uk-review.webp" alt="${e.reviews}" width="147" height="107" loading="lazy"></button></section>
      </div>
      <div class="footer-legal text-caption"><div><p>© 2026 Durance UK · Imperial RK Ltd</p><p>${e.company}</p></div><ul>${itemList(e.legal)}</ul></div>
    </div></div></footer>`;
}


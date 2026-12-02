import { dailyIds, giftBudgets, holidayIds } from './edition.mjs';

function tileHeading(title, href) {
  const target = href
    ? `<a class="tile-target" href="${href}">${title}</a>`
    : `<button class="tile-target" type="button">${title}</button>`;
  return `<h3>${target}</h3>`;
}

function primaryButton(label, url) {
  return url
    ? `<a class="btn btn--primary" href="${url}">${label}</a>`
    : `<button class="btn btn--primary" type="button">${label}</button>`;
}

export function renderJournal({ locale, e, page, photoTag, icon }) {
  const stories = [['journal-laundry', '2026-05-16'], ['journal-sachets', '2026-05-05'], ['journal-serenity', '2026-04-30']];
  const dates = new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'uz-Latn-UZ', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
  const product = page !== 'home';
  const cards = e.articles.map(([category, title, excerpt], i) => {
    const [image, date] = stories[i];
    return `<article><div class="tile-photo">${photoTag(image)}</div><p class="eyebrow">${category}</p>${tileHeading(title)}
      <p class="story-excerpt section-description">${excerpt}</p><time class="story-meta text-caption" datetime="${date}">${dates.format(new Date(date))}</time></article>`;
  });
  return `<section class="shop-wrap wrapper edition-section" id="journal" aria-labelledby="journal-title">
    <div class="edition-heading"><div class="edition-intro"><p class="eyebrow">${e.journal[0]}</p><h2 id="journal-title">${e.journal[1]}</h2></div>
      ${product ? `<a class="text-link" href="index.html#journal">${e.journal[2]}${icon('arrow-right', 'icon--sm')}</a>` : ''}</div>
    <div class="grid edition-tiles journal-tiles${product ? ' product-stories' : ''}">${(product ? cards.slice(1) : cards).join('')}</div>
    ${product ? '' : `<div class="edition-more">${primaryButton(e.journal[2])}</div>`}
  </section>`;
}

export function renderHome(shell) {
  const { e, photo, photoTag: image, card } = shell;

  function intro(id, title, kicker = '', description = '') {
    return `<div class="edition-intro">${kicker ? `<p class="eyebrow">${kicker}</p>` : ''}
      <h2 id="${id}-title">${title}</h2>${description ? `<p class="section-description">${description}</p>` : ''}</div>`;
  }

  function productShelf(id, copy, ids, next) {
    const [kicker, title, description, more] = copy;
    return `<section class="edition-section" id="${id}" aria-labelledby="${id}-title"><div class="shop-wrap wrapper">
      <div class="edition-heading offer-heading">${intro(id, title, kicker, description)}</div>
      ${id === 'festive' ? `<div class="budget-filter text-caption" hidden>${giftBudgets.map(({ limit, pounds }, i) =>
        `<span data-budget="${limit}" data-legacy-budget="${pounds}">${e.gifts[3+i]}</span>`).join('')}<a class="shop-link" href="index.html#festive">${e.resetBudget}</a></div>` : ''}
      <div class="grid offer-grid">${ids.map(key => card(key, 'offer')).join('\n')}</div>
      <div class="edition-more">${primaryButton(more, next)}</div></div></section>`;
  }

  function tiles(id, title, kicker, cards, media, links) {
    return `<section class="shop-wrap wrapper edition-section" id="${id}" aria-labelledby="${id}-title">
      ${intro(id, title, kicker)}<div class="grid edition-tiles">${cards.map((name, i) => `<article>
        <div class="tile-photo">${image(media[i])}</div>${tileHeading(name, links[i])}</article>`).join('')}</div>
      </section>`;
  }

  function feature(id, text, media, url, reverse = false) {
    const [kicker, title, body, cta] = text;
    return `<section class="feature-band${reverse ? ' feature-reverse' : ''}" id="${id}" aria-labelledby="${id}-title">
      <div class="feature-grid"><div class="feature-photo">${image(media, title)}</div>
      <div class="feature-copy">${intro(id, title, kicker, body)}${primaryButton(cta, url)}</div></div></section>`;
  }

  const arts = ['floral-art', 'citrus-art', 'fruit-art', 'sweet-art', 'woody-art'];
  const scentLinks = ['candles.html?family=floral', '#offer-orange-spray', 'candles.html?family=fruity', '#offer-cherry-spray', 'candles.html?family=spicy'];
  return `<section class="store-hero festive-hero" id="christmas" aria-labelledby="hero-title">
    <div class="hero-media"><img class="hero-photo" src="${photo}holiday-hero.webp" srcset="${photo}holiday-hero-small.webp 720w, ${photo}holiday-hero.webp 800w" sizes="(max-width: 48rem) 100vw, 52vw" alt="${e.heroAlt}" width="800" height="800" fetchpriority="high"></div>
    <div class="shop-wrap hero-copy"><p class="eyebrow">${e.hero[0]}</p><h1 id="hero-title">${e.hero[1]}</h1>
      <p class="hero-description section-description">${e.hero[2]}</p>
      <div class="hero-actions">
        <a class="btn btn--primary btn--lg" href="index.html#festive">${e.hero[3]}</a>
        <a class="btn btn--secondary btn--lg" href="#advent">${e.hero[4]}</a>
      </div>
    </div></section>
  ${productShelf('festive', e.christmas, holidayIds, '#season')}
  <section class="campaign-note" id="christmas-story" aria-labelledby="story-title"><div class="wrapper shop-wrap">
    <h2 id="story-title">${e.story[0]}</h2><p class="section-description">${e.story[1]}</p></div></section>
  ${tiles('season', e.seasonTitle, '', e.seasonCards, ['pine-candle','advent-season','pine-diffuser'], ['candles.html','#advent','#refills'])}
  <section class="scent-finder" id="scent-finder" aria-labelledby="scent-finder-title"><div class="wrapper shop-wrap">
    ${intro('scent-finder', e.finder[1], e.finder[0], e.finder[2])}
    <div class="scent-choices">${e.families.map((name,i) => `<a href="${scentLinks[i]}" class="scent-choice link">${image(arts[i])}<span>${name}</span></a>`).join('')}</div>
  </div></section>
  ${feature('refills', e.refill, 'refill-scene', '#offer-camellia')}
  ${tiles('collections', e.world[1], e.world[0], e.worldCards, ['hero-blossom-small','perfume-scene','bath-scene'], ['candles.html','#offer-neroli',null])}
  ${productShelf('daily', e.daily, dailyIds, '#refills')}
  ${feature('advent', e.advent, 'calendar-scene', 'index.html#offer-calendar', true)}
  ${feature('linen-care', e.linen, 'linen-care', null)}
  <section class="gift-guide campaign-note" id="gift-guide" aria-labelledby="gift-guide-title"><div class="shop-wrap wrapper">
    ${intro('gift-guide', e.gifts[1], e.gifts[0], e.gifts[2])}
    <nav class="gift-actions" aria-label="${e.gifts[0]}">
      ${giftBudgets.map(({ limit }, i) => `<a class="btn btn--secondary" href="?budget=${limit}#festive">${e.gifts[3+i]}</a>`).join('')}
      <a class="btn btn--primary" href="index.html#festive">${e.gifts[5]}</a>
    </nav></div></section>
  ${renderJournal(shell)}`;
}

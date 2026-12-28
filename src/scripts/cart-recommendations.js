import { esc, money, store } from './orders/common.js';

const products = { ...store.candles, ...store.extraOffers };

function recommendedProducts(cart, inventory) {
  if (!cart.lines.length) return [];

  const inCart = new Set(cart.lines.map(line => line.id));
  const families = new Set(cart.lines.map(line => products[line.id]?.family).filter(Boolean));
  const collections = new Set(cart.lines.map(line => products[line.id]?.collection).filter(Boolean));
  const affinity = product => Number(families.has(product.family)) * 2 + Number(collections.has(product.collection));

  return Object.entries(products)
    .filter(([id]) => !inCart.has(id) && inventory[id]?.available > 0)
    .sort(([, a], [, b]) => affinity(b) - affinity(a))
    .slice(0, 6)
    .map(([id]) => [id, inventory[id].price]);
}

function card(id, price) {
  const [cartName, size] = store.cartProducts[id];
  const name = esc(store.products[id]?.[0] || cartName);
  const key = esc(id);
  return `<li class="product-card" data-recommended-product="${key}">
    <div class="product-media product-pack"><img width="176" height="176" src="${store.photo}${key}.webp" alt="" loading="lazy"></div>
    <div class="product-caption stack">
      <h4><button type="button" class="product-target" data-preview="${key}" aria-haspopup="dialog">${name}</button></h4>
      <p class="text-caption">${esc(size)}</p>
      <strong>${money(price)}</strong>
    </div>
    <div class="cart-action"><button type="button" class="btn btn--secondary btn--sm" data-cart-add="${key}" aria-label="${esc(store.basketAdd)} · ${name}"><span data-cart-label>${esc(store.basketAdd)}</span></button>
      <span class="cart-feedback" data-error-box role="status"></span></div>
  </li>`;
}

export function initCartRecommendations(section, fallbackFocus) {
  const rail = section.querySelector('.cart-recommendations__list');
  const controls = section.querySelector('.cart-recommendations__controls');
  const previous = controls.querySelector('[data-recommendation-scroll="previous"]');
  const next = controls.querySelector('[data-recommendation-scroll="next"]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let version;

  function updateControls() {
    const end = rail.scrollWidth - rail.clientWidth;
    controls.hidden = end <= 1;
    previous.disabled = rail.scrollLeft <= 1;
    next.disabled = rail.scrollLeft >= end - 1;
  }

  function scroll(direction) {
    rail.scrollBy({ left: direction * rail.clientWidth, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }

  previous.addEventListener('click', () => scroll(-1));
  next.addEventListener('click', () => scroll(1));
  rail.addEventListener('scroll', updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(rail);

  return (cart, inventory) => {
    const picks = recommendedProducts(cart, inventory);
    const nextVersion = JSON.stringify(picks);
    if (version === nextVersion) return;
    version = nextVersion;

    const active = document.activeElement;
    const focusedCard = rail.contains(active) ? active.closest('[data-recommended-product]') : null;
    const previousIndex = focusedCard ? Array.from(rail.children).indexOf(focusedCard) : -1;
    const scrollPosition = rail.scrollLeft;
    rail.innerHTML = picks.map(([id, price]) => card(id, price)).join('');
    section.hidden = !picks.length;
    rail.scrollLeft = scrollPosition;
    updateControls();

    if (focusedCard) {
      const currentIndex = picks.findIndex(([id]) => id === focusedCard.dataset.recommendedProduct);
      const target = rail.children[currentIndex < 0 ? Math.min(previousIndex, picks.length - 1) : currentIndex];
      const focus = target?.querySelector(active.hasAttribute('data-preview') ? '[data-preview]' : '[data-cart-add]');
      (focus || fallbackFocus).focus({ preventScroll: true });
    }
  };
}

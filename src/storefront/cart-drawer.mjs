export const cartDrawerId = 'shop-cart';
export const cartDrawerTrigger = `data-drawer-target="${cartDrawerId}" aria-controls="${cartDrawerId}" aria-haspopup="dialog"`;

export function renderCartDrawer({ t, e, icon }) {
  const ru = t.lang === 'ru';
  return `<dialog id="${cartDrawerId}" class="drawer drawer--end cart-drawer" aria-labelledby="cart-drawer-title">
    <div class="drawer__backdrop" aria-hidden="true"></div>
    <div class="drawer__wrapper">
      <header class="cart-drawer__header">
        <h2 id="cart-drawer-title">${e.cart}</h2>
        <div class="cart-drawer__actions">
          <button type="button" class="btn btn--ghost" data-act="clear" hidden>${ru ? 'Очистить' : 'Tozalash'}</button>
          <button type="button" class="btn btn--ghost btn--icon" data-drawer-hide="${cartDrawerId}" aria-label="${t.close}" autofocus>${icon('dismiss')}</button>
        </div>
      </header>
      <div class="cart-drawer__body">
        <div data-cart-items><div class="order-skeleton" role="status" aria-label="${ru ? 'Загрузка' : 'Yuklanmoqda'}"><i></i><i></i><i></i></div></div>
        <p class="order-error" role="alert" data-error-box></p>
        <button type="button" class="btn btn--secondary" data-act="retry" hidden>${ru ? 'Повторить' : 'Qayta urinish'}</button>
        <section class="cart-recommendations" aria-labelledby="cart-recommendations-title" hidden>
          <div class="cart-recommendations__heading">
            <h3 id="cart-recommendations-title">${ru ? 'Подобрали для вас' : 'Siz uchun tanladik'}</h3>
            <div class="cart-recommendations__controls" hidden>
              <button type="button" class="btn btn--ghost btn--icon btn--sm" data-recommendation-scroll="previous" aria-controls="cart-recommendations-list" aria-label="${ru ? 'Предыдущие товары' : 'Oldingi mahsulotlar'}">${icon('arrow-left', 'icon--sm')}</button>
              <button type="button" class="btn btn--ghost btn--icon btn--sm" data-recommendation-scroll="next" aria-controls="cart-recommendations-list" aria-label="${ru ? 'Следующие товары' : 'Keyingi mahsulotlar'}">${icon('arrow-right', 'icon--sm')}</button>
            </div>
          </div>
          <ul id="cart-recommendations-list" class="cart-recommendations__list" role="list"></ul>
        </section>
      </div>
      <div class="cart-drawer__footer" data-cart-summary hidden></div>
    </div>
  </dialog>`;
}

export const orderPages = {
  checkout: ['Оформление заказа', 'Buyurtmani rasmiylashtirish'],
  payment: ['Оплата заказа', 'Buyurtma to‘lovi'],
  provider: ['Страница оплаты', 'To‘lov sahifasi'],
  account: ['Личный кабинет', 'Shaxsiy kabinet'],
  terms: ['Условия заказа', 'Buyurtma shartlari'],
  operator: ['Кабинет оператора', 'Operator kabineti']
};

export const checkoutDialogId = 'shop-checkout';
export const authDrawerId = 'shop-auth';
export const supportContacts = { phone: '+998 93 399 25 52', email: 'info@durance.uz' };
export const isPaymentPage = page => page === 'payment' || page === 'provider';

function orderSkeleton(ru) {
  return `<div class="order-skeleton" role="status" aria-label="${ru ? 'Загрузка' : 'Yuklanmoqda'}"><i></i><i></i><i></i></div>`;
}

export function renderOrderPage({ page, locale }) {
  const ru = locale === 'ru';
  const title = orderPages[page][ru ? 0 : 1];
  return `<div class="wrapper shop-wrap commerce-shell">
    <div id="order-app" data-page="${page}" aria-busy="true">
      <h1>${title}</h1>${orderSkeleton(ru)}
    </div><noscript>${ru ? 'Для оформления заказа включите JavaScript.' : 'Buyurtma berish uchun JavaScript’ni yoqing.'}</noscript></div>`;
}

export function renderAuthDrawer({ t, icon }) {
  return `<dialog id="${authDrawerId}" class="drawer drawer--end auth-drawer" aria-labelledby="${authDrawerId}-title">
    <div class="drawer__backdrop" aria-hidden="true"></div>
    <div class="drawer__wrapper">
      <button type="button" class="btn btn--ghost btn--icon drawer__close" data-drawer-hide="${authDrawerId}" aria-label="${t.close}" autofocus>${icon('dismiss')}</button>
      <div class="commerce-shell auth-drawer__content" data-auth-form></div>
    </div>
  </dialog>`;
}

function renderOrderDialog(
  { shop, t, e, icon },
  { id, titleId, title, content, heading = 'h1', attrs = '', focusTitle = false }
) {
  const links = [
    ['delivery', e.services[0][0]],
    ['returns', e.services[1][0]],
    ['rewards', e.services[2][1]]
  ];
  return `<dialog id="${id}" class="checkout-dialog" aria-labelledby="${titleId}"${attrs}>
    <div class="checkout-screen">
      <div class="wrapper shop-wrap commerce-shell checkout-content">
        <${heading} id="${titleId}" class="checkout-title"${focusTitle ? ' tabindex="-1" autofocus' : ''}>${title}</${heading}>
        <button type="button" class="btn btn--ghost btn--icon checkout-close" data-checkout-close aria-label="${t.close}"${focusTitle ? '' : ' autofocus'}>${icon('dismiss')}</button>
        ${content}
      </div>
      <footer class="footer-body checkout-footer">
        <div class="wrapper shop-wrap checkout-footer__inner">
          <address class="checkout-footer__contacts">
            <a class="link link--subtle checkout-footer__phone" href="tel:${supportContacts.phone.replaceAll(' ', '')}">${supportContacts.phone}</a>
            <a class="link link--subtle" href="mailto:${supportContacts.email}">${supportContacts.email}</a>
          </address>
          <ul class="checkout-footer__links" role="list">${links.map(([id, label]) =>
            `<li><a class="link link--subtle" href="${shop}order/terms.html#${id}" target="_blank" rel="noopener">${label}</a></li>`
          ).join('')}</ul>
        </div>
      </footer>
    </div>
  </dialog>`;
}

export function renderCheckoutDialog(shell) {
  const { shop, e, page, locale } = shell;
  const standalone = page === 'checkout';
  const ru = locale === 'ru';
  return renderOrderDialog(shell, {
    id: checkoutDialogId,
    titleId: 'checkout-title',
    title: orderPages.checkout[ru ? 0 : 1],
    content: `<div id="checkout-app" aria-busy="true">${orderSkeleton(ru)}</div>`,
    heading: standalone ? 'h1' : 'h2',
    attrs: standalone ? ' data-checkout-standalone' : ''
  }) + (standalone ? `<noscript>${ru ? 'Для оформления заказа включите JavaScript.' : 'Buyurtma berish uchun JavaScript’ni yoqing.'} <a href="${shop}candles.html?cart=open">${e.cart}</a></noscript>` : '');
}

export function renderPaymentDialog(shell) {
  const { shop, locale, page } = shell;
  const ru = locale === 'ru';
  return renderOrderDialog(shell, {
    id: 'shop-payment',
    titleId: 'payment-title',
    title: orderPages.payment[ru ? 0 : 1],
    focusTitle: true,
    content: `<div id="order-app" data-page="${page}" aria-busy="true">${orderSkeleton(ru)}</div>`
  }) + `<noscript>${ru ? 'Для оплаты заказа включите JavaScript.' : 'Buyurtmani to‘lash uchun JavaScript’ni yoqing.'} <a href="${shop}order/account.html">${orderPages.account[ru ? 0 : 1]}</a></noscript>`;
}

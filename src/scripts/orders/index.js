import { tr, path, catalog, link, params, loadState, failure, updateClocks, state } from './common.js';
import { payment } from './payment.js';
import { account } from './account.js';
import { operator } from './operator.js';
import { isPaymentPage } from '../../storefront/order-pages.mjs';

function terms(root) {
  root.innerHTML = `<div class="order-heading"><h1>${tr('Условия заказа', 'Buyurtma shartlari')}</h1></div><div class="order-stack legal-copy">
    <section class="order-panel" id="offer"><h2>${tr('Оферта', 'Oferta')}</h2><p>${tr(
      'В локальном демо вы выбираете товары, способ доставки и оплаты. Стоимость заказа фиксируется при оформлении. Для оплаты через Click или Payme товары резервируются на 30 минут. При оплате при получении оператор подтверждает заказ по телефону.',
      'Mahalliy sinov do‘konida siz mahsulotlar, yetkazib berish va to‘lov usulini tanlaysiz. Buyurtma summasi rasmiylashtirish paytida belgilanadi. Click yoki Payme orqali to‘lash uchun mahsulotlar 30 daqiqaga band qilinadi. Qabul qilishda to‘lasangiz, operator telefon orqali buyurtmani tasdiqlaydi.'
    )}</p></section>
    <section class="order-panel" id="privacy"><h2>${tr('Согласие на обработку персональных данных', 'Shaxsiy ma’lumotlarni qayta ishlashga rozilik')}</h2>
    <p>${tr(
      'Я соглашаюсь на использование имени, телефона, e-mail и адреса для оформления заказа, доставки и показа заказа в личном кабинете. Данные сохраняются на локальном сервере демо.',
      'Buyurtmani rasmiylashtirish, yetkazib berish va shaxsiy kabinetda ko‘rsatish uchun ismim, telefonim, e-mail va manzilimdan foydalanishga roziman. Ma’lumotlar mahalliy demo serverida saqlanadi.'
    )}</p></section>
    <section class="order-panel" id="delivery"><h2>${tr('Доставка и оплата', 'Yetkazib berish va to‘lov')}</h2><p>${tr(
      'Стоимость и срок доставки зависят от выбранного региона. Самовывоз бесплатный. Заказ можно оплатить через Click, Payme или при получении.',
      'Yetkazib berish narxi va muddati tanlangan hududga bog‘liq. Olib ketish bepul. Buyurtma uchun Click, Payme orqali yoki qabul qilishda to‘lash mumkin.'
    )}</p></section>
    <section class="order-panel" id="returns"><h2>${tr('Возврат и обмен', 'Qaytarish va almashtirish')}</h2><p>${tr(
      'Чтобы оформить возврат или обмен, свяжитесь с поддержкой и сообщите номер заказа.',
      'Mahsulotni qaytarish yoki almashtirish uchun yordam xizmatiga murojaat qiling va buyurtma raqamini ayting.'
    )}</p></section>
    <section class="order-panel" id="rewards"><h2>${tr('Программа лояльности', 'Sodiqlik dasturi')}</h2><p>${tr(
      'Бонусы за товары указаны рядом с ценой в каталоге. Условия программы Durance Rewards можно уточнить у поддержки.',
      'Mahsulot bonuslari katalogda narx yonida ko‘rsatilgan. Durance Rewards dasturi shartlarini yordam xizmatidan aniqlashtirishingiz mumkin.'
    )}</p></section>
    <div>${link(path('checkout'), tr('К оформлению', 'Rasmiylashtirishga'), true)}</div></div>`;
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
export function initOrderPages() {
  const root = document.querySelector('#order-app');
  if (!root) return;
  const page = root.dataset.page;
  const accountPage = page === 'account';
  const paymentPage = isPaymentPage(page);
  if (paymentPage) {
    const modal = root.closest('dialog');
    modal.querySelector('[data-checkout-close]').addEventListener('click', () => modal.close());
    modal.addEventListener('close', () => {
      const id = Number(params.get('id'));
      const guestExit = page === 'provider' && id ? path('payment', id) : catalog;
      location.replace(state?.profile ? path('account') : guestExit);
    });
    modal.showModal();
  }
  let identity;
  document.addEventListener('durance:state', () => {
    const current = page === 'operator' || (accountPage && state.operator)
      ? state.operator
      : state.profile?.phone || null;
    if (identity !== undefined && identity !== current) location.reload();
    identity = current;
  });
  const render = async () => {
    root.setAttribute('aria-busy', 'true');
    try {
      await loadState(true);
      if (paymentPage) await payment(root, page === 'provider');
      if (accountPage) await account(root);
      if (page === 'terms') terms(root);
      if (page === 'operator') await operator(root);
    } catch (e) {
      failure(root, e, render);
    } finally {
      root.setAttribute('aria-busy', 'false');
    }
  };
  const interval = setInterval(updateClocks, 1000);
  window.addEventListener('pagehide', () => clearInterval(interval), { once: true });
  // Reload identity and protected views after browser back/forward cache restoration.
  window.addEventListener('pageshow', e => {
    if (e.persisted) location.reload();
  });
  render();
}

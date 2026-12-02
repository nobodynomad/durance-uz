export function initCart(data, formatMoney) {
  const sheet = document.querySelector('#shop-cart');
  const list = sheet.querySelector('.cart-lines');
  const template = sheet.querySelector('#cart-line');
  const counter = document.querySelector('[data-cart-count]');
  const trigger = document.querySelector('[data-open-cart]');
  const prefix = 'durance:cart:';
  const quantities = new Map();
  let storageAvailable = true;

  function read() {
    if (!storageAvailable) return;
    try {
      for (const id of Object.keys(data.cartProducts)) {
        const saved = Number(localStorage.getItem(prefix + id));
        if (Number.isSafeInteger(saved) && saved > 0) quantities.set(id, saved);
        else quantities.delete(id);
      }
    } catch {
      storageAvailable = false;
    }
  }

  function paint() {
    let count = 0n;
    let total = 0n;
    for (const row of Array.from(list.children)) {
      if (quantities.has(row.dataset.item)) continue;
      if (row.contains(document.activeElement)) sheet.querySelector('form button').focus();
      row.remove();
    }
    for (const [id, quantity] of quantities) {
      const [name, size, price] = data.cartProducts[id];
      const lineTotal = BigInt(price) * BigInt(quantity);
      count += BigInt(quantity);
      total += lineTotal;
      let row = list.querySelector('[data-item="' + id + '"]');
      if (!row) {
        row = template.content.firstElementChild.cloneNode(true);
        row.dataset.item = id;
        row.querySelector('h3').textContent = name;
        row.querySelector('[data-line-size]').textContent = size;
        row.querySelector('img').src = data.photo + id + '.webp';
        for (const button of row.querySelectorAll('button')) {
          button.setAttribute('aria-label', button.getAttribute('aria-label') + ' · ' + name);
        }
        list.append(row);
      }
      row.querySelector('[data-line-count]').textContent = quantity;
      row.querySelector('[data-line-price]').textContent = formatMoney(lineTotal);
    }
    sheet.querySelector('[data-cart-empty]').hidden = count > 0;
    sheet.querySelector('[data-cart-foot]').hidden = !count;
    sheet.querySelector('[data-cart-total]').textContent = formatMoney(total);
    counter.textContent = count;
    counter.hidden = !count;
    trigger.setAttribute('aria-label', data.cart + (count ? ' · ' + count : ''));
  }

  function change(id, step) {
    if (!Object.hasOwn(data.cartProducts, id) || !Number.isSafeInteger(step)) return false;
    read();
    const next = step === 0 ? 0 : (quantities.get(id) || 0) + step;
    if (!Number.isSafeInteger(next)) return false;
    if (next > 0) quantities.set(id, next);
    else quantities.delete(id);
    if (storageAvailable) {
      try {
        if (next > 0) localStorage.setItem(prefix + id, String(next));
        else localStorage.removeItem(prefix + id);
      } catch {
        storageAvailable = false;
      }
    }
    paint();
    return true;
  }

  function openCart() {
    document.querySelector('.quick-view[open]')?.close();
    if (!sheet.open) sheet.showModal();
  }

  const purchase = document.querySelector('form[data-cart-product]');
  if (purchase) {
    const { quantity, decrease, increase } = purchase.elements;
    function syncQuantity() {
      quantity.setCustomValidity('');
      if (!quantity.validity.valid) quantity.setCustomValidity(purchase.dataset.quantityError);
      decrease.disabled = !(quantity.valueAsNumber > 1);
      increase.disabled = quantity.valueAsNumber >= Number(quantity.max);
    }
    function stepQuantity(step) {
      quantity.stepUp(step);
      syncQuantity();
    }
    decrease.addEventListener('click', () => stepQuantity(-1));
    increase.addEventListener('click', () => stepQuantity(1));
    quantity.addEventListener('input', syncQuantity);
    window.addEventListener('pageshow', syncQuantity);
    syncQuantity();
    purchase.addEventListener('submit', event => {
      event.preventDefault();
      if (!purchase.reportValidity()) return;
      if (change(purchase.dataset.cartProduct, quantity.valueAsNumber)) openCart();
      else {
        quantity.setCustomValidity(purchase.dataset.quantityLimit);
        quantity.reportValidity();
        syncQuantity();
      }
    });
  }

  document.addEventListener('click', event => {
    const add = event.target.closest('[data-cart-add]');
    if (add) change(add.dataset.cartAdd, 1);
    if (add || event.target.closest('[data-open-cart]')) {
      openCart();
      return;
    }
    const row = event.target.closest('[data-item]');
    const step = event.target.closest('[data-cart-step]');
    if (row && step) change(row.dataset.item, Number(step.dataset.cartStep));
    if (row && event.target.closest('[data-cart-remove]')) change(row.dataset.item, 0);
    if (event.target === sheet) {
      const box = sheet.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) sheet.close();
    }
  });

  function refresh() { read(); paint(); }
  window.addEventListener('pageshow', refresh);
  window.addEventListener('storage', event => { if (!event.key || event.key.startsWith(prefix)) refresh(); });
  refresh();
}

// CBU, 2026-12-01: 1 GBP = 15,712.57 UZS. https://cbu.uz/ru/arkhiv-kursov-valyut/json/GBP/2026-12-01/
const tiyinPerPound = 1_571_257;
// Both store languages group thousands with spaces, including in browsers without Uzbek locale data.
const sumDigits = new Intl.NumberFormat('ru-RU', { useGrouping: true });

export function sumsFromPence(pence) {
  return Math.round(pence * tiyinPerPound / 10_000);
}

export function localPrices(reference) {
  return Object.fromEntries(Object.entries(reference).map(([id, item]) => {
    const points = item.points ?? Math.ceil(item.price / 100);
    const local = { ...item, price: sumsFromPence(item.price), points, rewardValue: sumsFromPence(points) };
    if (item.previous !== undefined) local.previous = sumsFromPence(item.previous);
    return [id, local];
  }));
}

export function formatSum(amount, locale) {
  return sumDigits.format(amount) + '\u00a0' + (locale === 'ru' ? 'сум' : 'so‘m');
}

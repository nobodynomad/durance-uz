import { edition } from './edition.mjs';
import { copy } from './content.mjs';

// Both languages share the same category tree.
const labels = {
  gifts: ['Рождество и подарки', 'Bayram va sovg‘alar'], candles: ['Свечи', 'Shamlar'],
  diffusers: ['Диффузоры и рефилы', 'Diffuzor va refillar'], home: ['Ароматы для дома', 'Uy iforlari'],
  bath: ['Для ванны и тела', 'Vanna va tana'], perfume: ['Парфюмерия', 'Parfyumeriya'],
  linen: ['Уход за бельём', 'Matolar parvarishi'], scent: ['По аромату', 'Ifor bo‘yicha'],
  offers: ['Акции', 'Takliflar'], journal: ['Журнал', 'Jurnal'],
  holidayShop: ['Праздничная коллекция', 'Bayram to‘plami'], allHoliday: ['Всё к Рождеству', 'Barcha bayram mahsulotlari'],
  holidayCandles: ['Рождественские свечи', 'Bayram shamlari'], holidaySprays: ['Праздничные спреи', 'Bayram spreylari'],
  flowers: ['Ароматические цветы', 'Xushbo‘y gullar'], boxes: ['Подарочные наборы', 'Sovg‘a to‘plamlari'],
  pickGift: ['Выбрать подарок', 'Sovg‘a tanlash'], advent: ['Адвент-календарь 2026', 'Advent taqvimi 2026'],
  low: [edition.ru.gifts[3], edition.uz.gifts[3]], high: [edition.ru.gifts[4], edition.uz.gifts[4]],
  season: ['Праздничные ароматы', 'Bayram iforlari'], pineCandle: ['Свеча «Под сосной»', '«Qarag‘ay ostida» shami'],
  pineSpray: ['Спрей «Под сосной»', '«Qarag‘ay ostida» spreyi'], woody: ['Древесные и пряные', 'Yog‘och va ziravor iforlari'],
  allCandles: ['Все ароматические свечи', 'Barcha xushbo‘y shamlar'], floral: ['Цветочные', 'Gulli'],
  fruity: ['Фруктовые и гурманские', 'Mevali va shirin'], fresh: ['Свежие и цитрусовые', 'Musaffo va sitrusli'], soft: ['Нежные', 'Mayin'],
  allDiffusers: ['Все диффузоры с палочками', 'Barcha tayoqchali diffuzorlar'], premium: ['Премиальные диффузоры', 'Premium diffuzorlar'],
  holidayFlowers: ['Рождественские ароматические цветы', 'Bayram uchun xushbo‘y gullar'],
  refresh: ['Обновить диффузор', 'Diffuzorni yangilash'], refills: ['Сменные флаконы', 'To‘ldirgichlar'],
  reeds: ['Сменные палочки', 'Almashtiriladigan tayoqchalar'], sprays: ['Спреи для дома', 'Uy uchun spreylar'],
  allHome: ['Все ароматы для дома', 'Uy uchun barcha iforlar'], pillows: ['Спреи для подушек', 'Yostiq spreylari'],
  sachets: ['Ароматические саше', 'Xushbo‘y sashelar'], reed: ['Диффузоры с палочками', 'Tayoqchali diffuzorlar'],
  everyday: ['На каждый день', 'Har kun uchun'], mists: ['Спреи для белья', 'Mato spreylari'],
  detergents: ['Средства для стирки', 'Kir yuvish vositalari'], softeners: ['Кондиционеры для белья', 'Mato yumshatgichlar'],
  allBody: ['Весь уход для тела', 'Tana parvarishi uchun barcha vositalar'], showers: ['Гели для душа', 'Dush gellari'],
  washes: ['Для мытья рук и тела', 'Qo‘l va tana yuvish vositalari'], soaps: ['Твёрдое мыло', 'Qattiq sovun'],
  creams: ['Кремы для рук', 'Qo‘l kremlari'], lotions: ['Лосьоны для тела', 'Tana losyonlari'], oils: ['Сухие масла', 'Quruq moylar'],
  essentials: ['Основной уход', 'Asosiy parvarish'], marLiquid: ['Жидкое марсельское мыло', 'Marsel suyuq sovuni'],
  marBar: ['Твёрдое марсельское мыло', 'Marsel qattiq sovuni'], men: ['Мужской уход для рук и тела', 'Erkaklar uchun qo‘l va tana parvarishi'],
  allPerfume: ['Вся парфюмерия', 'Barcha atirlar'], edp: ['Парфюмерная вода', 'Parfyumeriya suvi'],
  edt: ['Туалетная вода', 'Tualet suvi'], mist: ['Парфюмированные спреи', 'Atirli spreylar'],
  homme: ['Коллекция L’Òme', 'L’Òme to‘plami'], special: ['В подарок', 'Sovg‘a uchun'],
  allLinen: ['Вся коллекция для белья', 'Mato parvarishi to‘plami'], complete: ['Дополнить уход', 'Parvarishni to‘ldirish'],
  families: ['Семейства ароматов', 'Ifor oilalari'], yourSpace: ['Для вашего дома', 'Uyingiz uchun'],
  forYou: ['Для вас', 'Siz uchun'], diff: ['Диффузоры', 'Diffuzorlar']
};

const scents = ['scent', ['floral', 'fruity', 'woody', 'fresh', 'soft']];
const tree = [
  ['gifts', 'calendar-scene', [['holidayShop', ['allHoliday','holidayCandles','holidaySprays','flowers','boxes']], ['pickGift',['advent','low','high']], ['season',['pineCandle','pineSpray','woody']]]],
  ['candles', 'hero-blossom-small'],
  ['diffusers', 'refill-scene', [['diff',['allDiffusers','premium','flowers','holidayFlowers']], ['refresh',['refills','reeds','sprays']], scents]],
  ['home', 'home-fragrance', [['home',['allHome','sprays','pillows','sachets','allCandles','reed']], ['everyday',['linen','mists','detergents','softeners']], scents]],
  ['bath', 'bath-menu', [['bath',['allBody','showers','washes','soaps','creams','lotions','oils']], ['essentials',['marLiquid','marBar','men']], scents]],
  ['perfume', 'perfume-scene', [['perfume',['allPerfume','edp','edt','mist','homme']], scents, ['special',['gifts','advent']]]],
  ['linen', 'linen-care', [['linen',['allLinen','pillows','mists','detergents','softeners','sachets']], scents, ['complete',['allCandles','reed','sprays']]]],
  ['scent', 'scent-menu', [['families',scents[1]], ['yourSpace',['candles','diff','refills','sprays']], ['forYou',['perfume','bath','pillows']]]],
  ['offers'], ['journal']
];

export function menuFor(locale) {
  const t = copy[locale];
  const name = key => labels[key][locale === 'ru' ? 0 : 1];
  const candleGroups = [
    { title: t.catalog.collection, items: Object.entries(t.catalog.collections).map(([type, label]) =>
      ({ label, href: type === 'all' ? 'candles.html' : `candles.html?type=${type}` })) },
    { title: t.filter, items: Object.entries(t.family).map(([family, label]) => ({ label, href: `candles.html?family=${family}` })) },
    { title: t.catalog.discover, items: t.catalog.discoveries }
  ];
  return tree.map(([id, image, groups = []]) => ({
    id, name: name(id), image,
    groups: id === 'candles' ? candleGroups : groups.map(([title, items]) => ({ title: name(title), items: items.map(name) }))
  }));
}

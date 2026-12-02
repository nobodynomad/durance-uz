import { localPrices, sumsFromPence } from './pricing.mjs';

export const holidayIds = ['calendar', 'pine-spray', 'cherry-spray', 'rose-spray'];
export const dailyIds = ['camellia', 'orange-spray', 'jasmine', 'neroli'];
export const giftBudgets = [25, 50].map(pounds => ({ pounds, limit: sumsFromPence(pounds * 100) }));

// Prices are the UK reference offers in pence, including the previous price where applicable.
export const offers = localPrices({
  calendar: { price: 4200, previous: 6000, points: 42 },
  'pine-spray': { family: 'spicy', price: 1680, previous: 2400, points: 17 },
  'cherry-spray': { family: 'fruity', price: 1680, previous: 2400, points: 17 },
  'rose-spray': { family: 'floral', price: 1680, previous: 2400, points: 17 },
  camellia: { price: 2200, points: 22 }, 'orange-spray': { price: 2300, points: 23 },
  jasmine: { price: 2300, points: 23 }, neroli: { price: 4000, points: 40 }
});

export const edition = {
  ru: {
    account: 'Личный кабинет', findCandles: 'Поиск по свечам', resetBudget: 'Сбросить', ribbon: 'Сезон ароматных подарков', ribbonLink: 'Праздничная коллекция',
    cart: 'Корзина', bagEmpty: 'Ваша корзина пока пуста',
    basketAdd: 'В корзину', minus: 'Уменьшить количество', plus: 'Увеличить количество',
    remove: 'Удалить', browse: 'Посмотреть свечи', cartTotal: 'Итого',
    localBasket: 'Товары хранятся в корзине на этом устройстве.',
    hero: ['Рождество с Durance', 'Дом в ожидании праздника', 'Хвоя, пряности и огонь свечи. Выберите аромат для праздничного стола или подарок, который будут открывать весь декабрь', 'Смотреть коллекцию', 'Адвент-календарь'],
    heroAlt: 'Свечи и спреи Durance на золотом подносе под рождественской елью',
    christmas: ['', 'Подарки с ароматом Рождества', 'Адвент-календарь и три спрея для дома — от густой хвои до бархатной вишни', 'Все праздничные идеи'],
    bonus: 'Бонусы', special: 'Спеццена',
    products: {
      calendar: ['Адвент-календарь Durance 2026', '24 дня'],
      'pine-spray': ['Спрей для дома «Под сосной»', '100 мл'], 'cherry-spray': ['Спрей для дома «Бархатная вишня»', '100 мл'],
      'rose-spray': ['Спрей для дома «Роза султана»', '100 мл'], camellia: ['Рефил для диффузора «Белая камелия»', '250 мл'],
      'orange-spray': ['Спрей для дома «Апельсин и корица»', '100 мл'], jasmine: ['Ароматическая свеча «Жасмин»', '180 г'],
      neroli: ['Парфюмерная вода «Цветок апельсина»', '50 мл']
    },
    story: ['Чем пахнет ваше Рождество?', 'Для одного это сосновая ветка у двери, для другого — корица на тёплой кухне. Соберите близких за столом и зажгите свечу с любимым ароматом'],
    seasonTitle: 'Ароматы сезона',
    seasonCards: ['Рождественские свечи', 'Сюрприз на каждый день', 'Тёплый приём'],
    finder: ['По семействам', 'Какой аромат вам ближе?', 'Начните с любимой ноты — цветка, цедры, спелого фрукта, сладости или дерева'],
    families: ['Цветочные', 'Цитрусовые', 'Фруктовые', 'Сладкие', 'Древесные и пряные'],
    refill: ['Любимый аромат', 'Вторая жизнь диффузора', 'Сохраните стеклянный флакон и наполните его снова. Для коллекции Durance есть сменные флаконы с теми же ароматами', 'Посмотреть рефил'],
    world: ['Коллекции Durance', 'Мир ароматов'], worldCards: ['Ароматические свечи', 'Ваш парфюм', 'Уход на каждый день'],
    daily: ['На каждый день', 'Ароматы повседневных ритуалов', 'Поставьте диффузор в прихожей, зажгите свечу к ужину или выберите парфюм для себя', 'Ароматы для дома'],
    advent: ['В ожидании Рождества', 'Декабрь за 24 окошка', 'В адвент-календаре Durance 2026 каждой дате соответствует небольшой ароматный сюрприз', 'Посмотреть календарь'],
    linen: ['Уход за бельём', 'Аромат свежего белья', 'Спреи для подушек, средства для стирки и кондиционеры придают любимым тканям лёгкий аромат', 'Коллекция для белья'],
    gifts: ['Идеи подарков', 'Для тех, кто любит свой дом', 'Свеча для тихого вечера, спрей для комнаты или целый календарь сюрпризов — выбирайте подарок по случаю',
      ...giftBudgets.map(({ limit }) => `Подарки до ${limit.toLocaleString('ru')}\u00a0сумов`), 'Праздничная коллекция'],
    journal: ['Журнал Durance', 'О доме и ароматах', 'Все статьи'],
    articles: [
      ['Уход за бельём', 'Зачем выбирать ароматизированное средство для стирки', 'Как подобрать запах средства, который останется на ткани после стирки'],
      ['Ароматы для дома', 'Куда положить ароматическое саше', 'Шкаф, ящик комода или чемодан — несколько мест для небольшого ароматного конверта'],
      ['Диффузоры и рефилы', 'Диффузор Serenity для спокойного вечера', 'Как выбрать место для диффузора и регулировать интенсивность его аромата']
    ],
    servicesLabel: 'Сервисы для покупателей',
    services: [['Доставка и оплата', 'Способы получения и оплаты заказа'], ['Возврат и обмен', 'Условия возврата покупки'], ['Durance Rewards', 'Программа лояльности']],
    news: ['Новинки и предложения Durance', 'Подписаться', 'Письма от Durance', 'Новости коллекций, идеи подарков и новые ароматы', 'Электронная почта', 'Согласен получать письма Durance. От рассылки можно отписаться в любое время.', 'Подключение рассылки для Узбекистана готовится.', 'Политика конфиденциальности'],
    socials: 'Durance в социальных сетях', about: 'Ароматы из Прованса для дома, тела и белья. Коллекции французского дома Durance в Узбекистане',
    footGroups: [
      ['Информация', ['Способы оплаты', 'Возврат и возмещение', 'О Durance', 'Доставка', 'Конфиденциальность', 'Правила магазина', 'Программа лояльности', 'Условия акций']],
      ['Покупателям', ['Связаться с нами', 'Карта сайта', 'Личный кабинет', 'Отследить заказ', 'Стать партнёром', 'Вход для партнёров']],
      ['Категории', ['Уход за телом', 'Парфюмерия', 'Ароматы для дома', 'Уход за бельём', 'Ароматические свечи', 'Семейства ароматов', 'Журнал']]
    ],
    contacts: 'Контакты Durance UK', hours: 'Пн–пт, 9:30–19:00', reviews: 'Отзывы о Durance UK на Trustpilot',
    company: 'Оператор британского магазина — Imperial RK Ltd, Великобритания, рег. № 10566311.',
    legal: ['Конфиденциальность', 'Правила магазина', 'Настройки cookie']
  },
  uz: {
    account: 'Shaxsiy kabinet', findCandles: 'Shamlarni qidirish', resetBudget: 'Tozalash', ribbon: 'Xushbo‘y sovg‘alar mavsumi', ribbonLink: 'Bayram to‘plami',
    cart: 'Savat', bagEmpty: 'Savatingiz hozircha bo‘sh',
    basketAdd: 'Savatga qo‘shish', minus: 'Miqdorini kamaytirish', plus: 'Miqdorini oshirish',
    remove: 'Olib tashlash', browse: 'Shamlarni ko‘rish', cartTotal: 'Jami',
    localBasket: 'Savatdagi mahsulotlar shu qurilmada saqlanadi.',
    hero: ['Durance bilan Rojdestvo', 'Uyda bayram nafasi', 'Qarag‘ay, ziravorlar va sham yog‘dusi. Bayram dasturxoni uchun ifor yoki butun dekabr davomida ochiladigan sovg‘a tanlang', 'To‘plamni ko‘rish', 'Advent taqvimi'],
    heroAlt: 'Bayram archasi ostidagi oltinrang patnisda Durance shamlari va spreylari',
    christmas: ['', 'Rojdestvo iforli sovg‘alar', 'Advent taqvimi hamda qarag‘ay, olcha va atirgul iforli uchta uy spreyi', 'Bayram uchun g‘oyalar'],
    bonus: 'Bonus', special: 'Maxsus narx',
    products: {
      calendar: ['Durance advent taqvimi 2026', '24 kun'],
      'pine-spray': ['«Qarag‘ay ostida» uy spreyi', '100 ml'], 'cherry-spray': ['«Baxmal olcha» uy spreyi', '100 ml'],
      'rose-spray': ['«Sulton atirguli» uy spreyi', '100 ml'], camellia: ['«Oq kameliya» diffuzor to‘ldirgichi', '250 ml'],
      'orange-spray': ['«Apelsin va dolchin» uy spreyi', '100 ml'], jasmine: ['Yasmin xushbo‘y shami', '180 g'],
      neroli: ['«Apelsin guli» parfyumeriya suvi', '50 ml']
    },
    story: ['Rojdestvo sizga qaysi iforni eslatadi?', 'Kimdir eshik oldidagi qarag‘ay shoxini, kimdir oshxonadan kelgan dolchin hidini eslaydi. Yaqinlaringiz dasturxon atrofida jam bo‘lganda sevimli shamingizni yoqing'],
    seasonTitle: 'Mavsum iforlari',
    seasonCards: ['Bayram shamlari', 'Har kun uchun sovg‘a', 'Iliq kutib olish'],
    finder: ['Ifor oilalari', 'Qaysi ifor sizga yaqin?', 'Gul, sitrus po‘sti, meva, shirinlik yoki yog‘och — yoqtirgan notangizdan boshlang'],
    families: ['Gulli', 'Sitrusli', 'Mevali', 'Shirin', 'Yog‘och va ziravorli'],
    refill: ['Sevimli ifor', 'Diffuzorni yana to‘ldiring', 'Shisha idishingizni saqlang. Durance to‘ldirgichlari bilan tanish ifordan yana bahramand bo‘ling', 'To‘ldirgichni ko‘rish'],
    world: ['Durance to‘plamlari', 'Iforlar olami'], worldCards: ['Xushbo‘y shamlar', 'Sizning atiringiz', 'Kundalik parvarish'],
    daily: ['Har kun uchun', 'Kundalik odatlaringizga ifor', 'Dahlizga diffuzor qo‘ying, kechki ovqatga sham yoqing yoki o‘zingiz uchun atir tanlang', 'Uy iforlari'],
    advent: ['Rojdestvo arafasida', 'Dekabrning 24 tuhfasi', 'Durance 2026 advent taqvimida har bir darcha ortida kichik xushbo‘y sovg‘a kutadi', 'Taqvimni ko‘rish'],
    linen: ['Matolar parvarishi', 'Yangi yuvilgan mato ifori', 'Yostiq spreylari, kir yuvish vositalari va yumshatgichlar sevimli matolaringizga yengil ifor beradi', 'Matolar uchun to‘plam'],
    gifts: ['Sovg‘a g‘oyalari', 'Uyini sevgan inson uchun', 'Sokin oqshom uchun sham, xona spreyi yoki sovg‘alarga to‘la taqvim tanlang',
      ...giftBudgets.map(({ limit }) => `${limit.toLocaleString('uz')}\u00a0so‘mgacha sovg‘alar`), 'Bayram to‘plami'],
    journal: ['Durance jurnali', 'Uy va iforlar haqida', 'Barcha maqolalar'],
    articles: [
      ['Matolar parvarishi', 'Xushbo‘y kir yuvish vositasini nega tanlashadi?', 'Yuvilgandan keyin matoda qoladigan iforni tanlash haqida'],
      ['Uy iforlari', 'Xushbo‘y sasheni qayerga qo‘yish mumkin?', 'Javon, tortma yoki jomadon — kichik xushbo‘y xaltacha uchun bir nechta joy'],
      ['Diffuzor va refillar', 'Sokin oqshom uchun Serenity diffuzori', 'Diffuzorga joy tanlash va uning ifor kuchini sozlash haqida']
    ],
    servicesLabel: 'Xaridorlar uchun xizmatlar',
    services: [['Yetkazib berish va to‘lov', 'Buyurtmani olish va to‘lash usullari'], ['Qaytarish va almashtirish', 'Xaridni qaytarish shartlari'], ['Durance Rewards', 'Sodiqlik dasturi']],
    news: ['Durance yangiliklari va takliflari', 'Obuna bo‘lish', 'Durance xatlari', 'Yangi to‘plamlar, sovg‘a g‘oyalari va iforlar haqida', 'Elektron pochta', 'Durance xatlarini olishga roziman. Istalgan vaqtda obunani bekor qilish mumkin.', 'O‘zbekiston uchun xabarnoma xizmati tayyorlanmoqda.', 'Maxfiylik siyosati'],
    socials: 'Durance ijtimoiy tarmoqlarda', about: 'Provansdan uy, tana va matolar uchun iforlar. Fransuz brendi Durance to‘plamlari O‘zbekistonda',
    footGroups: [
      ['Ma’lumot', ['To‘lov usullari', 'Qaytarish va to‘lovni qoplash', 'Durance haqida', 'Yetkazib berish', 'Maxfiylik', 'Do‘kon qoidalari', 'Sodiqlik dasturi', 'Aksiya shartlari']],
      ['Xaridorlarga', ['Biz bilan bog‘lanish', 'Sayt xaritasi', 'Shaxsiy kabinet', 'Buyurtmani kuzatish', 'Hamkor bo‘lish', 'Hamkorlar uchun kirish']],
      ['Toifalar', ['Tana parvarishi', 'Parfyumeriya', 'Uy iforlari', 'Matolar parvarishi', 'Xushbo‘y shamlar', 'Ifor oilalari', 'Jurnal']]
    ],
    contacts: 'Durance UK bilan aloqa', hours: 'Du–ju, 9:30–19:00', reviews: 'Trustpilot’da Durance UK sharhlari',
    company: 'Britaniya do‘konining operatori — Imperial RK Ltd, Buyuk Britaniya. Ro‘yxat raqami 10566311.',
    legal: ['Maxfiylik', 'Do‘kon qoidalari', 'Cookie sozlamalari']
  }
};

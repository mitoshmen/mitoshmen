// Квартира: что продаётся и почём. Один список и для экрана, и для сервера: он продаёт и проверяет купленное.
// Обстановка — по числу на каждую ячейку SLOTS; ноль — пусто или как от застройщика. Купленное переезжает вместе с хозяином.
export const SLOTS = [
  { id: 'sofa', title: 'Диван', items: [['Пусто'], ['Прямой', 120], ['Угловой', 350], ['Кожаный', 700]] },
  { id: 'tv', title: 'Телевизор', items: [['Пусто'], ['На тумбе', 150], ['Во всю стену', 500], ['С камином', 900]] },
  { id: 'bed', title: 'Кровать', items: [['Пусто'], ['Простая', 120], ['Мягкая', 400], ['С подсветкой', 900]] },
  { id: 'kitchen', title: 'Кухня', items: [['Пусто'], ['Белая', 250], ['Дубовая', 500], ['Чёрная с островом', 1100]] },
  { id: 'table', title: 'Стол', items: [['Пусто'], ['Со стульями', 120], ['Мраморный', 350], ['Дастархан', 400]] },
  { id: 'corner', title: 'У окна', items: [['Пусто'], ['Книги и кресло', 200], ['Компьютер', 500], ['Рояль', 1500]] },
  { id: 'rug', title: 'Ковёр', items: [['Пусто'], ['Серый', 60], ['Пушистый', 180], ['Сырмақ', 350]] },
  { id: 'lamp', title: 'Свет', items: [['Лампочка'], ['Торшер', 80], ['Шары', 300], ['Шаңырақ', 800]] },
  { id: 'plant', title: 'Растения', items: [['Пусто'], ['Фикус', 50], ['Три горшка', 150], ['Зимний сад', 400]] },
  { id: 'decor', title: 'На стену', items: [['Пусто'], ['Картина', 80], ['Домбыра', 250], ['Неон', 300]] },
  { id: 'walls', title: 'Стены', items: [['Белые'], ['Тёплые', 100, 0xd9c3a5], ['Зелёные', 150, 0x35513f], ['Графит', 150, 0x4a4e57], ['Кирпич', 300, 0xa8604a]] },
  { id: 'floor', title: 'Пол', items: [['Ламинат', 0, 0xb99a74], ['Дуб ёлочкой', 200, 0x9a6b3f], ['Бетон', 150, 0x8f9194], ['Мрамор', 450, 0xe9e6e0]] },
];
// жилые комплексы и частные дома (со своим названием). Названия комплексов — drive/places.js, окна и двери — almaty/flats.json.
// Новые дописывать только в конец: номер в списке хранится у игроков
export const HOMES = [
  ['zhastar', 400], ['vostochny', 500], ['eurasia', 600], ['arai', 700], ['apple_town', 900], ['terra', 1000],
  ['mega_towers', 1200], ['kausar', 1300], ['metropole', 1800], ['samal_deluxe', 2200], ['alfarabi27', 3000], ['exclusive_res', 5000],
  ['dom_nikolaev', 1500, 'Дом у Николаева'], ['dom_prokofiev', 2000, 'Дом у Прокофьева'], ['dom_nurpeisov', 2600, 'Дом у Нурпеисова'],
  ['dom_sandyktas', 3600, 'Дом у Сандыктаса'], ['dom_azerbaev', 5500, 'Дом у Азербаева'], ['dom_olympic', 7000, 'Дом у Олимпийской'],
].map(([id, price, house]) => ({ id, price, house }));
export const SPOTS = 20; // квартир в каждом комплексе, домов на каждой улице
export const EMPTY = SLOTS.map(() => 0);
export const SHOW = [2, 2, 2, 2, 1, 1, 2, 2, 2, 1, 1, 1]; // показная квартира
// где стоит комната в городской сцене; всё левее WEST — квартира
export const ROOM = { x: -400, z: 0, w: 14.95, d: 11.05, h: 3.9 }, WEST = -300;

const good = (slot, item) => Number.isInteger(slot) && Number.isInteger(item) && item > 0 && !!SLOTS[slot]?.items[item];
export const owns = (own, slot, item) => item === 0 || (good(slot, item) && ((own?.[slot] ?? 0) >> item) % 2 === 1);
export const priceOf = (slot, item) => (good(slot, item) ? SLOTS[slot].items[item][1] : 0);

// flat = { jk, n, own: маски купленного, set: что стоит }; jk −1 — квартиры нет
export function cleanFlat(f) {
  const own = SLOTS.map((s, i) => (Number.isInteger(f?.own?.[i]) ? f.own[i] & ((2 << (s.items.length - 1)) - 2) : 0));
  const set = SLOTS.map((_, i) => (good(i, f?.set?.[i]) && owns(own, i, f.set[i]) ? f.set[i] : 0));
  const jk = Number.isInteger(f?.jk) && HOMES[f.jk] ? f.jk : -1;
  return { jk, n: jk >= 0 && Number.isInteger(f.n) && f.n >= 0 && f.n < SPOTS ? f.n : 0, own, set };
}
// цена переезда: прежняя квартира засчитывается целиком
export const moveCost = (flat, jk) => HOMES[jk].price - (HOMES[flat?.jk]?.price ?? 0);
export function buyFlat(flat, coins, jk, n = 0) {
  if (!Number.isInteger(jk) || !HOMES[jk]) return { error: 'Такого дома нет' };
  if (flat?.jk === jk) return { error: 'Вы уже живёте здесь' };
  const price = moveCost(flat, jk);
  if (coins < price) return { error: `Не хватает тенге: нужно ${price} ₸. Заработайте в такси, доставке или на гонках` };
  return { price, flat: { ...cleanFlat(flat), jk, n } };
}
// поставить вещь; незнакомую сначала покупают
export function furnish(flat, coins, slot, item) {
  if (!(flat?.jk >= 0)) return { error: 'Сначала купите жильё' };
  if (item !== 0 && !good(slot, item)) return { error: 'Такой вещи нет' };
  if (!Number.isInteger(slot) || !SLOTS[slot]) return { error: 'Такой вещи нет' };
  const mine = owns(flat.own, slot, item), price = mine ? 0 : priceOf(slot, item);
  if (coins < price) return { error: `Не хватает тенге: нужно ${price} ₸` };
  const next = cleanFlat(flat);
  if (item) next.own[slot] |= 1 << item;
  next.set[slot] = item;
  return { price, flat: next };
}

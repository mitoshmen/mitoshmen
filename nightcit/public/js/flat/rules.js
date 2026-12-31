// Квартира: что продаётся и почём. Один список и для экрана, и для сервера: он продаёт и проверяет купленное.
// Обстановка — по числу на каждую ячейку SLOTS; ноль — пусто или как от застройщика. Купленное переезжает вместе с хозяином.
import { BACK, charge, refund, tg } from '../money.js';
export const SLOTS = [
  { id: 'sofa', title: 'Диван', items: [['Пусто'], ['Прямой', 3600], ['Угловой', 10500], ['Кожаный', 21000]] },
  { id: 'tv', title: 'Телевизор', items: [['Пусто'], ['На тумбе', 4500], ['Во всю стену', 15000], ['С камином', 27000]] },
  { id: 'bed', title: 'Кровать', items: [['Пусто'], ['Простая', 3600], ['Мягкая', 12000], ['С подсветкой', 27000]] },
  { id: 'kitchen', title: 'Кухня', items: [['Пусто'], ['Белая', 7500], ['Дубовая', 15000], ['Чёрная с островом', 33000]] },
  { id: 'table', title: 'Стол', items: [['Пусто'], ['Со стульями', 3600], ['Мраморный', 10500], ['Дастархан', 12000]] },
  { id: 'corner', title: 'У окна', items: [['Пусто'], ['Книги и кресло', 6000], ['Компьютер', 15000], ['Рояль', 45000]] },
  { id: 'rug', title: 'Ковёр', items: [['Пусто'], ['Серый', 1800], ['Пушистый', 5400], ['Сырмақ', 10500]] },
  { id: 'lamp', title: 'Свет', items: [['Лампочка'], ['Торшер', 2400], ['Шары', 9000], ['Шаңырақ', 24000]] },
  { id: 'plant', title: 'Растения', items: [['Пусто'], ['Фикус', 1500], ['Три горшка', 4500], ['Зимний сад', 12000]] },
  { id: 'decor', title: 'На стену', items: [['Пусто'], ['Картина', 2400], ['Домбыра', 7500], ['Неон', 9000]] },
  { id: 'walls', title: 'Стены', items: [['Белые'], ['Тёплые', 3000, 0xd8cab6], ['Зелёные', 4500, 0x35513f], ['Графит', 4500, 0x4a4e57], ['Кирпич', 9000, 0xa8604a]] },
  { id: 'floor', title: 'Пол', items: [['Ламинат', 0, 0xb99a74], ['Дуб ёлочкой', 6000, 0x9a6b3f], ['Бетон', 4500, 0x8f9194], ['Мрамор', 13500, 0xe9e6e0]] },
];
// жилые комплексы и частные дома (со своим названием). Названия комплексов — drive/places.js, окна и двери — <город>/flats.json.
// Новые дописывать только в конец: номер в списке хранится у игроков
// второе число — цена: настоящая в этих городах, делённая на 50, как и у машин (money.js)
// третье число — класс (CLASSES): от него отделка, планировка и вид комнаты
export const HOMES = [
  ['zhastar', 480_000, 0], ['vostochny', 520_000, 0], ['eurasia', 580_000, 0], ['arai', 700_000, 1], ['apple_town', 780_000, 1], ['terra', 860_000, 1],
  ['mega_towers', 980_000, 1], ['kausar', 1_400_000, 2], ['metropole', 1_700_000, 2], ['samal_deluxe', 2_200_000, 2], ['alfarabi27', 3_600_000, 3], ['exclusive_res', 5_500_000, 3],
  ['dom_nikolaev', 1_300_000, 4, 'Дом у Николаева'], ['dom_prokofiev', 1_600_000, 4, 'Дом у Прокофьева'], ['dom_nurpeisov', 2_400_000, 4, 'Дом у Нурпеисова'],
  ['dom_sandyktas', 3_500_000, 5, 'Дом у Сандыктаса'], ['dom_azerbaev', 6_500_000, 5, 'Дом у Азербаева'], ['dom_olympic', 9_500_000, 5, 'Дом у Олимпийской'],
  ['zhagalau', 460_000, 0, '', 'astana'], ['expo_residence', 560_000, 0, '', 'astana'], ['expo_boulevard', 760_000, 1, '', 'astana'], ['highvill', 900_000, 1, '', 'astana'],
  ['infinity', 1_600_000, 2, '', 'astana'], ['highvill_ishim', 2_000_000, 2, '', 'astana'], ['viva_plaza', 3_800_000, 3, '', 'astana'],
  ['dom_zengir', 1_700_000, 4, 'Дом на Зеңгір', 'astana'], ['dom_beisekova', 6_800_000, 5, 'Дом у Бейсековой', 'astana'],
  ['medina', 250_000, 0, '', 'shymkent'], ['tamerlan', 460_000, 1, '', 'shymkent'], ['firkan', 900_000, 2, '', 'shymkent'],
  ['dom_tolstoy', 900_000, 4, 'Дом у Толстого', 'shymkent'], ['dom_tauke', 3_800_000, 5, 'Дом у Тәуке хана', 'shymkent'],
  ['atshabar', 260_000, 0, '', 'taraz'], ['dom_koshek', 640_000, 4, 'Дом у Көшек батыра', 'taraz'], ['dom_abdusattarov', 580_000, 4, 'Дом у Абдусаттарова', 'turkistan'],
].map(([id, price, cls, house, town = 'almaty']) => ({ id, price, cls, house, town }));
export const CLASSES = ['Эконом', 'Комфорт', 'Бизнес', 'Элит', 'Дом', 'Особняк'];
export const SPOTS = 20; // квартир в каждом комплексе, домов на каждой улице
export const EMPTY = SLOTS.map(() => 0);
// показная квартира каждого класса; с такой мебелью её и продают
export const SHOWS = [
  [1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0], [2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 0], [2, 2, 2, 2, 2, 2, 1, 2, 2, 1, 0, 1],
  [3, 2, 3, 3, 2, 3, 2, 2, 2, 1, 0, 3], [2, 1, 2, 2, 1, 1, 3, 1, 2, 2, 0, 1], [3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 0, 3],
];
export const classOfHome = (jk) => HOMES[jk]?.cls ?? 1;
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
export const moveBack = (flat, jk) => Math.floor((-moveCost(flat, jk) * BACK) / 10) * 10; // сколько вернут при переезде в дом попроще
export const moveCost = (flat, jk) => HOMES[jk].price - (HOMES[flat?.jk]?.price ?? 0);
// жильё продают с мебелью по классу; своё, что уже стоит, хозяин перевозит
export function furnishedAt(flat, jk, n) {
  const next = { ...cleanFlat(flat), jk, n };
  SHOWS[HOMES[jk].cls].forEach((item, slot) => {
    if (next.set[slot] || !item) return;
    next.own[slot] |= 1 << item;
    next.set[slot] = item;
  });
  return next;
}
// p = { flat, coins, debt }: переезд сразу или в кредит. Возвращает { price } или { error }
export function moveIn(p, jk, n = 0, credit = false) {
  if (!Number.isInteger(jk) || !HOMES[jk]) return { error: 'Такого дома нет' };
  if (p.flat?.jk === jk) return { error: 'Вы уже живёте здесь' };
  const price = moveCost(p.flat, jk);
  if (price > 0) {
    const bad = charge(p, price, credit === true);
    if (bad) return bad;
  } else refund(p, moveBack(p.flat, jk)); // переезд в дом попроще: разницу возвращают как при срочной продаже
  p.flat = furnishedAt(p.flat, jk, n);
  return { price };
}
// поставить вещь; незнакомую сначала покупают
export function furnish(flat, coins, slot, item) {
  if (!(flat?.jk >= 0)) return { error: 'Сначала купите жильё' };
  if (item !== 0 && !good(slot, item)) return { error: 'Такой вещи нет' };
  if (!Number.isInteger(slot) || !SLOTS[slot]) return { error: 'Такой вещи нет' };
  const mine = owns(flat.own, slot, item), price = mine ? 0 : priceOf(slot, item);
  if (coins < price) return { error: `Не хватает тенге: нужно ${tg(price)}` };
  const next = cleanFlat(flat);
  if (item) next.own[slot] |= 1 << item;
  next.set[slot] = item;
  return { price, flat: next };
}

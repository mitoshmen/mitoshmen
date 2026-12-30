// Тюнинг: что бывает и сколько стоит. Один список и для экрана, и для сервера: он продаёт и проверяет купленное.
// Сборка машины — девять чисел по порядку SLOTS; ноль — как с завода. Купленное подходит ко всем машинам.
import { tg } from '../money.js';
export const SLOTS = [
  { id: 'rims', title: 'Диски', items: [['Заводские'], ['Тор', 8000], ['Бес сәуле', 10000], ['Құйын', 12000], ['Аша', 14000], ['Шаңырақ', 24000]] },
  { id: 'metal', title: 'Цвет дисков', items: [['Заводской'], ['Белый', 2000, 0xf2f3f5], ['Чёрный', 3000, 0x101114], ['Бронза', 4000, 0x8a5a2c], ['Красный', 5000, 0xb3121f], ['Золото', 8000, 0xd9a441]] },
  { id: 'tint', title: 'Тонировка', items: [['Нет'], ['Лёгкая', 2000], ['Тёмная', 4000], ['Глухая', 6000]] },
  { id: 'drop', title: 'Посадка', items: [['Заводская'], ['−3 см', 3000], ['−5 см', 6000], ['−8 см', 10000]] },
  { id: 'pipe', title: 'Выхлоп', items: [['Заводской'], ['Хром', 4000], ['Двойной', 10000], ['Прямоток', 20000]] },
  { id: 'neon', title: 'Неон', items: [['Нет'], ['Синий', 8000, 0x1f6bff], ['Красный', 8000, 0xff1c2c], ['Зелёный', 8000, 0x18ff62], ['Фиолетовый', 8000, 0xa02cff], ['Бирюза', 8000, 0x10e8e0], ['Радуга', 30000, 0xffffff]] },
  { id: 'film', title: 'Плёнка', items: [['Глянец'], ['Мат', 6000], ['Перламутр', 18000], ['Хром', 30000]] },
  { id: 'wing', title: 'Спойлер', items: [['Нет'], ['Губа', 4000], ['Спорт', 10000], ['Трасса', 18000]] },
  { id: 'tyres', title: 'Шины', items: [['Заводские'], ['Шипованные', 12000], ['Грязевые', 28000], ['Вездеходные', 60000]] },
];
// шины: во сколько раз колесо больше, на сколько поднят кузов, проходимость по снегу, доля льда и сколько отнимают от скорости на асфальте
export const TYRES = [
  { size: 1, lift: 0, off: 0, ice: 1, slow: 1 },
  { size: 1.04, lift: 0.015, off: 0.25, ice: 0.62, slow: 1 },
  { size: 1.13, lift: 0.06, off: 0.6, ice: 0.8, slow: 0.93 },
  { size: 1.285, lift: 0.15, off: 0.92, ice: 0.72, slow: 0.82 },
];
export const RAINBOW = 6, DROP = [0, 0.03, 0.05, 0.08], GLASS = [0.66, 0.8, 0.9, 0.97];
export const STOCK = SLOTS.map(() => 0);
export const COLORS = ['#1d4fa8', '#e9ecf2', '#0a0a0c', '#b3121f', '#9a9da3', '#2a9d8f', '#e08a1e', '#0f3d2e', '#5b1a8c', '#d9b43a', '#e5548f', '#3aa7e0', '#5a2d1a', '#46494f', '#7a0f24', '#8bc34a'];

const good = (slot, item) => Number.isInteger(slot) && Number.isInteger(item) && item > 0 && !!SLOTS[slot]?.items[item];
// owned — маска купленного на каждую ячейку
export const owns = (owned, slot, item) => item === 0 || (good(slot, item) && ((owned?.[slot] ?? 0) >> item) % 2 === 1);
export const cleanOwned = (v) => SLOTS.map((s, i) => (Array.isArray(v) && Number.isInteger(v[i]) ? v[i] & ((2 << (s.items.length - 1)) - 2) : 0));
// чужую или неверную деталь заменяет заводской; null — всё с завода
export function fitted(build, owned) {
  if (!Array.isArray(build)) return null;
  const out = SLOTS.map((_, i) => (good(i, build[i]) && (!owned || owns(owned, i, build[i])) ? build[i] : 0));
  return out.some(Boolean) ? out : null;
}
export const priceOf = (slot, item) => (good(slot, item) ? SLOTS[slot].items[item][1] : 0);
// покупка: { price, owned } или { error }
export function buy(owned, coins, slot, item) {
  if (!good(slot, item)) return { error: 'Такой детали нет' };
  if (owns(owned, slot, item)) return { error: 'Эта деталь уже ваша' };
  const price = priceOf(slot, item);
  if (coins < price) return { error: `Не хватает тенге: нужно ${tg(price)}. Заработайте в такси, доставке или на дрифте` };
  const next = cleanOwned(owned);
  next[slot] |= 1 << item;
  return { price, owned: next };
}

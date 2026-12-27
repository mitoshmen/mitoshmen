// Тюнинг: что бывает и сколько стоит. Один список и для экрана, и для сервера: он продаёт и проверяет купленное.
// Сборка машины — восемь чисел по порядку SLOTS; ноль — как с завода. Купленное подходит ко всем машинам.
export const SLOTS = [
  { id: 'rims', title: 'Диски', items: [['Заводские'], ['Тор', 400], ['Бес сәуле', 500], ['Құйын', 600], ['Аша', 700], ['Шаңырақ', 1200]] },
  { id: 'metal', title: 'Цвет дисков', items: [['Заводской'], ['Белый', 100, 0xf2f3f5], ['Чёрный', 150, 0x101114], ['Бронза', 200, 0x8a5a2c], ['Красный', 250, 0xb3121f], ['Золото', 400, 0xd9a441]] },
  { id: 'tint', title: 'Тонировка', items: [['Нет'], ['Лёгкая', 100], ['Тёмная', 200], ['Глухая', 300]] },
  { id: 'drop', title: 'Посадка', items: [['Заводская'], ['−3 см', 150], ['−5 см', 300], ['−8 см', 500]] },
  { id: 'pipe', title: 'Выхлоп', items: [['Заводской'], ['Хром', 200], ['Двойной', 500], ['Прямоток', 1000]] },
  { id: 'neon', title: 'Неон', items: [['Нет'], ['Синий', 400, 0x1f6bff], ['Красный', 400, 0xff1c2c], ['Зелёный', 400, 0x18ff62], ['Фиолетовый', 400, 0xa02cff], ['Бирюза', 400, 0x10e8e0], ['Радуга', 1500, 0xffffff]] },
  { id: 'film', title: 'Плёнка', items: [['Глянец'], ['Мат', 300], ['Перламутр', 900], ['Хром', 1500]] },
  { id: 'wing', title: 'Спойлер', items: [['Нет'], ['Губа', 200], ['Спорт', 500], ['Трасса', 900]] },
];
export const RAINBOW = 6, DROP = [0, 0.03, 0.05, 0.08], GLASS = [0.5, 0.72, 0.88, 0.97];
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
  if (coins < price) return { error: `Не хватает тенге: нужно ${price} ₸. Заработайте в такси, доставке или на дрифте` };
  const next = cleanOwned(owned);
  next[slot] |= 1 << item;
  return { price, owned: next };
}

// Объявления и аукцион: что продают, почём и по каким правилам. Один список и для телефона, и для сервера (lib/market.js).
import { BACK, BUSINESS, GARAGE, classOf, cleanBiz, ownsCar, priceOfCar } from './money.js';
import { HOMES } from './flat/rules.js';

export const RANGE = [0.5, 1.5]; // за сколько от цены салона можно просить
export const OWN = 6; // своих объявлений сразу
const TEN = 1000, round = (v) => Math.round(v / TEN) * TEN;
export const TYPES = ['car', 'home', 'biz'];

// цена новой вещи: от неё считаем всё остальное. what — модель машины, номер дома или номер бизнеса
export function worth(type, what) {
  if (type === 'car') return Object.hasOwn(GARAGE, what) ? priceOfCar(what) : 0;
  if (type === 'home') return HOMES[what]?.price ?? 0;
  return type === 'biz' ? BUSINESS[what]?.price ?? 0 : 0;
}
export const quick = (type, what) => Math.floor((worth(type, what) * BACK) / 10) * 10; // срочный выкуп
export const fair = (type, what, price) => Number.isInteger(price) && price >= worth(type, what) * RANGE[0] && price <= worth(type, what) * RANGE[1];
export function has(p, type, what) {
  if (type === 'car') return !!worth('car', what) && ownsCar(p.cars ?? [], what);
  if (type === 'home') return p.flat?.jk === what;
  return type === 'biz' && Number.isInteger(what) && !!BUSINESS[what] && !!(cleanBiz(p.biz)[0] >> what & 1);
}

// ---------- объявления жителей: каждый день новые, у всех одинаковые ----------
export const dayOf = (now) => Math.floor((now + 5 * 3600e3) / 86400e3);
function dice(seed) { // простой счётчик случайностей
  let s = (seed * 2654435761) >>> 0;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
}
export const NAMES = ['Нурлан', 'Асель', 'Ерлан', 'Динара', 'Тимур', 'Айгерим', 'Марат', 'Гульнара', 'Данияр', 'Сергей', 'Жанна', 'Бауыржан', 'Ольга', 'Руслан', 'Мадина', 'Арман', 'Виктор', 'Сауле'];
const CARS = ['Один хозяин, не бита', 'Срочно, нужны деньги', 'Хозяйка ездила на работу', 'Сел и поехал', 'Новая резина, масло менял', 'Торг у капота', 'Меняю на жильё с доплатой', 'Салон чистый, не курили', 'Есть рыжики на порогах', 'Ездили в горы, зато не в пробках'];
const HOUSES = ['Тёплая, окна во двор', 'Рядом школа и магазин', 'Вид на горы', 'Ремонт свежий, мебель остаётся', 'Хозяин, без посредников', 'Соседи тихие', 'Срочная продажа из-за переезда'];
const SHOPS = ['Продаю готовый бизнес с работниками', 'Место проходное, клиенты постоянные', 'Уезжаю, отдам дешевле', 'Всё оборудование остаётся'];
const pick = (list, r) => list[Math.floor(r() * list.length)];
export function local(town, now) {
  const day = dayOf(now), out = [], seed = [...town].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) + day * 97;
  const add = (type, n, all, texts, from, to) => {
    const r = dice(seed + type.length * 1013 + n), left = [...all];
    for (let i = 0; i < n && left.length; i++) {
      const what = left.splice(Math.floor(r() * left.length), 1)[0], price = round(worth(type, what) * (from + r() * (to - from)));
      out.push({ id: `${type}-${day}-${what}`, type, what, price, name: pick(NAMES, r), text: pick(texts, r), at: Math.floor(r() * 22), ...(type === 'car' && { year: 2024 - Math.floor(r() * 7) - (classOf(what) ? 0 : 4), km: Math.round(20 + r() * 180) }) });
    }
  };
  add('car', 12, Object.keys(GARAGE).filter((k) => priceOfCar(k)), CARS, 0.74, 1.02);
  add('home', 4, HOMES.map((h, i) => (h.town === town ? i : -1)).filter((i) => i >= 0), HOUSES, 0.88, 1.04);
  add('biz', 2, BUSINESS.map((b, i) => (b.town ? -1 : i)).filter((i) => i >= 0), SHOPS, 0.84, 1);
  return out;
}

// ---------- аукцион ----------
export const AUCTION = { long: 75, pause: 25, late: 9, start: 0.45 }; // секунды: торги, перерыв, продление в конце
export const step = (price) => Math.max(1000, Math.ceil((price * 0.04) / TEN) * TEN);
export const LOT_PLATES = ['777 AAA', '001 KZT', '100 QAZ', '555 SSS', '007 ALA', '888 BBB', '222 TOI', '999 QZQ', '111 KKZ', '700 ALM'];

// Путь игрока: цели одна за другой, от первой поездки до ресторана за границей. Один список и для экрана, и для сервера: он проверяет и платит.
import { BUSINESS, LIMIT, classOf, levelOf, priceOfCar, tg } from './money.js';

const count = (mask) => BUSINESS.reduce((n, b, i) => n + (!b.town && mask >> i & 1), 0);
const own = (p) => p.cars.filter((k) => priceOfCar(k));
// p = { work — сданных заказов, cars, jk, biz, debt, been — виза есть, gifts — салютов городу, seen — был ли за границей }
// have — сколько уже есть, need — сколько надо
export const STEPS = [
  { id: 'work', title: 'Первый заработок', text: 'Сдайте три заказа: такси, доставка или переезд', prize: 10_000, need: 3, have: (p) => p.work },
  { id: 'car', title: 'Своя машина', text: 'Купите машину в гараже, можно в кредит', prize: 15_000, need: 1, have: (p) => own(p).length },
  { id: 'home', title: 'Свой угол', text: 'Купите квартиру или дом, можно в ипотеку', prize: 25_000, need: 1, have: (p) => (p.jk >= 0 ? 1 : 0) },
  { id: 'pro', title: 'Свой человек в городе', text: 'Сдайте двадцать заказов', prize: 30_000, need: 20, have: (p) => p.work },
  { id: 'biz', title: 'Первое дело', text: 'Откройте бизнес: касса копится и без вас', prize: 40_000, need: 1, have: (p) => count(p.biz[0]) },
  { id: 'class', title: 'Бизнес-класс', text: 'Купите машину бизнес-класса: на ней открыт трансфер', prize: 60_000, need: 1, have: (p) => own(p).filter((k) => classOf(k) === 2).length },
  { id: 'three', title: 'Предприниматель', text: 'Три бизнеса и ни одного кредита', prize: 120_000, need: 3, have: (p) => Math.min(p.debt > 0 ? 2 : 3, count(p.biz[0])) },
  { id: 'net', title: 'Сеть точек', text: 'Развейте любой бизнес до последней ступени', prize: 150_000, need: 2, have: (p) => Math.max(...BUSINESS.map((_, i) => (p.biz[0] >> i & 1 ? levelOf(p.biz, i) : 0))) },
  { id: 'fly', title: 'За границу', text: 'Оформите визу и слетайте в Дубай', prize: 200_000, need: 1, have: (p) => (p.seen ? 1 : 0) },
  { id: 'abroad', title: 'Дело за границей', text: 'Откройте ресторан в Дубае', prize: 400_000, need: 1, have: (p) => (p.biz[0] >> BUSINESS.findIndex((b) => b.town) & 1) },
  { id: 'gift', title: 'Меценат', text: 'Подарите городу салют: его увидят все', prize: 0, need: 1, have: (p) => p.gifts },
];
export const progress = (p) => { // { step, title, have, need, done } или null — путь пройден
  const s = STEPS[p.step];
  if (!s) return null;
  const have = Math.min(s.need, Number(s.have(p)) || 0);
  return { ...s, n: p.step, have, done: have >= s.need };
};
export function claim(p) {
  const now = progress(p);
  if (!now) return { error: 'Путь уже пройден' };
  if (!now.done) return { error: `Ещё не готово: ${now.have} из ${now.need}` };
  p.step++;
  p.coins = Math.min(LIMIT, p.coins + now.prize);
  return { sum: now.prize, n: now.n };
}
// кем стал: подпись в городе
export const RANKS = [[0, 'Новичок'], [2, 'Водитель'], [5, 'Хозяин'], [7, 'Предприниматель'], [9, 'Магнат'], [11, 'Легенда QALA']];
export const rank = (step) => RANKS.findLast(([from]) => step >= from)[1];

// ---------- за границу ----------
export const VISA = 60_000, TICKET = 25_000, SALUTE = 150_000;
export const ticket = (p) => TICKET + (p.been ? 0 : VISA);
export function fly(p, abroad) {
  const price = ticket(p);
  if (!abroad) return { error: 'Туда не летаем' };
  if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}: нужны виза и билет` };
  p.coins -= price;
  p.been = 1;
  return { price };
}
export function salute(p, now) {
  if (now - (p.lit ?? 0) < 60_000) return { error: 'Салют ещё идёт' };
  if (p.coins < SALUTE) return { error: `Не хватает ${tg(SALUTE - p.coins)}` };
  p.coins -= SALUTE;
  p.lit = now;
  p.gifts = Math.min(999, p.gifts + 1);
  return { price: SALUTE };
}
// запись в кошельке: [заказов, ступень, виза, был за границей, салютов]
export const packPath = (p) => [p.work, p.step, p.been, p.seen, p.gifts];
export function cleanPath(a) {
  const v = (i, max) => (Number.isInteger(a?.[i]) && a[i] > 0 ? Math.min(max, a[i]) : 0);
  return { work: v(0, 1e6), step: v(1, STEPS.length), been: v(2, 1), seen: v(3, 1), gifts: v(4, 999) };
}

// Карты, рассрочка и техника. Один список и для экрана, и для сервера. Деньги игровые, номера карт выдуманные: видно только четыре цифры.
import { LIMIT, tg } from './money.js';

export const BANKS = {
  kaspi: { title: 'Каспий', cards: [{ id: 'altyn', title: 'Алтын' }, { id: 'qyzyl', title: 'Қызыл' }] },
  fridom: { title: 'Freedom', cards: [{ id: 'dala', title: 'Дала' }, { id: 'tun', title: 'Түн' }] },
};
const NAMES = Object.keys(BANKS);
export const DESIGN = 1_000; // сменить рисунок карты; первая карта бесплатно

// техника: цены настоящие, делённые на 50, как у машин. tip — прибавка к заказам: на хорошем телефоне их видно раньше
export const PHONES = [
  { id: 'qarapaiym', title: 'Қарапайым 5', about: 'кнопки большие, батарея на неделю', price: 1_200, tip: 0.01 },
  { id: 'bars', title: 'Барс А36', about: 'лучший за свои деньги', price: 3_600, tip: 0.03 },
  { id: 'tulpar', title: 'Тұлпар 15', about: 'камера на 108 Мп', price: 7_500, tip: 0.05 },
  { id: 'alma', title: 'Алма 17 Про', about: 'титан, три камеры', price: 14_000, tip: 0.08 },
  { id: 'samruq', title: 'Самұрық Флип', about: 'складывается пополам', price: 19_000, tip: 0.1 },
];

// ---------- карта ----------
// cards = [рисунок, четыре цифры] у каждого банка или null
const cleanCard = (c, bank) => (Array.isArray(c) && Number.isInteger(c[0]) && BANKS[bank].cards[c[0]] && /^\d{4}$/.test(c[1]) ? [c[0], c[1]] : null);
export const cleanCards = (raw) => Object.fromEntries(NAMES.map((bank, i) => [bank, cleanCard(raw?.[bank] ?? raw?.[i], bank)]));
export const packCards = (cards) => (cards && NAMES.some((b) => cards[b]) ? NAMES.map((b) => cards[b] ?? 0) : null);
export function issue(p, bank, design, tail) {
  if (!Object.hasOwn(BANKS, bank) || !Number.isInteger(design) || !BANKS[bank].cards[design]) return { error: 'Такой карты нет' };
  if (!p.sim) return { error: 'Сначала возьмите симку: карта привязана к номеру' };
  const had = p.cards[bank], price = had ? DESIGN : 0;
  if (had?.[0] === design) return { error: 'Эта карта уже у вас' };
  if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}` };
  p.coins -= price;
  p.cards = { ...p.cards, [bank]: [design, had?.[1] ?? tail] };
  return { price, bank };
}

// ---------- рассрочка: без переплаты, платёж раз в сутки ----------
// plans = [что, сколько осталось, сколько платежей]. Red — три платежа, рассрочка — двенадцать
export const WAYS = { red: { title: 'Red', parts: 3, top: 30_000 }, plan: { title: 'Рассрочка', parts: 12, top: 150_000 } };
const KEYS = Object.keys(WAYS), MOST = 8, LATE = 0.02;
export const cleanPlans = (raw) => (Array.isArray(raw) ? raw : []).slice(0, MOST).map((v) => [KEYS.includes(v?.[0]) ? v[0] : 'plan', String(v?.[1] ?? '').slice(0, 24), Math.min(LIMIT, Math.floor(v?.[2])), Math.max(1, Math.min(12, Math.floor(v?.[3]) || 1))]).filter((v) => v[2] > 0);
export const owes = (plans, way) => plans.reduce((sum, v) => sum + (!way || v[0] === way ? v[2] : 0), 0);
export const partOf = ([, , left, parts]) => Math.ceil(left / parts);
export const today = (plans) => plans.reduce((sum, v) => sum + partOf(v), 0);
// заплатить: how — card, red или plan. null — получилось
export function settle(p, title, price, how = 'card') {
  if (!Object.hasOwn(WAYS, how)) {
    if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}. Можно взять в рассрочку` };
    p.coins -= price;
    return null;
  }
  const way = WAYS[how], free = way.top - owes(p.plans, how);
  if (!p.cards.kaspi) return { error: 'Нужна карта Каспий: выпустите её в телефоне или в банке' };
  if (p.plans.length >= MOST) return { error: 'Слишком много рассрочек сразу. Закройте старые' };
  if (price > free) return { error: `${way.title}: свободно ${tg(Math.max(0, free))}` };
  p.plans = [...p.plans, [how, title.slice(0, 24), price, way.parts]];
  return null;
}
// прошло days суток: списать платежи. Не хватило — остаток растёт на два процента. Возвращает { paid, late }
export function bill(p, days) {
  let paid = 0, late = 0;
  for (let d = 0; d < Math.min(12, days) && p.plans.length; d++) {
    p.plans = p.plans.map(([way, title, left, parts]) => {
      const due = Math.ceil(left / parts), got = Math.min(p.coins, due);
      p.coins -= got;
      paid += got;
      if (got === due) return [way, title, left - got, Math.max(1, parts - 1)];
      const fine = Math.ceil((due - got) * LATE);
      late += fine;
      return [way, title, left - got + fine, parts];
    }).filter((v) => v[2] > 0);
  }
  return { paid, late };
}
// закрыть рассрочку раньше срока
export function clear(p, i) {
  const one = Number.isInteger(i) ? p.plans[i] : null;
  if (!one) return { error: 'Такой рассрочки нет' };
  if (p.coins < one[2]) return { error: `Не хватает ${tg(one[2] - p.coins)}` };
  p.coins -= one[2];
  p.plans = p.plans.filter((v) => v !== one);
  return { price: one[2] };
}

// ---------- кредит деньгами во Freedom ----------
export const CASH = [10_000, 30_000, 60_000, 100_000], CASH_FEE = 0.12;
export const backOf = (sum) => Math.round(sum * (1 + CASH_FEE)); // сколько вернуть
export function lend(p, sum) {
  if (!CASH.includes(sum)) return { error: 'Выберите сумму' };
  if (!p.cards.fridom) return { error: 'Нужна карта Freedom: выпустите её в телефоне или в банке' };
  if (p.debt > 0) return { error: `Сначала закройте прежний кредит: осталось ${tg(p.debt)}` };
  if (p.coins + sum > LIMIT) return { error: 'Столько на карту не положить' };
  p.coins += sum;
  p.debt = backOf(sum);
  return { sum };
}

// ---------- телефоны: phone = [какой в руках или −1, маска купленных] ----------
export function cleanPhone(v) {
  const mask = Number.isInteger(v?.[1]) ? v[1] & ((1 << PHONES.length) - 1) : 0, at = v?.[0];
  return [Number.isInteger(at) && at >= 0 && (mask >> at) & 1 ? at : -1, mask];
}
export const tipOf = (phone) => PHONES[phone?.[0]]?.tip ?? 0;
export function takePhone(p, i, how) {
  const one = Number.isInteger(i) ? PHONES[i] : null;
  if (!one && i !== -1) return { error: 'Такого телефона нет' };
  if (i === -1 || (p.phone[1] >> i) & 1) {
    p.phone = [i, p.phone[1]];
    return { price: 0, i };
  }
  const bad = settle(p, one.title, one.price, how);
  if (bad) return bad;
  p.phone = [i, p.phone[1] | (1 << i)];
  return { price: one.price, i };
}

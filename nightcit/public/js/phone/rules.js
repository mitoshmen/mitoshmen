// Телефон: симки, банки и счета. Один список и для экрана, и для сервера.
// Номер шестизначный: такого настоящего номера не бывает, дозвониться чужому человеку нельзя.
import { LIMIT, tg } from '../money.js';
export const OPERATORS = [
  { id: 'aul', title: 'Ауыл', about: 'ловит и в горах', color: '#1f9d55' },
  { id: 'jeti', title: 'Жеті', about: 'быстрый интернет', color: '#6a3df0' },
  { id: 'dala', title: 'Дала', about: 'простой и дешёвый', color: '#e8711a' },
];
export const NEW_SIM = 1_000, NICE_SIM = 15_000; // первая симка бесплатно
export const cleanSim = (s) => (Array.isArray(s) && OPERATORS[s[0]] && /^\d{6}$/.test(s[1]) ? [s[0], s[1]] : null);
export const showNumber = (n) => `${n.slice(0, 2)}-${n.slice(2, 4)}-${n.slice(4)}`;
// красивый: три одинаковые подряд, пары или лесенка
export const niceNumber = (n) => /(\d)\1\1/.test(n) || /^(\d\d)\1\1$/.test(n) || /^(\d)\1(\d)\2(\d)\3$/.test(n) || '0123456789 9876543210'.includes(n);
export const simPrice = (first, number) => (number && niceNumber(number) ? NICE_SIM : first ? 0 : NEW_SIM);

// вклад во «Фридоме»: процент капает каждый час, но не больше суток без захода и не больше чем на TOP
export const RATE = 0.005, TOP = 500_000, DAY = 24;
const HOUR = 3600e3;
export function cleanSave(s) {
  const sum = Math.floor(s?.[0]), at = Math.floor(s?.[1]);
  return Number.isFinite(sum) && Number.isFinite(at) && sum > 0 ? [Math.min(sum, LIMIT), at] : null;
}
export function grown(save, now) {
  if (!save) return 0;
  const hours = Math.max(0, Math.min(DAY, Math.floor((now - save[1]) / HOUR)));
  return Math.floor(Math.min(save[0], TOP) * RATE * hours);
}
// сумма больше нуля — положить, меньше — снять. Возвращает { save, coins, gain } или { error }
export function deposit(save, coins, sum, now) {
  if (!Number.isInteger(sum) || !sum) return { error: 'Введите сумму' };
  if (sum > 0 && coins < sum) return { error: `На карте только ${tg(coins)}` };
  const gain = grown(save, now), have = (save?.[0] ?? 0) + gain, next = have + sum;
  if (next < 0) return { error: `На вкладе только ${tg(have)}` };
  if (next > LIMIT) return { error: 'Столько на вкладе не держим' };
  return { save: next ? [next, now] : null, coins: coins - sum, gain };
}
export const SEND_MAX = 1_000_000;
export function transfer(coins, sum) {
  if (!Number.isInteger(sum) || sum < 1) return { error: 'Введите сумму' };
  if (sum > SEND_MAX) return { error: `За раз не больше ${tg(SEND_MAX)}` };
  return coins < sum ? { error: `Не хватает ${tg(sum - coins)}` } : { sum };
}

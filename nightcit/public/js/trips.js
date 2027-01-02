// Поездки между городами: сколько ехать, сколько стоит. Один расчёт и для экрана, и для сервера.
import { tg } from './money.js';
import { ticket } from './path.js';

const RAD = Math.PI / 180;
// километры по дороге: по прямой, да ещё пятая часть на изгибы
export function roadKm(a, b) {
  const s = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(s)) * 1.2 / 10) * 10;
}
// per — тенге за километр, from — сбор за сам билет, speed — км/ч вместе с остановками, extra — часы на вокзал или аэропорт
export const WAYS = {
  train: { title: 'Поезд', text: 'Купе, чай и степь за окном', leg: 'rail', per: 8, from: 1500, speed: 105, extra: 0.3 },
  plane: { title: 'Самолёт', text: 'Самый быстрый способ', leg: 'up', per: 16, from: 9000, speed: 620, extra: 1.6 },
  car: { title: 'Своя машина', text: 'Нужна машина из гаража', leg: 'road', per: 22, from: 0, speed: 92, extra: 0 },
};
export const MATES = 3; // попутчики делят бензин: каждый отдаёт четверть
export const hours = (way, km) => km / WAYS[way].speed + WAYS[way].extra;
export const lasts = (way, km) => {
  const h = hours(way, km), m = Math.round((h % 1) * 6) * 10;
  return `${Math.floor(h) + (m === 60 ? 1 : 0)} ч${m % 60 ? ` ${m} мин` : ''}`;
};
export const fare = (way, km, mates = 0) => Math.round((WAYS[way].from + WAYS[way].per * km) * (way === 'car' ? 1 - Math.min(MATES, Math.max(0, mates)) / 4 : 1) / 100) * 100;

/** Поехать: списывает деньги. Возвращает { price } или { error }. */
export function travel(p, { way, mates = 0 } = {}, a, b) {
  if (!a || !b || a === b) return { error: 'Вы уже здесь' };
  if (a.abroad) return { price: 0 }; // обратный билет куплен сразу
  if (b.abroad) {
    const price = ticket(p);
    if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}: нужны виза и билет` };
    p.coins -= price;
    p.been = 1;
    return { price };
  }
  if (!Object.hasOwn(WAYS, way)) return { error: 'Выберите, на чём ехать' };
  if (way === 'car' && !p.cars.length) return { error: 'Своей машины пока нет' };
  const price = fare(way, roadKm(a, b), Number.isInteger(mates) ? mates : 0);
  if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}` };
  p.coins -= price;
  return { price };
}

// Заказ у официанта в клубе и в Event Bar. Крепкое — только тем, кто подтвердил, что ему есть 18.
import { CLUB } from '../public/js/places/club-plan.js';
import { inBar } from '../public/js/places/eventbar-plan.js';

export const DRINKS = {
  lemonade: { name: 'Лимонад', price: 5, strength: 0 },
  cocktail: { name: 'Мохито без алкоголя', price: 8, strength: 0 },
  tea: { name: 'Чай с баурсаками', price: 6, strength: 0 },
  water: { name: 'Вода со льдом', price: 0, strength: -2 },
  wine: { name: 'Бокал игристого', price: 10, strength: 1 },
  night: { name: 'Коктейль «Ночь Алматы»', price: 14, strength: 2 },
  strong: { name: 'Крепкий со льдом', price: 18, strength: 3 },
};
export const BAR_LIMIT = 9; // суммарная крепость за полчаса, дальше бармен наливает только воду

export function order(p, item, adult = false, time = Date.now()) {
  const inside = inBar(p.x, p.z) || (Math.abs(p.x - CLUB.x) < CLUB.w / 2 && Math.abs(p.z - CLUB.z) < CLUB.d / 2);
  if (!inside || !Object.hasOwn(DRINKS, item)) return null;
  const { price, strength } = DRINKS[item];
  if (p.coins < price) return null;
  if (strength > 0) {
    if (adult !== true) return null;
    p.bar = (p.bar ?? []).filter((d) => time - d.time < 30 * 60000);
    if (p.bar.reduce((sum, d) => sum + d.strength, 0) + strength > BAR_LIMIT) return { limit: true };
    p.bar.push({ time, strength });
  }
  p.coins -= price;
  return { id: p.id, x: p.x, y: p.y ?? 0, z: p.z, item };
}

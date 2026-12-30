// Заказ у официанта в клубе, в Event Bar, в лаунж-баре и мейрамхане. Крепкое — только тем, кто подтвердил, что ему есть 18.
import { MENU } from '../public/js/money.js';
import { CLUB } from '../public/js/places/club-plan.js';
import { serves } from '../public/js/halls/plan.js';
import { inBar } from '../public/js/places/eventbar-plan.js';

export const BAR_LIMIT = 9; // суммарная крепость за полчаса, дальше бармен наливает только воду

export function order(p, item, adult = false, time = Date.now()) {
  const inside = serves(p.x, p.z) || inBar(p.x, p.z) || (Math.abs(p.x - CLUB.x) < CLUB.w / 2 && Math.abs(p.z - CLUB.z) < CLUB.d / 2);
  if (!inside || !Object.hasOwn(MENU, item)) return null;
  const { price, strength = 0, fed = 0 } = MENU[item];
  if (p.coins < price) return null;
  if (strength > 0) {
    if (adult !== true) return null;
    p.bar = (p.bar ?? []).filter((d) => time - d.time < 30 * 60000);
    if (p.bar.reduce((sum, d) => sum + d.strength, 0) + strength > BAR_LIMIT) return { limit: true };
    p.bar.push({ time, strength });
  }
  p.coins -= price;
  if (fed) p.fed = Math.min(time + 90 * 60000, Math.max(p.fed ?? 0, time) + fed * 60000); // наесться впрок можно на полтора часа
  return { id: p.id, x: p.x, y: p.y ?? 0, z: p.z, item };
}

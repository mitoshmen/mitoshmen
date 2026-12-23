// Заказ у официанта в клубе. Только безалкогольное.
import { CLUB } from '../public/js/places/club-plan.js';

export const DRINKS = {
  lemonade: { name: 'Лимонад', price: 5 },
  cocktail: { name: 'Мохито без алкоголя', price: 8 },
  tea: { name: 'Чай с баурсаками', price: 6 },
};

export function order(p, item) {
  const inside = Math.abs(p.x - CLUB.x) < CLUB.w / 2 && Math.abs(p.z - CLUB.z) < CLUB.d / 2;
  if (!inside || !Object.hasOwn(DRINKS, item) || p.coins < DRINKS[item].price) return null;
  p.coins -= DRINKS[item].price;
  return { id: p.id, x: p.x, y: p.y ?? 0, z: p.z, item };
}

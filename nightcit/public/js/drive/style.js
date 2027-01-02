// Какой фасад у дома: по виду здания, этажности и району. Соседние дома одного квартала — одной серии, как в городе.
import { TOWN } from './towns.js';

export const dice = (x, z, n = 0) => { // постоянное «случайное» число для места на карте
  const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
// слои листа фасадов (tools/render_facades.py)
export const L = { panel: 0, brick: 1, stalin: 2, glass: 3, stone: 4, office: 5, cottage: 6, shops: 7, entrance: 8, lobby: 9, screen: 10, shops2: 11, end: 12, loft: 13, renewed: 14, ribs: 15, dark: 16, clinker: 17, white: 18, school: 19, ribbon: 20, olive: 21, tower: 22, brickhome: 23 };

// старый центр: улицы от Фурманова до Байтурсынова, от Райымбека до Сатпаева
const centre = { almaty: (x, z) => x > 2700 && x < 5200 && z > -3400 && z < 500, astana: (x, z) => x > -2600 && x < 1800 && z > -5600 && z < -3000, shymkent: (x, z) => Math.abs(x) < 1700 && z > -1700 && z < 2300, taraz: (x, z) => Math.abs(x) < 2000 && Math.abs(z) < 1100, turkistan: (x, z) => x > -1500 && x < 1500 && Math.abs(z) < 1200, dubai: () => false }[TOWN];
// деловой юг: Аль-Фараби, Тимирязева, Есентай
const south = { almaty: (x, z) => x > 900 && z > 900, astana: (x, z) => z > -2300, shymkent: () => false, taraz: () => false, turkistan: () => false, dubai: () => true }[TOWN]; // в Астане — левый берег
const pick = (r, ...list) => { // [доля, стиль]…
  for (const [k, style] of list) if ((r -= k) < 0) return style;
  return list.at(-1)[1];
};

// дома вокруг гостиницы «Казахстан»: какими они видны на съёмке с воздуха
const KNOWN = [[5031, -944, L.ribbon], [5017, -1086, L.ribbon], [5078, -866, L.ribs], [4942, -934, L.tower], [4920, -977, L.olive], [4967, -880, L.brick], [4872, -933, L.olive], [4879, -856, L.stalin], [5076, -1057, L.panel], [5157, -967, L.stalin]];

// Дубай: белые и песочные виллы, светлые дома, стеклянные башни
function gulf(h, kind, size, own, r) {
  if (h < 11 && size < 900) return own < 0.5 ? L.white : own < 0.8 ? L.cottage : L.stone;
  if (h >= 60) return pick(own, [0.5, L.glass], [0.2, L.ribs], [0.18, L.tower], [0.12, L.ribbon]);
  if (h > 21) return pick(own, [0.3, L.glass], [0.25, L.ribbon], [0.25, L.stone], [0.2, L.white]);
  if (kind === 3 || size > 2200) return pick(r, [0.4, L.glass], [0.35, L.office], [0.25, L.screen]);
  return pick(own, [0.45, L.white], [0.3, L.stone], [0.25, L.renewed]);
}

export function styleOf({ x, z, h, kind, area }) {
  if (TOWN === 'almaty' && Math.abs(x - 5010) < 180 && Math.abs(z + 970) < 180) for (const [a, b, style] of KNOWN) if (Math.abs(a - x) < 3 && Math.abs(b - z) < 3) return style;
  const size = Math.abs(area), block = dice(Math.floor(x / 280), Math.floor(z / 280), 31), own = dice(x, z, 3);
  const r = own < 0.75 ? block : (own - 0.75) * 4;
  if (TOWN === 'dubai') return gulf(h, kind, size, own, r);
  if (kind >= 6) return [L.dark, L.clinker, L.white][kind - 6]; // современный жилой комплекс: все дома в одном стиле
  if (kind === 2 || (h < 10 && size < 330)) return own < 0.3 && h < 13 ? L.brickhome : L.cottage;
  if (h >= 40) return kind === 3 || (south(x, z) && kind !== 1) ? pick(r, [0.7, L.glass], [0.3, L.stone]) : pick(r, [0.2, L.ribs], [0.2, L.tower], [0.35, L.stone], [0.25, L.loft]);
  if (h > 21) return kind === 3 ? pick(r, [0.5, L.glass], [0.3, L.office], [0.2, L.stone]) : south(x, z) || centre(x, z) ? pick(r, [0.25, L.stone], [0.2, L.loft], [0.15, L.ribs], [0.2, L.ribbon], [0.1, L.tower], [0.1, L.panel]) : pick(r, [0.3, L.panel], [0.2, L.renewed], [0.17, L.ribs], [0.18, L.ribbon], [0.15, L.stone]);
  if (kind === 4) return pick(own, [0.5, L.school], [0.15, L.screen], [0.15, L.office], [0.2, centre(x, z) ? L.stalin : L.ribs]); // школы, вузы, больницы: без балконов
  if (kind === 3 || (kind !== 1 && size > 2200)) return pick(r, [0.45, L.office], [0.3, L.glass], [0.25, L.screen]);
  if (centre(x, z)) return pick(r, [0.36, L.stalin], [0.24, L.olive], [0.2, L.brick], [0.1, L.renewed], [0.1, L.screen]);
  return pick(r, [0.3, L.brick], [0.28, L.panel], [0.24, L.renewed], [0.14, L.olive], [0.04, L.screen]);
}

// Какой фасад у дома: по виду здания, этажности и району. Соседние дома одного квартала — одной серии, как в городе.
export const dice = (x, z, n = 0) => { // постоянное «случайное» число для места на карте
  const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
// слои листа фасадов (tools/render_facades.py)
export const L = { panel: 0, brick: 1, stalin: 2, glass: 3, stone: 4, office: 5, cottage: 6, shops: 7, entrance: 8, lobby: 9, screen: 10, shops2: 11, end: 12, loft: 13, renewed: 14, ribs: 15, dark: 16, clinker: 17, white: 18, school: 19 };

// старый центр: улицы от Фурманова до Байтурсынова, от Райымбека до Сатпаева
const centre = (x, z) => x > 2700 && x < 5200 && z > -3400 && z < 500;
// деловой юг: Аль-Фараби, Тимирязева, Есентай
const south = (x, z) => x > 900 && z > 900;
const pick = (r, ...list) => { // [доля, стиль]…
  for (const [k, style] of list) if ((r -= k) < 0) return style;
  return list.at(-1)[1];
};

export function styleOf({ x, z, h, kind, area }) {
  const size = Math.abs(area), block = dice(Math.floor(x / 280), Math.floor(z / 280), 31), own = dice(x, z, 3);
  const r = own < 0.75 ? block : (own - 0.75) * 4;
  if (kind >= 6) return [L.dark, L.clinker, L.white][kind - 6]; // современный жилой комплекс: все дома в одном стиле
  if (kind === 2 || (h < 10 && size < 330)) return L.cottage;
  if (h >= 40) return kind === 3 || (south(x, z) && kind !== 1) ? pick(r, [0.7, L.glass], [0.3, L.stone]) : pick(r, [0.3, L.ribs], [0.4, L.stone], [0.3, L.loft]);
  if (h > 21) return kind === 3 ? pick(r, [0.5, L.glass], [0.3, L.office], [0.2, L.stone]) : south(x, z) || centre(x, z) ? pick(r, [0.35, L.stone], [0.3, L.loft], [0.2, L.ribs], [0.15, L.panel]) : pick(r, [0.36, L.panel], [0.24, L.renewed], [0.2, L.ribs], [0.2, L.stone]);
  if (kind === 4) return pick(own, [0.5, L.school], [0.15, L.screen], [0.15, L.office], [0.2, centre(x, z) ? L.stalin : L.ribs]); // школы, вузы, больницы: без балконов
  if (kind === 3 || (kind !== 1 && size > 2200)) return pick(r, [0.45, L.office], [0.3, L.glass], [0.25, L.screen]);
  if (centre(x, z)) return pick(r, [0.55, L.stalin], [0.25, L.brick], [0.1, L.renewed], [0.1, L.screen]);
  return pick(r, [0.34, L.brick], [0.32, L.panel], [0.3, L.renewed], [0.04, L.screen]);
}

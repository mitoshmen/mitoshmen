// Скорая помощь: какие бывают вызовы, где ближайшая больница и как фельдшер забирает больного.
export const VAN = 'medik';
export const TROUBLES = ['высокое давление', 'прихватило сердце', 'упал на льду', 'температура под сорок', 'сильная аллергия', 'перелом руки', 'стало плохо на улице', 'приступ астмы', 'болит живот'];
export const EXAM = 3.2; // секунд фельдшер осматривает больного

// место у дороги напротив двери больницы; null — рядом нет улицы
export function gate(city, [x, z, face]) {
  let best = null, least = 70;
  for (const s of city.segments) {
    if (s.level < 1 || s.level > 4 || s.road.link || s.h0 || s.h1) continue;
    const d = Math.max(Math.min(4, s.len / 2), Math.min(s.len - Math.min(4, s.len / 2), (x - s.ax) * s.ux + (z - s.az) * s.uz)), cx = s.ax + s.ux * d, cz = s.az + s.uz * d, away = Math.hypot(cx - x, cz - z);
    if (away < least) [least, best] = [away, { s, cx, cz }];
  }
  if (!best) return null;
  const { s, cx, cz } = best, side = (x - cx) * -s.uz + (z - cz) * s.ux > 0 ? 1 : -1, nx = -s.uz * side, nz = s.ux * side, edge = s.width / 2;
  return { x: cx + nx * (edge - 1.4), z: cz + nz * (edge - 1.4), h: Math.atan2(-nx, -nz), curb: { x: cx + nx * (edge + 1.3), z: cz + nz * (edge + 1.3) }, door: { x: x + Math.sin(face) * 1.4, z: z + Math.cos(face) * 1.4 }, street: city.names[s.name] || 'Больница' };
}

// ближайшие к больному больницы, но не за углом: иначе и ехать некуда. Сначала большие, потом поликлиники
export function wards(city, from, least = 500, most = 8500) {
  const found = [];
  for (const kinds of [/^svc_hospital$/, /^svc_(hospital|clinic)$/]) {
    const near = (city.data.services ?? []).filter((s) => kinds.test(s[3])).map((s) => [Math.hypot(s[0] - from.x, s[1] - from.z), s]).filter(([d]) => d > least && d < most).sort((a, b) => a[0] - b[0]);
    for (const [, s] of near.slice(0, 5)) {
      const at = gate(city, s), way = at && Math.hypot(at.x - from.x, at.z - from.z);
      if (at && way > least * 0.8) found.push(at);
    }
  }
  return found.slice(0, 5);
}

// как чувствует себя больной: тает со временем и от грубой езды
export const pulse = (left, whole, stars) => {
  const k = Math.max(0, left / whole) * 0.7 + (stars / 5) * 0.3;
  return k > 0.55 ? 'Состояние стабильное' : k > 0.3 ? 'Ему хуже, быстрее!' : 'Состояние тяжёлое!';
};

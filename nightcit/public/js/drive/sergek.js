// Камеры «Сергек»: где стоят, какая скорость разрешена, кто превысил. Без графики.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// как в ПДД Казахстана: в городе 60, на скоростных магистралях 80, во дворах 20
export const limitOf = (road) => (road.link ? 60 : [80, 60, 60, 60, 20][road.level]);
export const MERCY = 10; // до +10 км/ч камера прощает

export function createSergek(city, signals) {
  const list = [], grid = new Map(), cell = (v) => Math.floor(v / 200);
  const gap = (c, x, z) => Math.hypot(c.x - x, c.z - z);
  // light — подъезд к светофору, за которым камера следит: [перекрёсток, подъезд]
  const add = (x, z, h, road, light = null) => {
    if (city.decks.along(road, x, z) < -1) return; // под землёй камер нет
    if (list.some((c) => gap(c, x, z) < (light ? 40 : 260) && (!light || Math.abs(wrap(c.h - h)) < 0.7))) return;
    const cam = { id: list.length, x, z, h, road, limit: limitOf(road), light };
    list.push(cam);
    const k = `${cell(x)},${cell(z)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(cam);
  };
  // сначала каждый подъезд к светофору: камера видит и скорость, и проезд на красный; потом перегоны магистралей
  for (const j of signals.junctions) for (const a of j.approaches) {
    const back = Math.min(16, a.s * 0.6);
    add(a.x - Math.sin(a.h) * back, a.z - Math.cos(a.h) * back, a.h, a.road, [j, a]);
  }
  for (const s of city.segments) if (s.level === 0 && !s.road.link && s.len > 60) add((s.ax + s.bx) / 2, (s.az + s.bz) / 2, Math.atan2(s.ux, s.uz), s.road);

  function near(x, z, radius = 200) {
    const out = [], n = Math.ceil(radius / 200);
    for (let i = cell(x) - n; i <= cell(x) + n; i++) for (let k = cell(z) - n; k <= cell(z) + n; k++)
      for (const c of grid.get(`${i},${k}`) ?? []) if (Math.hypot(c.x - x, c.z - z) < radius) out.push(c);
    return out;
  }
  // камера, мимо которой проехали между кадрами: { cam, kmh, over }
  function pass(before, now, course, speed) {
    let hit = null;
    for (const cam of near(now.x, now.z, 40)) {
      const fx = Math.sin(cam.h), fz = Math.cos(cam.h);
      const was = (before.x - cam.x) * fx + (before.z - cam.z) * fz, is = (now.x - cam.x) * fx + (now.z - cam.z) * fz;
      if (!(was < 0 && is >= 0) || Math.abs(wrap(course - cam.h)) > 0.7) continue;
      const aside = Math.abs((now.x - cam.x) * fz - (now.z - cam.z) * fx);
      if (aside > cam.road.width / 2 + 2) continue;
      const kmh = Math.round(Math.abs(speed) * 3.6);
      const over = kmh > cam.limit + MERCY ? kmh - cam.limit : 0;
      if (!hit || over > hit.over) hit = { cam, kmh, over };
    }
    return hit;
  }
  // ближайшая камера впереди по ходу: { cam, left }
  function ahead(x, z, course, radius = 260) {
    let best = null;
    for (const cam of near(x, z, radius)) {
      const dx = cam.x - x, dz = cam.z - z, left = dx * Math.sin(course) + dz * Math.cos(course), aside = Math.abs(dx * Math.cos(course) - dz * Math.sin(course));
      if (left > 0 && aside < cam.road.width / 2 + 8 && Math.abs(wrap(course - cam.h)) < 0.6 && (!best || left < best.left)) best = { cam, left };
    }
    return best;
  }
  return { list, near, pass, ahead };
}

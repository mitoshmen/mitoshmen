// Развязки в два уровня: на какой высоте дорога, где эстакада, где насыпь, где тоннель, и что под колёсами. Без графики, проверяется в Node.
import { roofed, sink } from './sink.js';

export const FLOOR = 6, OPEN = 4.2; // высота одного уровня; выше OPEN дорога стоит на опорах, ниже — на насыпи
const RAMP = 0.055, STEEP = 0.1;

export const cross = (a, b) => { // пересечение двух участков в плане или null
  const den = a.ux * b.uz - a.uz * b.ux;
  if (Math.abs(den) < 0.2) return null;
  const dx = b.ax - a.ax, dz = b.az - a.az, s = (dx * b.uz - dz * b.ux) / den, t = (dx * a.uz - dz * a.ux) / den;
  return s >= 0 && s <= a.len && t >= 0 && t <= b.len ? [a.ax + a.ux * s, a.az + a.uz * s] : null;
};
export const topOf = (s, d) => (s.h0 || s.h1 ? s.h0 + (s.h1 - s.h0) * Math.max(0, Math.min(1, d / s.len)) : 0);

export function createDecks(city) {
  const { roads, segments, data } = city, level = new Map(), nodes = new Map();
  for (const [id, l] of data.raised ?? []) if (l > 0 && roads[id]) level.set(roads[id], l);
  const own = new Map([...level.keys()].map((r) => [r, []]));
  for (const s of segments) own.get(s.road)?.push(s);

  // мост над арыком или речкой остаётся вровень с улицей; поднимаем, если под ним проходит другая дорога или он длинный
  const low = new Map(), lifted = new Set();
  for (const [road, list] of own) for (const s of list) for (const [, t] of city.around((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) for (const o of t.roads) {
    if (o.road === road || (level.get(o.road) ?? 0) >= level.get(road)) continue;
    const p = cross(s, o);
    if (!p || [road.from, road.to].some((n) => (n === o.road.from || n === o.road.to) && Math.hypot(+n.split(',')[0] - p[0], +n.split(',')[1] - p[1]) < 12)) continue;
    lifted.add(road);
    if (!level.has(o.road)) low.set(o.road, o.s0 + (p[0] - o.ax) * o.ux + (p[1] - o.az) * o.uz); // где дорога проходит под мостом
  }
  const at = new Map(); // узел → мосты
  for (const r of level.keys()) for (const n of [r.from, r.to]) at.set(n, [...(at.get(n) ?? []), r]);
  const seen = new Set();
  for (const first of level.keys()) {
    if (seen.has(first)) continue;
    const chain = [first];
    seen.add(first);
    for (const r of chain) for (const n of [r.from, r.to]) for (const q of at.get(n)) if (!seen.has(q)) {
      seen.add(q);
      chain.push(q);
    }
    const up = chain.some((r) => lifted.has(r)) || chain.reduce((n, r) => n + r.len, 0) > 170;
    for (const r of chain) if (up) {
      for (const n of [r.from, r.to]) nodes.set(n, Math.max(nodes.get(n) ?? 0, level.get(r) * FLOOR));
    } else level.delete(r);
  }

  // от моста дороги плавно спускаются; те, что проходят под ним, остаются внизу
  const out = new Map(), fixed = new Map(nodes);
  for (const r of roads) if (!level.has(r)) for (const [a, b] of [[r.from, r.to], [r.to, r.from]]) {
    if (!out.has(a)) out.set(a, []);
    out.get(a).push([b, r.len]);
  }
  const under = new Map();
  for (const [r, d] of low) for (const [n, off] of [[r.from, d], [r.to, r.len - d]]) if (!fixed.has(n)) under.set(n, Math.min(under.get(n) ?? Infinity, Math.max(0, off - 14) * 0.06));
  const spread = (map, next, better) => {
    const queue = [...map.keys()];
    for (let i = 0; i < queue.length; i++) for (const [n, len] of out.get(queue[i]) ?? []) {
      if (fixed.has(n)) continue;
      const h = next(map.get(queue[i]), len);
      if (h === null || (map.has(n) && !better(h, map.get(n)))) continue;
      map.set(n, h);
      queue.push(n);
    }
  };
  spread(nodes, (h, len) => (h - len * RAMP > 0.05 ? h - len * RAMP : null), (a, b) => a > b + 0.01);
  spread(under, (h, len) => (h + len * STEEP < FLOOR * 2 ? h + len * STEEP : null), (a, b) => a < b - 0.01);
  for (const [n, h] of under) if (nodes.has(n) && !fixed.has(n)) nodes.set(n, Math.min(nodes.get(n), h));

  // круче 13 % на машине не поедешь: короткий съезд поднимает и соседний узел
  spread(nodes, (h, len) => (h - len * 0.13 > 0.05 ? h - len * 0.13 : null), (a, b) => a > b + 0.01);

  for (const s of segments) {
    const { road } = s, a = nodes.get(road.from) ?? 0, b = nodes.get(road.to) ?? 0;
    s.h0 = s.h1 = 0;
    if (a < 0.05 && b < 0.05) continue;
    // подъём не длиннее, чем нужно: на длинной улице он кончается, не доходя до следующего перекрёстка
    const slope = (d) => (b < 0.05 ? Math.max(0, a - d * Math.max(RAMP, a / road.len)) : a < 0.05 ? Math.max(0, b - (road.len - d) * Math.max(RAMP, b / road.len)) : a + ((b - a) * d) / road.len);
    s.h0 = slope(s.s0);
    s.h1 = slope(s.s0 + s.len);
    if (s.h0 > 0.05 || s.h1 > 0.05) road.steep = true;
    else s.h0 = s.h1 = 0;
  }
  sink(city, nodes);
  const raised = segments.filter((s) => s.h0 || s.h1);
  // участок записываем во все куски, куда достаёт его ширина
  for (const s of raised) for (const x of [Math.min(s.ax, s.bx) - 18, Math.max(s.ax, s.bx) + 18]) for (const z of [Math.min(s.az, s.bz) - 18, Math.max(s.az, s.bz) + 18]) city.tile(x, z).decks.add(s);
  const near = function* (x, z) {
    const t = city.tileAt(x, z);
    if (t) yield* t.decks;
  };
  const reach = (s, x, z) => {
    const d = (x - s.ax) * s.ux + (z - s.az) * s.uz, k = Math.max(0, Math.min(s.len, d));
    return [k, Math.hypot(x - s.ax - s.ux * k, z - s.az - s.uz * k) - s.width / 2];
  };

  // высота под колёсами: из всех этажей в этой точке — ближайший к прежней высоте y
  function ground(x, z, y = 0, heading = null) {
    let best = null, off = Infinity, top = -Infinity, bound = false, lidded = false; // bound — на земле остаться нельзя: здесь насыпь или спуск
    for (const s of near(x, z)) {
      const [d, gap] = reach(s, x, z);
      if (gap > 7) continue;
      const h = topOf(s, d), lid = h < 0 && roofed(s, d);
      const past = Math.abs((x - s.ax) * s.ux + (z - s.az) * s.uz - d); // за торцом участка его высота уже не в счёт: дальше свой наклон
      if (gap < 0.2 && past < 0.3 && h < y + 0.5 && h > y - 2.6 && !(lid && y > -1)) top = Math.max(top, h); // где съезды перекрываются, колёса стоят на верхней поверхности
      if (gap < 0 && lid && h < -2.5) lidded = true; // над тоннелем — земля, даже если рядом открытая выемка
      if (gap < 0 && past < 0.3 && h < 2 && h - y < 1.6 && !lid) bound = true;
      const turn = heading === null ? 0 : 1 - Math.abs(Math.sin(heading) * s.ux + Math.cos(heading) * s.uz);
      const cost = Math.abs(h - y) + Math.max(0, gap) * 0.6 + turn * 0.8 + past * 0.2;
      if (cost < off) [best, off] = [h, cost];
    }
    if (top > -Infinity) return top;
    if (best === null || (y < 1.6 && y > -1.6 && Math.abs(y) < off && (!bound || lidded))) return 0;
    return best;
  }

  // край эстакады, стенка насыпи и стены тоннеля держат машину: куда и на сколько её сдвинуть
  function wall(x, z, y) {
    if (y > 1 || y < -0.6) {
      let gap = Infinity, push = null;
      for (const s of near(x, z)) {
        const [d, g] = reach(s, x, z);
        if (topOf(s, d) > y + 1.6 || topOf(s, d) < y - 2.6) continue; // рядом съезд чуть ниже — на него можно съехать
        const open = Math.min(s.s0 + d, s.road.len - s.s0 - d) < 16 && s.road.ends[s.s0 + d < s.road.len / 2 ? 0 : 1].big > 2 ? 7 : 0; // на перекрёстке наверху угол шире
        if (g - open < gap) {
          const cx = s.ax + s.ux * d - x, cz = s.az + s.uz * d - z, len = Math.hypot(cx, cz) || 1;
          [gap, push] = [g - open, { x: cx / len, z: cz / len }];
        }
      }
      return push && gap > -0.25 ? { ...push, depth: gap + 0.25 } : null;
    }
    for (const s of near(x, z)) {
      const [d, g] = reach(s, x, z), h = topOf(s, d);
      if (g > 0.3 || d <= 0 || d >= s.len) continue;
      if (h < -2.5 && y > -0.6 && !roofed(s, d)) { // парапет над въездом: с крыши тоннеля вниз не свалиться
        const back = [-1, 1].find((k) => [0.8, 1.6, 2.4].some((o) => city.decks?.inside(x + s.ux * k * o, z + s.uz * k * o, h)));
        if (back) return { x: s.ux * back, z: s.uz * back, depth: 0.4 };
      }
      const pit = y - h > 0.7 && h < 0 && g > -3 && !roofed(s, d); // с земли в выемку не съехать
      if (!pit && (h - y < 1.3 || h > OPEN)) continue;
      if (city.roadAt(x, z, s.road, y).gap < -0.2) continue; // вплотную к насыпи идёт своя дорога: по ней ехать можно
      const side = (x - s.ax) * -s.uz + (z - s.az) * s.ux > 0 ? 1 : -1;
      return { x: -s.uz * side, z: s.ux * side, depth: 0.3 - g };
    }
    return null;
  }

  // под потолком ли точка на высоте y
  const inside = (x, z, y) => y < -2.5 && [...near(x, z)].some((s) => { const [d, g] = reach(s, x, z); return g < 0.6 && Math.abs(topOf(s, d) - y) < 5.2 && roofed(s, d); });

  // открытая выемка: здесь на уровне улицы ничего не стоит
  const pit = (x, z) => [...near(x, z)].some((s) => { const [d, g] = reach(s, x, z); return g < 0.4 && topOf(s, d) < -0.7 && !roofed(s, d); });

  // высота точки именно этой дороги — для машин-ботов
  const mine = new Map();
  for (const s of raised) mine.set(s.road, [...(mine.get(s.road) ?? []), s]);
  const along = (road, x, z) => {
    const list = mine.get(road);
    if (!list) return 0;
    const s = list.reduce((a, b) => (reach(b, x, z)[1] < reach(a, x, z)[1] ? b : a)), [d, gap] = reach(s, x, z);
    return gap > 0 ? 0 : topOf(s, d);
  };

  return { raised, along, inside, pit, nodes, level, at: ground, wall, roof: (x, z) => Math.max(0, ...[...near(x, z)].filter((s) => reach(s, x, z)[1] < 0).map((s) => topOf(s, reach(s, x, z)[0]))) };
}

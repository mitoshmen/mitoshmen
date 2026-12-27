// Тоннели и выемки: дорога уходит под другую улицу на FLOOR метров и плавно выходит наверх. Без графики.
import { FLOOR, cross, topOf } from './decks.js';

const GRADES = [0.08, 0.12], STEP = 12; // уклоны спуска: сначала пологий; кусок спуска не длиннее STEP
export const roofed = (s, d) => !!s.cover?.some(([a, b]) => d >= a && d <= b);

const merge = (list, gap) => list.sort((a, b) => a[0] - b[0]).reduce((out, [a, b]) => {
  if (out.length && a - out.at(-1)[1] < gap) out.at(-1)[1] = Math.max(out.at(-1)[1], b);
  else out.push([a, b]);
  return out;
}, []);

export function sink(city, nodes) {
  const { roads, segments, data } = city, deep = new Map(), own = new Map(), at = new Map();
  for (const [id, l, lid] of data.raised ?? []) if (l < 0 && roads[id]?.level < 3) deep.set(roads[id], !!lid);
  for (const s of segments) own.set(s.road, [...(own.get(s.road) ?? []), s]);
  for (const r of roads) for (const n of [r.from, r.to]) at.set(n, [...(at.get(n) ?? []), r]);

  // где над дорогой потолок: так на карте или там, где сверху идёт другая улица
  const lids = new Map(), above = new Map(), clash = new Set();
  for (const [r, lid] of deep) {
    const list = lid ? [[0, r.len]] : [], over = [];
    for (const s of own.get(r) ?? []) for (const [, t] of city.around((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) for (const o of t.roads) {
      const p = o.road !== r && cross(s, o);
      if (!p || [r.from, r.to].some((n) => (n === o.road.from || n === o.road.to) && Math.hypot(+n.split(',')[0] - p[0], +n.split(',')[1] - p[1]) < 12)) continue;
      if (deep.has(o.road)) {
        clash.add(r); // два тоннеля крест-накрест: третий этаж вниз не роем
        continue;
      }
      if (topOf(o, (p[0] - o.ax) * o.ux + (p[1] - o.az) * o.uz) > 3) continue; // это мост, он и так выше
      const d = s.s0 + (p[0] - s.ax) * s.ux + (p[1] - s.az) * s.uz, half = (o.width / 2 + (o.level < 3 ? 7 : 2)) / Math.max(0.45, Math.abs(s.ux * o.uz - s.uz * o.ux));
      list.push([d - half, d + half]);
      over.push([o, p]);
    }
    lids.set(r, merge(list, 14).map(([a, b]) => [Math.max(0, a), Math.min(r.len, b)]));
    above.set(r, over);
  }

  const forms = new Map(), seen = new Set(); // дорога → от чего зависит её глубина
  const dip = (r, d) => Math.min(0, ...(forms.get(r) ?? []).map((f) => f(d)));
  for (const first of deep.keys()) {
    if (seen.has(first)) continue;
    const chain = [first];
    seen.add(first);
    for (const r of chain) for (const n of [r.from, r.to]) for (const q of at.get(n)) if (deep.has(q) && !seen.has(q)) {
      seen.add(q);
      chain.push(q);
    }
    if (chain.some((r) => clash.has(r)) || !chain.some((r) => lids.get(r).length)) continue;
    for (const g of GRADES) {
      const keep = new Map(chain.map((r) => [r, merge(lids.get(r).map(([a, b]) => [a - 4, b + 4]), 60)])), low = new Map(), queue = [];
      const reach = (n, h) => { if (h < Math.min(-0.05, (low.get(n) ?? 0) - 0.01)) { low.set(n, h); queue.push(n); } };
      for (const [r, list] of keep) for (const [a, b] of list) {
        reach(r.from, -FLOOR + g * Math.max(0, a));
        reach(r.to, -FLOOR + g * Math.max(0, r.len - b));
      }
      for (let i = 0; i < queue.length; i++) for (const r of at.get(queue[i])) reach(r.from === queue[i] ? r.to : r.from, low.get(queue[i]) + g * r.len);
      const touched = new Set([...chain, ...[...low.keys()].flatMap((n) => at.get(n))]), mine = new Map();
      for (const r of touched) mine.set(r, (d) => Math.min(0, (low.get(r.from) ?? 0) + g * d, (low.get(r.to) ?? 0) + g * (r.len - d), ...(keep.get(r) ?? []).map(([a, b]) => -FLOOR + g * Math.max(0, a - d, d - b))));
      // спуск не должен утащить за собой мост или улицу, которая идёт поверху
      const bad = [...low.keys()].some((n) => nodes.get(n) > 0.3) || chain.some((r) => above.get(r).some(([o, p]) => mine.get(o.road)?.(o.s0 + (p[0] - o.ax) * o.ux + (p[1] - o.az) * o.uz) < -0.25));
      if (bad) continue;
      for (const [r, f] of mine) forms.set(r, [...(forms.get(r) ?? []), f]);
      for (const [n, h] of low) nodes.set(n, Math.min(nodes.get(n) ?? 0, h));
      for (const r of chain) r.deep = true;
      break;
    }
  }

  // развилка под землёй: пока полосы лежат внахлёст, обе дороги идут на одной высоте
  const level = [];
  for (const r of forms.keys()) for (const n of [r.from, r.to]) if (nodes.get(n) < -0.05) for (const o of at.get(n)) {
    if (o === r || !forms.has(o)) continue;
    const [u, v] = [r, o].map((q) => (q.from === n ? [own.get(q)[0].ux, own.get(q)[0].uz] : [-own.get(q).at(-1).ux, -own.get(q).at(-1).uz]));
    const cos = u[0] * v[0] + u[1] * v[1];
    if (cos < 0.5) continue;
    const far = Math.min(60, r.len, o.len, (r.width + o.width) / 2 / Math.max(0.05, Math.sqrt(2 - 2 * cos))), marks = [];
    for (let d = 0; d <= far; d += 2) marks.push([r.from === n ? d : r.len - d, dip(o, o.from === n ? d : o.len - d)]);
    const f = (d) => Math.min(0, ...marks.map(([m, h]) => h + GRADES[1] * Math.abs(d - m))), end = r.from === n ? r.len : 0;
    if (f(end) > dip(r, end) - 0.3) level.push([r, f]);
  }
  for (const [r, f] of level) forms.get(r).push(f);

  // спуск — ломаная: режем дорогу на короткие куски, у каждого свои высоты концов
  const fresh = new Map();
  for (const r of forms.keys()) for (const s of own.get(r) ?? []) {
    if (dip(r, s.s0) > -0.05 && dip(r, s.s0 + s.len) > -0.05 && dip(r, s.s0 + s.len / 2) > -0.05) continue;
    const n = Math.max(1, Math.ceil(s.len / STEP)), t = city.tile((s.ax + s.bx) / 2, (s.az + s.bz) / 2), parts = [];
    t.roads.splice(t.roads.indexOf(s), 1);
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * s.len, ((i + 1) / n) * s.len], q = { ...s, s0: s.s0 + a, len: b - a, ax: s.ax + s.ux * a, az: s.az + s.uz * a, bx: s.ax + s.ux * b, bz: s.az + s.uz * b, tight: [i > 0, i < n - 1] };
      [q.h0, q.h1] = [a, b].map((d) => topOf(s, d) + dip(r, s.s0 + d));
      if (Math.abs(q.h0) < 0.02 && Math.abs(q.h1) < 0.02) q.h0 = q.h1 = 0;
      else r.steep = true;
      if (r.deep) q.cover = lids.get(r).map(([x, y]) => [Math.max(0, x - q.s0), Math.min(q.len, y - q.s0)]).filter(([x, y]) => y - x > 0.05);
      city.tile((q.ax + q.bx) / 2, (q.az + q.bz) / 2).roads.push(q);
      parts.push(q);
    }
    fresh.set(s, parts);
  }
  if (!fresh.size) return;
  // по одному: сто тысяч кусков одним вызовом iPhone не принимает (переполнение стека)
  const all = segments.flatMap((s) => fresh.get(s) ?? [s]);
  segments.length = 0;
  for (const s of all) segments.push(s);
}

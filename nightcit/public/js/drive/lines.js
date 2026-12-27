// Дорожная разметка: где идут осевая, полосы, край, стоп-линия и зебра. Линии плавно сходятся на поворотах и не заходят на чужую дорогу.
// Без графики, проверяется в Node.
import { lanesOf, without } from './joints.js';

const SNOW = [0.1, 0.2, 0.45, 0.8, 0.95], CLEAN = 0.1, FADE = 9; // сколько снега по классу улицы; на перекрёстке его раскатали
export const LINE = 0.15, STOP = 0.4;

export function createLines(city) {
  const chains = new Map();
  for (const s of city.segments) (chains.get(s.road) ?? chains.set(s.road, []).get(s.road)).push(s);
  for (const list of chains.values()) list.sort((a, b) => a.s0 - b.s0).forEach((s, i) => (s.turn = i));

  // продолжение улицы за узлом, если это не перекрёсток
  const onward = (road, end) => {
    const arms = (city.joints.nodes.get(end ? road.to : road.from) ?? []).filter((v) => v.level < 4);
    return arms.length === 2 ? arms.find((v) => v.road !== road) : null;
  };
  // тангенс половины поворота на концах участка: на столько на каждый метр сдвига линия длиннее или короче
  const half = (ax, az, bx, bz) => {
    const a = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
    return Math.abs(a) > 1.6 ? 0 : Math.tan(a / 2);
  };
  const bends = new Map();
  function bend(s) {
    if (bends.has(s)) return bends.get(s);
    const list = chains.get(s.road) ?? [s], a = list[s.turn - 1], b = list[s.turn + 1], before = a ? null : onward(s.road, 0), after = b ? null : onward(s.road, 1);
    const out = [a ? half(a.ux, a.uz, s.ux, s.uz) : before ? half(-before.ux, -before.uz, s.ux, s.uz) : 0, b ? half(s.ux, s.uz, b.ux, b.uz) : after ? half(s.ux, s.uz, after.ux, after.uz) : 0];
    bends.set(s, out);
    return out;
  }

  // чужие дороги, которые накрывают этот участок
  const others = new Map();
  function rivals(s) {
    if (others.has(s)) return others.get(s);
    const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2, list = new Set();
    for (const k of s.len > 150 ? [0, 0.5, 1] : [0.5]) for (const [, t] of city.around(s.ax + (s.bx - s.ax) * k, s.az + (s.bz - s.az) * k)) for (const r of t.roads) {
      if (r.road === s.road || r.level > 3 || Math.abs((r.h0 ?? 0) + (r.h1 ?? 0) - (s.h0 ?? 0) - (s.h1 ?? 0)) > 5) continue;
      if (Math.hypot((r.ax + r.bx) / 2 - mx, (r.az + r.bz) / 2 - mz) < (s.len + r.len + s.width + r.width) / 2) list.add(r);
    }
    others.set(s, [...list]);
    return others.get(s);
  }
  // точка на чужом асфальте: линии там не рисуем. Равные улицы уступают обе, а зебру (own) оставляет одна из двух
  function over(s, x, z, own = false) {
    const { road } = s;
    for (const r of rivals(s)) {
      const k = (x - r.ax) * r.ux + (z - r.az) * r.uz;
      if (k < 0.3 || k > r.len - 0.3) continue; // за концом дороги: она просто продолжает нашу
      const o = Math.abs((z - r.az) * r.ux - (x - r.ax) * r.uz);
      if (o > r.width / 2 - 0.05) continue;
      const mine = Math.abs((z - s.az) * s.ux - (x - s.ax) * s.uz), beside = r.road.one && road.one && r.ux * s.ux + r.uz * s.uz < -0.9;
      const a = r.level + (r.road.link ? 1.5 : 0), b = s.level + (road.link ? 1.5 : 0);
      if (a > b) continue;
      if (beside) { // встречные половины проспекта: каждая красит до середины между ними
        if (o / r.width < mine / s.width) return true;
        continue;
      }
      if (a < b || !own || r.road.id < road.id) return true;
    }
    return false;
  }

  // снег и колеи в точке дороги: у перекрёстка вал у бордюра и снег между полос сходят на нет
  function ruts(road, d) {
    const n = road.level < 3 ? lanesOf(road) : 1, first = road.one || n < 1 || road.level > 3 ? -((n - 1) / 2) * 3.5 : 100 + Math.max(0, road.width / 4 - ((n - 1) / 2) * 3.5);
    let k = 1;
    if (road.level < 4) for (const [e, off] of [[road.ends[0], d], [road.ends[1], road.len - d]]) if (e.big > 2) k = Math.min(k, Math.max(0, Math.min(1, (off - e.m) / FADE)));
    const much = SNOW[road.level];
    return [road.width / 2 + 1.7 * (1 - k), first, Math.min(much, CLEAN) + (much - Math.min(much, CLEAN)) * k];
  }
  // где на участке меняется снег
  function breaks(s) {
    const { road } = s, out = [];
    for (const [e, at] of [[road.ends[0], (v) => v], [road.ends[1], (v) => road.len - v]]) if (e.big > 2) out.push(at(e.m) - s.s0, at(e.m + FADE) - s.s0);
    return out.filter((d) => d > 0.2 && d < s.len - 0.2).sort((a, b) => a - b);
  }

  const point = (s, d, o) => [s.ax + s.ux * d - s.uz * o, s.az + s.uz * d + s.ux * o];
  // линия вдоль участка: режется там, где заходит на чужую дорогу
  function along(s, from, till, side, width, hue = 0, own = false) {
    if (till - from < 0.05) return [];
    const busy = rivals(s).length > 0, cuts = [from, ...breaks(s).filter((d) => d > from && d < till)], out = [];
    if (busy) for (let d = from + 1.5; d < till - 0.7; d += 1.5) cuts.push(d);
    cuts.push(till);
    cuts.sort((a, b) => a - b);
    const marks = new Set(breaks(s));
    let last = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]];
      if (busy && [a + 0.05, (a + b) / 2, b - 0.05].some((d) => over(s, ...point(s, d, side), own))) {
        last = null;
        continue;
      }
      if (last && !marks.has(a)) last.till = b;
      else out.push((last = { from: a, till: b, side, width, hue }));
    }
    const [p, q] = bend(s);
    return out.filter((v) => v.till - v.from > 0.25).map((v) => ({ ...v, shift: [v.from <= 0.001 ? side * p : 0, v.till >= s.len - 0.001 ? -side * q : 0] }));
  }

  // вся продольная разметка участка
  function lanes(s) {
    const { road, width: w, level, len } = s, [start, finish] = road.ends, out = [];
    if (level > 2 || road.link || road.len - start.m - finish.m <= 12) return out;
    const from = Math.max(0, start.m - s.s0), till = Math.min(len, road.len - finish.m - s.s0), count = lanesOf(road);
    const holes = road.zebras.filter((q) => q.d > s.s0 - 6 && q.d < s.s0 + len + 6).map((q) => [q.d - s.s0 - 3, q.d - s.s0 + 3]);
    const line = (o, parts, width = LINE) => parts.forEach(([a, b]) => out.push(...along(s, a, b, o, width)));
    // у въезда во двор двойная осевая прерывается: здесь можно повернуть
    const doors = [...(start.soft ? [[-9, 7 - s.s0]] : []), ...(finish.soft ? [[road.len - s.s0 - 7, road.len - s.s0 + 9]] : [])].filter(([a, b]) => b > 0 && a < len);
    if (!road.one && level < 2) for (const o of [-0.17, 0.17]) line(o, without(from, till, [...holes, ...doors]));
    if (level < 2) for (const [o, key] of [[-1, 'L'], [1, 'R']]) line(o * (w / 2 - 0.35), without(Math.max(from, start[key].k - s.s0), Math.min(till, road.len - finish[key].k - s.s0), holes));
    const rows = [];
    if (road.one) for (let i = 1; i < count; i++) rows.push((i - count / 2) * 3.5);
    else {
      if (level === 2) rows.push(0);
      for (let i = 1; i < count; i++) rows.push(w / 4 + (i - count / 2) * 3.5, -w / 4 - (i - count / 2) * 3.5);
    }
    // перед перекрёстком: 18 м сплошной, а до неё длинные частые штрихи предупреждают, что она близко
    const near = (o, a, b) => [...(finish.big > 2 && o >= 0 ? [[road.len - finish.m - b - s.s0, road.len - finish.m - a - s.s0]] : []), ...(start.big > 2 && !road.one && o <= 0 ? [[start.m + a - s.s0, start.m + b - s.s0]] : [])].filter(([p, q]) => q > 0 && p < len);
    for (const o of rows) {
      const thick = near(o, 0, 18), warn = near(o, 18, 54);
      for (const [a, b] of thick) line(o, without(Math.max(from, a), Math.min(till, b), holes));
      // штрихи считаются от начала дороги, поэтому на стыках участков не сбиваются
      for (let d = -(s.s0 % 9); d < till; d += 9) line(o, without(Math.max(from, d), Math.min(till, d + (warn.some(([a, b]) => d + 3 > a && d + 3 < b) ? 6 : 3)), [...holes, ...thick]));
    }
    return out;
  }
  // зебра карты: полосы вдоль движения; hue 1 — жёлтая
  function zebra(s, q) {
    const d = q.d - s.s0, out = [], tight = !!(q.flags & 8), n = Math.floor((s.width - 0.9) / (tight ? 0.62 : 1)), step = tight ? 0.62 : 1;
    if (!(q.flags & 4)) for (let i = 0; i <= n; i++) out.push(...along(s, d - 2, d + 2, (i - n / 2) * step, 0.5, tight && i % 2 ? 1 : 0, true));
    return out;
  }
  return { along, lanes, zebra, over, ruts, breaks, point };
}

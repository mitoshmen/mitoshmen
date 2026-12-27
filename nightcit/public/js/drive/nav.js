// Навигатор: самый быстрый путь по улицам, повороты и голосовые подсказки. Без графики, проверяется в Node.
import { goKey, onKey } from './say.js';
const SPEED = [17, 13, 10, 6, 2.6]; // м/с по классам улиц
const lanesOf = (road) => Math.max(1, Math.floor((road.one ? road.width : road.width / 2) / 3.5)); // полос в нашу сторону
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createNav(city) {
  const out = new Map(); // перекрёсток → выезды
  for (const road of city.roads) {
    if (road.len < 0.5) continue;
    for (const back of road.one ? [false] : [false, true]) {
      const e = { road, back, from: back ? road.to : road.from, to: back ? road.from : road.to };
      if (!out.has(e.from)) out.set(e.from, []);
      out.get(e.from).push(e);
    }
  }
  // откуда и куда можно доехать: закрытые дворы и обрывки дорог, оторванные от города, маршрут не начинают и не кончают
  const back = new Map();
  for (const list of out.values()) for (const e of list) {
    if (!back.has(e.to)) back.set(e.to, []);
    back.get(e.to).push(e.from);
  }
  const reach = (next) => {
    const hub = city.roads.reduce((a, b) => (b.level === 0 && !b.link && Math.hypot(b.pts[0], b.pts[1]) < Math.hypot(a.pts[0], a.pts[1]) || a.level ? b : a)).from, seen = new Set([hub]), queue = [hub];
    while (queue.length) for (const k of next(queue.pop())) if (!seen.has(k)) {
      seen.add(k);
      queue.push(k);
    }
    return seen;
  };
  const there = reach((k) => (out.get(k) ?? []).map((e) => e.to)), home = reach((k) => back.get(k) ?? []);
  const joined = (road) => there.has(road.from) && home.has(road.to) && home.has(road.from) && there.has(road.to);

  const spot = (key) => key.split(',').map(Number);

  // место на дороге: сама дорога и расстояние от её начала
  function snap(x, z, heading = null) {
    let best = null, cost = Infinity;
    for (let r = 1; r < 8 && !best; r++)
      for (const [, t] of city.around(x, z, r)) for (const s of t.roads) {
        if (!joined(s.road)) continue;
        const d = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
        const off = Math.hypot(x - s.ax - s.ux * d, z - s.az - s.uz * d);
        const turned = heading === null ? 0 : Math.abs(Math.sin(heading - Math.atan2(s.ux, s.uz))) * 14; // стоим вдоль этой улицы или поперёк
        const c = off + turned + [0, 0, 0, 6, 10][s.level];
        if (c < cost) [best, cost] = [{ road: s.road, d: s.s0 + d, h: Math.atan2(s.ux, s.uz), x: s.ax + s.ux * d, z: s.az + s.uz * d, off }, c];
      }
    return best;
  }

  // кусок дороги от a до b метров (можно задом наперёд)
  function piece(road, a, b) {
    const p = road.pts, list = [], lo = Math.min(a, b), hi = Math.max(a, b);
    let s = 0;
    const at = (i, d) => {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, k = d / len;
      return [p[i] + (p[i + 2] - p[i]) * k, p[i + 1] + (p[i + 3] - p[i + 1]) * k];
    };
    for (let i = 0; i + 3 < p.length; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (s + len >= lo && s <= hi) {
        if (!list.length) list.push(at(i, Math.max(0, lo - s)));
        list.push(at(i, Math.min(len, hi - s)));
      }
      s += len;
    }
    return a > b ? list.reverse() : list;
  }

  // slow(road) — во сколько раз дольше из-за пробки; weigh(road, секунд на метр) — чем меряем путь при выборе
  function route(from, to, slow = () => 1, weigh = null, strict = true) {
    const a = snap(from.x, from.z, from.heading ?? null), b = snap(to.x, to.z);
    if (!a || !b) return null;
    const real = (road) => slow(road) / SPEED[road.level], pace = weigh ? (road) => weigh(road, real(road)) : real;
    const against = (h) => (from.heading === undefined ? 0 : Math.cos(from.heading - h) < -0.2 ? 14 : 0); // разворот стоит времени
    const parts = []; // [{ road, a, b }]
    const straight = a.road === b.road && (b.d >= a.d || !a.road.one);
    if (straight && Math.abs(b.d - a.d) < 600) parts.push({ road: a.road, a: a.d, b: b.d });
    else {
      const [gx, gz] = [b.x, b.z], guess = (key) => { const [x, z] = spot(key); return Math.hypot(x - gx, z - gz) / SPEED[0]; };
      const heap = [], cost = new Map(), via = new Map();
      const push = (key, c, how) => {
        if ((cost.get(key) ?? Infinity) <= c) return;
        cost.set(key, c);
        via.set(key, how);
        let i = heap.push([c + guess(key), key, c]) - 1;
        for (; i && heap[(i - 1) >> 1][0] > heap[i][0]; i = (i - 1) >> 1) [heap[i], heap[(i - 1) >> 1]] = [heap[(i - 1) >> 1], heap[i]];
      };
      const pop = () => {
        const top = heap[0], last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          for (let i = 0; ;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === i) break;
            [heap[i], heap[m]] = [heap[m], heap[i]];
            i = m;
          }
        }
        return top;
      };
      push(a.road.to, (a.road.len - a.d) * pace(a.road) + against(a.h), { start: true, end: a.road.len });
      if (!a.road.one) push(a.road.from, a.d * pace(a.road) + against(a.h + Math.PI), { start: true, end: 0 });
      let best = Infinity, last = null;
      while (heap.length) {
        const [f, key, c] = pop();
        if (f >= best) break;
        if (c > cost.get(key)) continue;
        if (key === b.road.from && c + b.d * pace(b.road) < best) [best, last] = [c + b.d * pace(b.road), { key, a: 0 }];
        if (key === b.road.to && !b.road.one && c + (b.road.len - b.d) * pace(b.road) < best) [best, last] = [c + (b.road.len - b.d) * pace(b.road), { key, a: b.road.len }];
        const came = via.get(key), last0 = came.start ? a.road : came.e.road;
        for (const e of out.get(key) ?? []) if (!strict || city.joints.allowed(last0, e.road)) push(e.to, c + e.road.len * pace(e.road) + 1.5, { e, from: key });
      }
      if (!last) return strict ? route(from, to, slow, weigh, false) : null; // с запретами поворотов не доехать: ведём как получится
      parts.push({ road: b.road, a: last.a, b: b.d });
      for (let key = last.key; ;) {
        const how = via.get(key);
        if (how.start) {
          parts.push({ road: a.road, a: a.d, b: how.end });
          break;
        }
        parts.push({ road: how.e.road, a: how.e.back ? how.e.road.len : 0, b: how.e.back ? 0 : how.e.road.len });
        key = how.from;
      }
      parts.reverse();
    }

    // линия пути; side — сдвиг вправо, чтобы вести по своей полосе
    const line = { x: [], z: [], side: [], at: [], road: [] };
    const steps = [];
    let len = 0, time = 0, before = null;
    for (const p of parts) {
      const pts = piece(p.road, p.a, p.b);
      if (pts.length < 2) continue;
      const first = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      if (before) {
        const turn = wrap(first - before.h), other = before.road.name !== p.road.name && !p.road.link;
        const kind = Math.abs(turn) > 2.6 ? 'back' : turn > 0.55 ? 'left' : turn < -0.55 ? 'right' : null; // курс растёт влево
        const near = steps.at(-1);
        if (kind && near && len - near.s < 28 && near.kind === kind) near.road = p.road; // двойная дорога: один поворот, а не два
        else if (kind) steps.push({ s: len, kind, road: p.road, h: first, x: pts[0][0], z: pts[0][1], lanes: lanesOf(before.road) });
        else if (other && city.names[p.road.name] && !(near && len - near.s < 60)) steps.push({ s: len, kind: 'straight', road: p.road, h: first, x: pts[0][0], z: pts[0][1], lanes: lanesOf(before.road) });
      }
      for (const [x, z] of pts) {
        const n = line.x.length;
        if (n) {
          const d = Math.hypot(x - line.x[n - 1], z - line.z[n - 1]);
          if (d < 0.05) continue;
          len += d;
        }
        line.x.push(x);
        line.z.push(z);
        line.at.push(len);
        line.side.push(p.road.one ? 0 : p.road.width / 4);
        line.road.push(p.road);
      }
      time += Math.abs(p.b - p.a) * real(p.road) + 1.5;
      const [q, r] = pts.slice(-2);
      before = { road: p.road, h: Math.atan2(r[0] - q[0], r[1] - q[1]) };
    }
    if (line.x.length < 2) return null;
    steps.push({ s: len, kind: 'arrive', road: b.road, h: before.h, x: line.x.at(-1), z: line.z.at(-1), lanes: 1 });
    return { ...line, len, time, steps, to };
  }

  // до трёх заметно разных путей: [{ …маршрут, tag }], первый — самый быстрый
  function routes(from, to, slow = () => 1) {
    const best = route(from, to, slow);
    if (!best) return [];
    const list = [best], detour = (r, k) => {
      const used = new Set(r.road.filter((_, i) => r.at[i] > 150 && r.at[i] < r.len - 150));
      return (road, pace) => pace * (used.has(road) ? k : 1);
    };
    const same = (a, b) => {
      const roads = new Set(b.road);
      let both = 0;
      for (let i = 1; i < a.x.length; i++) if (roads.has(a.road[i])) both += a.at[i] - a.at[i - 1];
      return both / a.len;
    };
    const first = detour(best, 1.7), tries = [first, (road) => 1 / SPEED[0], (road, pace) => first(road, pace) * (slow(road) > 1.6 ? 1.6 : 1), detour(best, 3)];
    for (const weigh of tries) {
      const r = route(from, to, slow, weigh);
      if (r && list.length < 3 && r.time < best.time * 1.6 + 60 && r.len < best.len * 1.9 + 300 && list.every((o) => same(r, o) < 0.75)) list.push(r);
    }
    list.sort((a, b) => a.time - b.time);
    const stuck = (r) => r.road.reduce((sum, road, i) => sum + (i && slow(road) > 1.8 ? r.at[i] - r.at[i - 1] : 0), 0), turns = (r) => r.steps.filter((s) => s.kind !== 'straight').length;
    // через какую улицу: самая длинная из тех, которых нет на других путях
    const via = (r) => {
      const sum = {};
      for (let i = 1; i < r.x.length; i++) if (city.names[r.road[i].name]) sum[r.road[i].name] = (sum[r.road[i].name] ?? 0) + r.at[i] - r.at[i - 1];
      return sum;
    };
    const ways = list.map(via), rare = (i, n) => ways[i][n] - Math.max(0, ...ways.filter((_, j) => j !== i).map((w) => w[n] ?? 0));
    const least = (f, r) => list.every((o) => o === r || f(o) > f(r));
    return list.map((r, i) => ({ ...r, via: Object.keys(ways[i]).sort((a, b) => rare(i, b) - rare(i, a))[0] ?? '', tag: !i ? 'Быстрее всех' : least((o) => o.len, r) ? 'Короче' : least(stuck, r) ? 'Меньше пробок' : least(turns, r) ? 'Меньше поворотов' : 'Другой путь' }));
  }

  // где мы на маршруте: s — сколько проехали, off — насколько в стороне
  function follow(r, x, z, from = 0) {
    let best = { s: 0, off: Infinity, i: 0 };
    const look = (a, b) => {
      for (let i = a; i < b; i++) {
        const dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], len = Math.hypot(dx, dz);
        const d = Math.max(0, Math.min(len, ((x - r.x[i]) * dx + (z - r.z[i]) * dz) / len));
        const off = Math.hypot(x - r.x[i] - (dx / len) * d, z - r.z[i] - (dz / len) * d);
        if (off < best.off) best = { s: r.at[i] + d, off, i };
      }
    };
    const n = r.x.length - 1;
    look(Math.max(0, from - 2), Math.min(n, from + 14));
    if (best.off > 25) look(0, n);
    return best;
  }

  return { route, routes, follow, snap };
}

// участки с одинаковой загрузкой: [{ from, to, level }], level: 0 свободно, 1 плотно, 2 стоим
export function stretches(r, jam) {
  const out = [];
  for (let i = 1; i < r.x.length; i++) {
    const k = jam(r.road[i]), level = k > 0.66 ? 2 : k > 0.38 ? 1 : 0, last = out.at(-1);
    if (last?.level === level) last.to = r.at[i];
    else out.push({ from: r.at[i - 1], to: r.at[i], level });
  }
  return out;
}

// какие полосы нужны перед поворотом: [true, false, false] слева направо
export function lanes({ kind, lanes: n }) {
  if (!(n > 1) || kind === 'arrive' || kind === 'straight') return [];
  const wide = n > 3 ? 2 : 1;
  return Array.from({ length: n }, (_, i) => (kind === 'right' ? i >= n - wide : i < wide));
}

// голос: когда и о чём сказать. memo хранит, что уже прозвучало; ответ — ключи фраз из say.js
export function cue(memo, step, next, away, speed) {
  if (memo.step !== step) Object.assign(memo, { step, stage: 0 });
  const near = Math.max(38, Math.min(85, speed * 3.4)), soon = speed > 17 ? 480 : speed > 9 ? 320 : 220;
  const stage = away < near ? 3 : away < soon ? 2 : 1;
  if (stage <= memo.stage) return null;
  const before = memo.stage;
  memo.stage = stage;
  if (step.kind === 'arrive') return stage === 1 && away > 750 ? [onKey(away)] : null; // о приезде скажем на месте
  if (stage === 1) {
    if (away > 750) return [onKey(away)];
    if (away < soon * 1.4) memo.stage = 2; // только что объявили, второй раз не нужно
    return [goKey(step.kind, away), step.road];
  }
  if (stage === 2) return [goKey(step.kind, away), step.road];
  const then = next && next.s - step.s < 130 ? [`then-${next.kind}`] : [];
  return [`now-${step.kind}`, ...(before ? [] : [step.road]), ...then];
}

export const meters = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} км` : `${Math.max(0, Math.round(m / 10) * 10)} м`);

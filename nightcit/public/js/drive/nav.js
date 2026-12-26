// Навигатор: самый быстрый путь по улицам, повороты и голосовые подсказки. Без графики, проверяется в Node.
const SPEED = [17, 13, 10, 6]; // м/с по классам улиц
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
  const spot = (key) => key.split(',').map(Number);

  // место на дороге: сама дорога и расстояние от её начала
  function snap(x, z, heading = null) {
    let best = null, cost = Infinity;
    for (let r = 1; r < 8 && !best; r++)
      for (const [, t] of city.around(x, z, r)) for (const s of t.roads) {
        const d = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
        const off = Math.hypot(x - s.ax - s.ux * d, z - s.az - s.uz * d);
        const turned = heading === null ? 0 : Math.abs(Math.sin(heading - Math.atan2(s.ux, s.uz))) * 14; // стоим вдоль этой улицы или поперёк
        const c = off + turned + (s.level === 3 ? 6 : 0);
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

  // slow(road) — во сколько раз дольше из-за пробки
  function route(from, to, slow = () => 1) {
    const a = snap(from.x, from.z, from.heading ?? null), b = snap(to.x, to.z);
    if (!a || !b) return null;
    const pace = (road) => slow(road) / SPEED[road.level];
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
        for (const e of out.get(key) ?? []) push(e.to, c + e.road.len * pace(e.road) + 1.5, { e, from: key });
      }
      if (!last) return null;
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
        else if (kind) steps.push({ s: len, kind, road: p.road });
        else if (other && city.names[p.road.name] && !(near && len - near.s < 60)) steps.push({ s: len, kind: 'straight', road: p.road });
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
      time += Math.abs(p.b - p.a) * pace(p.road);
      const [q, r] = pts.slice(-2);
      before = { road: p.road, h: Math.atan2(r[0] - q[0], r[1] - q[1]) };
    }
    if (line.x.length < 2) return null;
    steps.push({ s: len, kind: 'arrive', road: b.road });
    return { ...line, len, time, steps, to };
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

  return { route, follow, snap };
}

// что сказать водителю
const TURN = { left: 'Поверните налево', right: 'Поверните направо', back: 'Развернитесь', straight: 'Двигайтесь прямо', arrive: 'Вы приехали' };
export const meters = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} км` : `${Math.max(0, Math.round(m / 10) * 10)} м`);
export function phrase(step, left, name = '') {
  if (step.kind === 'arrive') return left < 45 ? TURN.arrive : `До места ${meters(left)}`;
  const what = TURN[step.kind];
  const text = left < 45 ? what : `Через ${meters(left)} ${what[0].toLowerCase()}${what.slice(1)}`;
  return name && step.kind !== 'back' ? `${text}, ${name}` : text;
}

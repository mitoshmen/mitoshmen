// Машины-боты. Место каждой считается из общего времени сервера, поэтому все игроки видят один и тот же поток.
import { LANE } from './city.js';
import { busy, piled, share } from './jams.js';

const PACE = [16.5, 13.5, 11], SPACING = [95, 120, 190], DENSE = [13, 17, 60];
const CRAWL = 0.62; // на сколько падает скорость, когда улица забита полностью
export const FLEET = ['sunqar', 'samal', 'tulpar', 'barys', 'sultan', 'sunqar', 'altai', 'barys', 'samal', 'sunqar', 'tulpar', 'dauyl', 'samal', 'altai', 'sultan', 'qyran'];
export const PAINTS = [0xe9ecf2, 0x15161c, 0x8b929e, 0xb3121f, 0x1d4fa8, 0xd8d2c2, 0x2f5d4a, 0x5b2333];

// Маршруты: дороги склеиваются в длинные пути по ходу движения, каждая полоса используется один раз
export function buildRoutes(roads) {
  const edges = [], out = new Map();
  for (const road of roads) {
    if (road.level > 2 || road.len < 4) continue;
    for (const back of road.one ? [false] : [false, true]) {
      const p = road.pts, n = p.length;
      const pts = back ? Array.from({ length: n }, (_, i) => p[n - 2 - (i & ~1) + (i & 1)]) : p;
      const e = { road, pts, from: back ? road.to : road.from, to: back ? road.from : road.to,
        a: Math.atan2(pts[2] - pts[0], pts[3] - pts[1]), b: Math.atan2(pts[n - 2] - pts[n - 4], pts[n - 1] - pts[n - 3]), used: false, back };
      edges.push(e);
      if (!out.has(e.from)) out.set(e.from, []);
      out.get(e.from).push(e);
    }
  }
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
  const next = (e) => {
    let best = null, cost = 1.1;
    for (const n of out.get(e.to) ?? []) {
      if (n.used || (n.road === e.road && n.back !== e.back)) continue;
      const c = turn(e.b, n.a) + (n.road.name === e.road.name ? 0 : 0.35);
      if (c < cost) [best, cost] = [n, c];
    }
    return best;
  };
  const fed = new Set(edges.map(next).filter(Boolean));
  const routes = [];
  for (const start of [...edges.filter((e) => !fed.has(e)), ...edges].sort((a, b) => a.road.level - b.road.level)) {
    if (start.used) continue;
    const pts = [], half = [];
    let len = 0;
    for (let e = start; e && len < 9000; e = next(e)) {
      e.used = true;
      // точка, куда приходится середина правой полосы: у односторонних дорог линия идёт посередине
      const side = e.road.one ? 0 : e.road.width / 4;
      for (let i = pts.length ? 2 : 0; i < e.pts.length; i += 2) {
        pts.push(e.pts[i], e.pts[i + 1]);
        half.push(side);
      }
      len += e.road.len;
    }
    if (len < 260) continue;
    const at = [0], box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pts.length; i += 2) {
      if (i) at.push(at.at(-1) + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      box[0] = Math.min(box[0], pts[i]);
      box[1] = Math.min(box[1], pts[i + 1]);
      box[2] = Math.max(box[2], pts[i]);
      box[3] = Math.max(box[3], pts[i + 1]);
    }
    const { level, one, width } = start.road;
    routes.push({ id: routes.length, pts, half, at, box, len: at.at(-1), pace: PACE[level] * (0.92 + ((routes.length * 7) % 10) / 60), lanes: Math.max(1, Math.floor((one ? width : width / 2) / LANE)), share: share(start.road), count: Math.floor(len / (SPACING[level] + (DENSE[level] - SPACING[level]) * share(start.road))), calm: 0 });
    const route = routes.at(-1);
    route.calm = Math.min(1, len / SPACING[level] / Math.max(1, route.count)); // какая доля машин едет ночью
  }
  return routes;
}

export function pointOn(route, s, lane, out = {}) {
  const { at, pts, half } = route;
  let lo = 0, hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= s) lo = mid;
    else hi = mid;
  }
  const k = (s - at[lo]) / (at[hi] - at[lo] || 1), i = lo * 2, j = hi * 2;
  const dx = pts[j] - pts[i], dz = pts[j + 1] - pts[i + 1], len = Math.hypot(dx, dz) || 1;
  const off = half[lo] + (half[hi] - half[lo]) * k + (lane - (route.lanes - 1) / 2) * LANE;
  out.x = pts[i] + dx * k - (dz / len) * off;
  out.z = pts[i + 1] + dz * k + (dx / len) * off;
  out.h = Math.atan2(dx, dz);
  return out;
}

// hours(секунды) — время суток в часах без сброса в полночь
export function createTraffic(city, clock, signals = null, hours = (time) => time / 3600) {
  const routes = buildRoutes(city.roads);
  const near = new Map(); // машины рядом с игроком
  let scanned = -1;
  const spot = {}, ahead = {};
  // в час пик едут медленнее; путь — точный интеграл скорости, поэтому никто не прыгает
  const along = (route, n, time) => ((((n + ((n * 37) % 11) / 24) * (route.len / route.count) + route.pace * (time - CRAWL * route.share * 3600 * piled(hours(time)))) % route.len) + route.len) % route.len;
  const paceOf = (route, time) => route.pace * (1 - CRAWL * route.share * busy(hours(time)));
  const out = (route, n, time) => (n * 0.618034) % 1 < route.calm + (1 - route.calm) * busy(hours(time)); // выехала ли эта машина в такой час

  // все машины в радиусе; ближайшие first
  function scan(x, z, radius, limit) {
    const time = clock(), found = [];
    for (const route of routes) {
      const b = route.box;
      if (!route.count || x < b[0] - radius || x > b[2] + radius || z < b[1] - radius || z > b[3] + radius) continue;
      for (let n = 0; n < route.count; n++) {
        if (!out(route, n, time)) continue;
        const s = along(route, n, time);
        pointOn(route, s, 0, spot);
        const d = Math.hypot(spot.x - x, spot.z - z);
        if (d < radius) found.push([d, route, n]);
      }
    }
    found.sort((a, b) => a[0] - b[0]);
    const keep = new Set();
    for (const [d, route, n] of found) {
      const id = `${route.id}:${n}`;
      if (keep.size >= limit) break;
      if (!near.has(id)) {
        // новая машина появляется только вдали, а не перед носом
        if (d < 70 && scanned >= 0) continue;
        const mix = route.id * 13 + n * 7;
        route.stops ??= signals ? signals.along(route.pts, route.at) : [];
        near.set(id, { id, s: 0, stops: route.stops, blocked: false, order: route.id * 1000 + n, route, n, lane: mix % route.lanes, kind: FLEET[mix % FLEET.length], color: PAINTS[(mix * 5 + n) % PAINTS.length], v: route.pace, delay: 0, stuck: 0, free: 0, hazard: 0, signal: 0, brake: false, x: null });
      }
      keep.add(id);
    }
    for (const [id, bot] of near) if (!keep.has(id) && Math.hypot(bot.x - x, bot.z - z) > 60) near.delete(id);
    scanned = time;
  }

  // others — машины живых игроков: {x, z}
  function update(dt, x, z, radius, limit, others) {
    const time = clock();
    if (scanned < 0 || time - scanned > 0.7 || time < scanned) scan(x, z, radius, limit);
    const list = [...near.values()];
    for (const bot of list) {
      const { route } = bot;
      let block = false;
      if (bot.x !== null) {
        const fx = Math.sin(bot.h), fz = Math.cos(bot.h), reach = 7.5 + bot.v * 0.9;
        const sees = (p, side) => {
          const dx = p.x - bot.x, dz = p.z - bot.z, f = dx * fx + dz * fz;
          return f > 0.5 && f < reach && Math.abs(dx * fz - dz * fx) < side;
        };
        block = others.some((p) => sees(p, 1.9));
        if (!block && time > bot.free)
          for (const o of list) {
            if (o === bot || o.x === null || !sees(o, 1.8)) continue;
            // двое смотрят друг на друга — первым едет тот, у кого меньше номер
            const dx = bot.x - o.x, dz = bot.z - o.z, f = dx * Math.sin(o.h) + dz * Math.cos(o.h);
            if (f > 0.5 && f < 12 && bot.order < o.order) continue;
            block = true;
            break;
          }
      }
      const pace = paceOf(route, time);
      let want = block ? 0 : pace * (bot.delay > 1 ? 1.3 : 1);
      bot.blocked = block;
      // красный: плавно встать перед стоп-линией; на жёлтый — только если успевает
      const stop = bot.x === null ? null : bot.stops.find((v) => v.s - 0.8 > bot.s);
      if (stop) {
        const left = stop.s - 3.4 - bot.s, light = signals.state(stop.j, stop.group, time);
        if (left < (bot.v * bot.v) / 7 + 10 && (light === 'red' || light === 'ready' || (light === 'yellow' && left > bot.v * 1.1))) want = left < 0.5 ? 0 : Math.min(want, Math.sqrt(7 * left));
      }
      bot.brake = want < bot.v - 0.3;
      bot.v += Math.max(-9 * dt, Math.min(3 * dt, want - bot.v));
      bot.delay = Math.max(0, bot.delay + (pace - bot.v) * dt);
      bot.stuck = bot.v < 0.5 && block ? bot.stuck + dt : 0;
      if (bot.stuck > 5) [bot.free, bot.stuck] = [time + 3, 0];
      const s = (((along(route, bot.n, time) - bot.delay) % route.len) + route.len) % route.len;
      bot.s = s;
      pointOn(route, s, bot.lane, spot);
      pointOn(route, Math.min(route.len, s + 22), bot.lane, ahead);
      const bend = Math.atan2(Math.sin(ahead.h - spot.h), Math.cos(ahead.h - spot.h));
      bot.signal = bend > 0.5 ? 1 : bend < -0.5 ? 2 : 0; // курс растёт влево
      if (bot.x === null || Math.hypot(spot.x - bot.x, spot.z - bot.z) > 25) Object.assign(bot, { x: spot.x, z: spot.z, h: spot.h });
      else {
        const k = Math.min(1, dt * 5);
        bot.x += (spot.x - bot.x) * k;
        bot.z += (spot.z - bot.z) * k;
        bot.h += Math.atan2(Math.sin(spot.h - bot.h), Math.cos(spot.h - bot.h)) * Math.min(1, dt * 4);
      }
    }
    return list;
  }

  return { routes, update, get size() { return routes.reduce((n, r) => n + r.count, 0); } };
}

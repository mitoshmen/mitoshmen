// Машины-боты. Место каждой считается из общего времени сервера, поэтому все игроки видят один и тот же поток.
import { patrolOf } from './physics.js';
import { LANE } from './city.js';
import { busy, piled, share } from './jams.js';

const PACE = [16.5, 13.5, 11], SPACING = [95, 120, 190], DENSE = [13, 17, 60];
const CRAWL = 0.62; // на сколько падает скорость, когда улица забита полностью
// чаще те, кого в Алматы больше
export const FLEET = ['sorokovka', 'zhetpis', 'kobalt', 'bestik', 'nexia', 'sonat', 'korolla', 'kruzak', 'oktasha', 'akcent', 'zhiga', 'rafik', 'onix', 'malibu', 'bestik', 'eska', 'eshka', 'dvadtsatka', 'tulpar', 'kobalt', 'qulan', 'sorokovka', 'matiz', 'chetverka', 'korolla', 'ikspyat', 'nexia', 'qaisar', 'semerka', 'akcent', 'tseshka', 'bestik', 'kruzak', 'kobalt', 'zhetpis', 'malibu', 'rafik', 'altai'];
export const PAINTS = [0xe9ecf2, 0x15161c, 0x8b929e, 0x7a0f18, 0x1b3560, 0xd8d2c2, 0x2f5d4a, 0x5b2333];

const REACT = 1.1, SLIDE = 0.34; // поворотник до перестроения, секунды; полос в секунду
const chance = (a, b, c = 0) => { // постоянное «случайное» число: у всех игроков одно и то же
  const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
export const lanesOf = (road) => Math.max(1, Math.floor((road.one ? road.width : road.width / 2) / LANE)); // полос в одну сторону

const PATROL = 0xf4f6fa; // патруль всегда белый
const BUSES = [0x2f9e5b, 0x2f9e5b, 0xe9ecf2], DWELL = 7; // сколько секунд автобус стоит на остановке

// подъём на эстакаду кончается посреди участка: точки пути ставим чаще
const dense = (p) => {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 15));
    for (let k = 1; k <= n; k++) out.push(p[i - 2] + ((p[i] - p[i - 2]) * k) / n, p[i - 1] + ((p[i + 1] - p[i - 1]) * k) / n);
  }
  return out;
};

// идёт ли улица вдоль трамвая хотя бы частью
const beside = (rail, road) => {
  for (let i = 0; i < road.pts.length; i += 2) if (rail.off(road.pts[i], road.pts[i + 1], 20)) return true;
  return false;
};

// Маршруты: дороги склеиваются в длинные пути по ходу движения, каждая полоса используется один раз
export function buildRoutes(roads, allowed = () => true, topAt = () => 0, rail = null) {
  const edges = [], out = new Map();
  for (const road of roads) {
    if (road.level > 2 || road.len < 4) continue;
    for (const back of road.one ? [false] : [false, true]) {
      const p = road.steep || (rail && beside(rail, road)) ? dense(road.pts) : road.pts, n = p.length;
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
      if (n.used || (n.road === e.road && n.back !== e.back) || !allowed(e.road, n.road)) continue;
      const c = turn(e.b, n.a) + (n.road.name === e.road.name ? 0 : 0.35);
      if (c < cost) [best, cost] = [n, c];
    }
    return best;
  };
  const fed = new Set(edges.map(next).filter(Boolean));
  const routes = [];
  for (const start of [...edges.filter((e) => !fed.has(e)), ...edges].sort((a, b) => a.road.level - b.road.level)) {
    if (start.used) continue;
    const pts = [], half = [], tops = [], parts = [];
    let len = 0;
    for (let e = start; e && len < 9000; e = next(e)) {
      e.used = true;
      // точка, куда приходится середина правой полосы: у односторонних дорог линия идёт посередине
      const side = e.road.one ? 0 : e.road.width / 4;
      for (let i = pts.length ? 2 : 0; i < e.pts.length; i += 2) {
        pts.push(e.pts[i], e.pts[i + 1]);
        half.push(side);
        parts.push(e.road);
        tops.push(topAt(e.road, e.pts[i], e.pts[i + 1]));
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
    // вдоль трамвая машины держатся правее рельсов и перронов
    const keep = rail && parts.some((r) => beside(rail, r)) ? parts.map((r, i) => {
      const a = Math.max(0, i - 1) * 2, b = Math.min(parts.length - 1, i + 1) * 2, dx = pts[b] - pts[a], dz = pts[b + 1] - pts[a + 1], d = Math.hypot(dx, dz) || 1;
      return rail.lane(pts[i * 2], pts[i * 2 + 1], dx / d, dz / d, r.width / 2);
    }) : null;
    const { level } = start.road;
    routes.push({ id: routes.length, pts, half, keep, tops, parts, level, at, box, len: at.at(-1), pace: PACE[level] * (0.92 + ((routes.length * 7) % 10) / 60), room: parts.map(lanesOf), lanes: Math.max(...parts.map(lanesOf)), share: share(start.road), count: Math.floor(len / (SPACING[level] + (DENSE[level] - SPACING[level]) * share(start.road))), calm: 0 });
    const route = routes.at(-1);
    route.calm = Math.min(1, len / SPACING[level] / Math.max(1, route.count)); // какая доля машин едет ночью
  }
  return routes;
}

// где на пути стоят автобусные остановки: [расстояние, …] по правой стороне
export function halts(route, stops) {
  const out = [];
  for (const { x, z, road } of stops) {
    if (x < route.box[0] - 30 || x > route.box[2] + 30 || z < route.box[1] - 30 || z > route.box[3] + 30) continue;
    for (let i = 0; i + 1 < route.parts.length; i++) {
      if (route.parts[i] !== road && route.parts[i + 1] !== road) continue;
      const ax = route.pts[i * 2], az = route.pts[i * 2 + 1], dx = route.pts[i * 2 + 2] - ax, dz = route.pts[i * 2 + 3] - az, len = Math.hypot(dx, dz) || 1;
      const s = ((x - ax) * dx + (z - az) * dz) / len, side = ((z - az) * dx - (x - ax) * dz) / len;
      if (s < 0 || s > len || side < 0 || side > 22) continue;
      out.push(route.at[i] + s);
      break;
    }
  }
  return out.sort((a, b) => a - b);
}

// lane — номер полосы от середины улицы (дробный, пока перестраивается); где полос меньше, поток сходится в крайнюю
export function pointOn(route, s, lane, out = {}, aside = 0) {
  const { at, pts, half, room } = route;
  let lo = 0, hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= s) lo = mid;
    else hi = mid;
  }
  const run = at[hi] - at[lo], k = (s - at[lo]) / (run || 1), i = lo * 2, j = hi * 2;
  const dx = pts[j] - pts[i], dz = pts[j + 1] - pts[i + 1], len = Math.hypot(dx, dz) || 1;
  // lane null — вплотную к правому бордюру
  // участок lo→hi — это дорога parts[hi]; на новую ширину машина переходит плавно, за первые 30 метров
  const place = (n) => (lane === null ? route.parts[n].width / 2 - 1.9 : half[n] + (Math.min(lane, room[n] - 1) + aside - (room[n] - 1) / 2) * LANE);
  let off = place(hi);
  if (lo > 0 && route.parts[lo] !== route.parts[hi]) {
    const m = Math.min(1, (s - at[lo]) / Math.min(30, run || 1));
    off = place(lo) + (off - place(lo)) * m * m * (3 - 2 * m);
  }
  out.room = room[hi];
  const a = route.keep?.[lo], b = route.keep?.[hi];
  if (a || b) {
    const kept = (r) => (r ? Math.max(r[0], Math.min(r[1], off)) : off);
    off = kept(a) + (kept(b) - kept(a)) * k;
  }
  out.x = pts[i] + dx * k - (dz / len) * off;
  out.z = pts[i + 1] + dz * k + (dx / len) * off;
  out.h = Math.atan2(dx, dz);
  out.y = route.tops[lo] + (route.tops[hi] - route.tops[lo]) * k;
  out.climb = Math.atan2(route.tops[hi] - route.tops[lo], len);
  return out;
}

// hours(секунды) — время суток в часах без сброса в полночь
export function createTraffic(city, clock, signals = null, hours = (time) => time / 3600) {
  const routes = buildRoutes(city.roads, city.joints.allowed, city.decks.along, city.transit);
  const near = new Map(), away = new Map(); // машины рядом с игроком; патрули, которые сейчас в погоне
  let scanned = -1, places = null;
  const placed = () => (places ??= city.data.stops.map(([hx, hz]) => ({ x: hx / 2, z: hz / 2, road: city.roadAt(hx / 2, hz / 2).segment?.road })));
  const spot = {}, ahead = {};
  // в час пик едут медленнее; путь — точный интеграл скорости, поэтому никто не прыгает
  // на широкой улице у каждого свой ход: то быстрее потока, то медленнее, поэтому соседи обгоняют друг друга
  const sway = (route, n) => {
    const much = (route.lanes > 1 ? 0.45 : 0.18) * Math.min(120, route.len / route.count);
    return [much, (Math.PI * 2) / Math.max(40, much * 2.1), chance(route.id, n, 5) * Math.PI * 2];
  };
  const drift = (route, n, time) => {
    const [much, w, at] = sway(route, n);
    return much * Math.sin(((time * w) % (Math.PI * 2)) + at);
  };
  const tempo = (route, n, time) => {
    const [much, w, at] = sway(route, n);
    return much * w * Math.cos(((time * w) % (Math.PI * 2)) + at);
  };
  // какую полосу водитель хочет сейчас: раз в полминуты-минуту передумывает
  const wish = (route, n, time) => {
    const every = 34 + chance(route.id, n, 1) * 30;
    return Math.floor(chance(route.id * 3 + n, Math.floor(time / every) % 9973, 2) * route.lanes);
  };
  const along = (route, n, time) => ((((n + ((n * 37) % 11) / 24) * (route.len / route.count) + drift(route, n, time) + route.pace * (time - CRAWL * route.share * 3600 * piled(hours(time)))) % route.len) + route.len) % route.len;
  const paceOf = (route, time) => route.pace * (1 - CRAWL * route.share * busy(hours(time)));
  const out = (route, n, time) => (n * 0.618034) % 1 < route.calm + (1 - route.calm) * busy(hours(time)); // выехала ли эта машина в такой час

  // все машины в радиусе; ближайшие first
  function scan(x, z, radius, limit) {
    const time = clock(), found = [];
    for (const route of routes) {
      const b = route.box;
      if (!route.count || x < b[0] - radius || x > b[2] + radius || z < b[1] - radius || z > b[3] + radius) continue;
      for (let n = 0; n < route.count; n++) {
        if (!out(route, n, time) || away.get(`${route.id}:${n}`) > time) continue;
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
        // место занято: выбираем другую полосу, а нет её — появимся позже
        const s0 = along(route, n, time), first = wish(route, n, time), lane = Array.from({ length: route.lanes }, (_, i) => (first + i) % route.lanes).find((v) => {
          pointOn(route, s0, v, spot);
          for (const o of near.values()) if (Math.hypot((o.x ?? o.x0) - spot.x, (o.z ?? o.z0) - spot.z) < 6.5) return false;
          return true;
        });
        if (lane === undefined) continue;
        const mix = route.id * 13 + n * 7, { x: x0, z: z0 } = spot;
        route.stops ??= signals ? signals.along(route.pts, route.at) : [];
        const bus = route.level < 2 && mix % 9 === 4 && (route.halts ??= halts(route, placed())).length > 0, patrol = !bus && route.level < 3 && mix % 19 === 6;
        near.set(id, { id, s: 0, stops: route.stops, blocked: false, order: route.id * 1000 + n, route, n, x0, z0, lane: bus ? null : lane, slide: null, room: route.lanes, think: chance(route.id, n, 3) * 3, turn: 0, bus, served: -1, dwell: 0, kind: bus ? 'bus' : patrol ? patrolOf(n) : FLEET[mix % FLEET.length], color: bus ? BUSES[mix % BUSES.length] : patrol ? PATROL : PAINTS[(mix * 5 + n) % PAINTS.length], v: route.pace, delay: 0, stuck: 0, free: 0, hazard: 0, signal: 0, brake: false, x: null });
      }
      keep.add(id);
    }
    for (const [id, bot] of near) if (!keep.has(id) && Math.hypot(bot.x - x, bot.z - z) > 60) near.delete(id);
    scanned = time;
  }

  // others — машины живых игроков: {x, z}
  function update(dt, x, z, radius, limit, others, sirens = [], winks = []) {
    const time = clock();
    if (scanned < 0 || time - scanned > 0.7 || time < scanned) scan(x, z, radius, limit);
    const list = [...near.values()];
    for (const bot of list) {
      const { route } = bot;
      let block = false;
      if (bot.x !== null) {
        const fx = Math.sin(bot.h), fz = Math.cos(bot.h), reach = (bot.bus ? 11.5 : 7.5) + bot.v * 0.9;
        const sees = (p, side) => {
          const dx = p.x - bot.x, dz = p.z - bot.z, f = dx * fx + dz * fz;
          return Math.abs((p.y ?? 0) - bot.y) < 2.5 && f > 0.5 && f < reach && Math.abs(dx * fz - dz * fx) < side;
        };
        // брошенную машину объезжают слева, живого человека и едущих — ждут
        const parked = others.some((p) => p.parked && sees(p, 1.9)), round = time < (bot.round ?? 0);
        if (parked && !round && bot.wait > 2) bot.round = time + 9;
        bot.wait = parked && !round ? (bot.wait ?? 0) + dt : 0;
        block = others.some((p) => !(p.parked && round) && sees(p, p.foot ? 1.5 : 1.9));
        const force = time < bot.free; // долго стоим на чужом пути: протискиваемся, но в машину своего потока не въезжаем
        if (!block)
          for (const o of list) {
            if (o === bot || o.x === null || (force && o.route !== route)) continue;
            if (Math.abs(o.x - bot.x) < 3.2 && Math.abs(o.z - bot.z) < 3.2 && Math.abs(o.y - bot.y) < 2 && bot.order > o.order) { // оказались почти в одной точке: один пропускает
              block = true;
              break;
            }
            // свой поток видно и за поворотом: считаем по пути, а не по прямой
            const lead = o.route === route ? o.s - bot.s : -1;
            if (lead > 0.5 && lead < reach && (bot.room < 2 || Math.abs((o.slide ?? route.lanes - 1) - (bot.slide ?? route.lanes - 1)) < 0.7)) {
              block = true;
              break;
            }
            if (!sees(o, 1.8)) continue;
            // двое смотрят друг на друга — первым едет тот, у кого меньше номер
            const dx = bot.x - o.x, dz = bot.z - o.z, f = dx * Math.sin(o.h) + dz * Math.cos(o.h);
            if (f > 0.5 && f < 12 && bot.order < o.order) continue;
            block = true;
            break;
          }
      }
      // сзади сирена — прижаться вправо и пропустить
      const urgent = bot.x !== null && !bot.bus && sirens.some((p) => {
        const dx = p.x - bot.x, dz = p.z - bot.z, f = dx * Math.sin(bot.h) + dz * Math.cos(bot.h);
        return f < 4 && f > -48 && Math.abs(dx * Math.cos(bot.h) - dz * Math.sin(bot.h)) < 9 && Math.cos(p.heading - bot.h) > 0.4;
      });
      bot.aside = (bot.aside ?? 0) + ((urgent ? 0.5 : time < (bot.round ?? 0) - 2 ? -0.85 : 0) - (bot.aside ?? 0)) * Math.min(1, dt * 1.6);
      // сзади моргнули дальним — уступить полосу; встречный иногда моргает в ответ
      for (const p of bot.x === null || bot.bus ? [] : winks) {
        const dx = p.x - bot.x, dz = p.z - bot.z, f = dx * Math.sin(bot.h) + dz * Math.cos(bot.h), side = Math.abs(dx * Math.cos(bot.h) - dz * Math.sin(bot.h)), same = Math.cos(p.heading - bot.h);
        if (same > 0.7 && f < -4 && f > -55 && side < 2.4 && bot.yield !== p.at) Object.assign(bot, { yield: p.at, ask: time + 6 });
        if (same < -0.7 && f > 4 && f < 70 && side < 12 && bot.yield !== p.at) Object.assign(bot, { yield: p.at, reply: chance(route.id, bot.n, p.at) < 0.5 ? time + 0.6 : 0 });
      }
      bot.high = !!bot.reply && time > bot.reply && time < bot.reply + 0.5 && (time - bot.reply) % 0.28 < 0.16;
      const pace = Math.max(2, paceOf(route, time) + tempo(route, bot.n, time)) * (urgent ? 0.55 : 1);
      // перестроение: по желанию или чтобы объехать медленного впереди. Сначала поворотник, потом плавно в соседнюю полосу
      if (!bot.bus && bot.x !== null) {
        bot.slide ??= bot.lane;
        const own = Math.min(bot.lane, bot.room - 1), moving = Math.abs(bot.slide - bot.lane) > 0.02;
        const fx = Math.sin(bot.h), fz = Math.cos(bot.h);
        const open = (to) => list.every((o) => {
          if (o === bot || o.x === null || Math.abs(o.y - bot.y) > 2.5) return true;
          const dx = o.x - bot.x, dz = o.z - bot.z, f = dx * fx + dz * fz, side = dz * fx - dx * fz; // вправо — плюс
          return f < -9 - Math.max(0, o.v - bot.v) * 2 || f > 12 || Math.abs(side - (to - own) * LANE) > 2.2 || Math.cos(o.h - bot.h) < 0;
        }) && others.every((o) => {
          const dx = o.x - bot.x, dz = o.z - bot.z, f = dx * fx + dz * fz;
          return f < -14 || f > 14 || Math.abs(dz * fx - dx * fz - (to - own) * LANE) > 2.2;
        });
        const slow = !moving && bot.room > 1 && list.some((o) => {
          if (o === bot || o.x === null || o.v > pace - 1.5) return false;
          const dx = o.x - bot.x, dz = o.z - bot.z, f = dx * fx + dz * fz;
          return f > 3 && f < 12 + bot.v * 1.6 && Math.abs(dz * fx - dx * fz) < 1.8 && Math.cos(o.h - bot.h) > 0.5;
        });
        bot.think -= dt;
        if (time < (bot.ask ?? 0) && !bot.turn && !moving) { // попросили: сначала вправо, нет места — влево
          const to = [own + 1, own - 1].find((v) => v >= 0 && v < bot.room && open(v));
          if (to !== undefined) Object.assign(bot, { turn: to < own ? 1 : 2, turnTo: to, wink: REACT * 0.5, think: 9, ask: 0 });
        }
        if (bot.turn) {
          bot.wink += dt;
          if (bot.wink > REACT) {
            if (open(bot.turnTo)) bot.lane = bot.turnTo;
            bot.turn = 0;
          }
        } else if (!moving && bot.think < 0 && bot.room > 1 && bot.v > 3) {
          bot.think = 1.2;
          const want = wish(route, bot.n, time), step = own + Math.sign(want - own);
          const to = slow ? [own - 1, own + 1].find((v) => v >= 0 && v < bot.room && open(v)) : step < bot.room && step !== own && open(step) ? step : undefined;
          if (to !== undefined) Object.assign(bot, { turn: to < own ? 1 : 2, turnTo: to, wink: 0, think: slow ? 5 : 2 });
        }
        const step = SLIDE * dt * Math.min(1, bot.v / 5);
        bot.slide += Math.max(-step, Math.min(step, bot.lane - bot.slide));
      }
      let want = block ? 0 : pace * (bot.delay > 1 ? 1.3 : 1);
      bot.blocked = block;
      // красный: плавно встать перед стоп-линией; на жёлтый — только если успевает
      const stop = bot.x === null ? null : bot.stops.find((v) => v.s - 0.8 > bot.s);
      if (stop) {
        const left = stop.s - 3.4 - bot.s, light = signals.state(stop.j, stop.group, time);
        if (left < (bot.v * bot.v) / 7 + 10 && (light === 'red' || light === 'ready' || (light === 'yellow' && left > bot.v * 1.1))) want = left < 0.5 ? 0 : Math.min(want, Math.sqrt(7 * left));
      }
      // автобус встаёт у остановки, высаживает и едет дальше
      if (bot.bus && bot.x !== null) {
        if (bot.s < bot.served - 60) bot.served = -1; // маршрут пошёл по кругу
        const halt = route.halts.find((v) => v > bot.s - 8 && v > bot.served);
        if (bot.dwell > 0) {
          bot.dwell -= dt;
          want = 0;
          if (bot.dwell <= 0) bot.served = halt;
        } else if (halt !== undefined) {
          const left = halt + 3 - bot.s; // двери напротив павильона
          if (left < (bot.v * bot.v) / 5 + 14) want = Math.min(want, Math.sqrt(5 * Math.max(0, left)));
          if (left < 1.2 && bot.v < 1.8) bot.dwell = DWELL;
        }
      }
      bot.brake = want < bot.v - 0.3;
      bot.v += Math.max(-9 * dt, Math.min(3 * dt, want - bot.v));
      bot.delay = Math.max(0, bot.delay + (pace - bot.v) * dt);
      bot.stuck = bot.v < 0.5 && block ? bot.stuck + dt : 0;
      if (bot.stuck > 5) [bot.free, bot.stuck] = [time + 3, 0];
      const s = (((along(route, bot.n, time) - bot.delay) % route.len) + route.len) % route.len;
      bot.s = s;
      const lane = bot.bus && Math.abs(bot.aside) >= 0.01 ? route.lanes - 1 : bot.bus ? null : bot.slide ?? bot.lane, aside = Math.abs(bot.aside) < 0.01 ? 0 : bot.aside;
      pointOn(route, s, lane, spot, aside);
      pointOn(route, Math.min(route.len, s + 22), lane, ahead, aside);
      bot.room = Math.min(spot.room, ahead.room);
      const bend = Math.atan2(Math.sin(ahead.h - spot.h), Math.cos(ahead.h - spot.h));
      bot.signal = bend > 0.5 ? 1 : bend < -0.5 || bot.dwell > 1 ? 2 : bot.turn || (bot.slide !== null && Math.abs(bot.slide - bot.lane) > 0.25 ? (bot.lane < bot.slide ? 1 : 2) : 0); // курс растёт влево
      if (bot.x === null || Math.hypot(spot.x - bot.x, spot.z - bot.z) > 25) Object.assign(bot, { y: spot.y, climb: spot.climb, x: spot.x, z: spot.z, h: spot.h });
      else {
        const k = Math.min(1, dt * 5);
        bot.y += (spot.y - bot.y) * k;
        bot.climb += (spot.climb - bot.climb) * k;
        bot.x += (spot.x - bot.x) * k;
        bot.z += (spot.z - bot.z) * k;
        const lean = bot.slide === null || Math.abs(bot.slide - bot.lane) < 0.03 ? 0 : (Math.sign(bot.slide - bot.lane) * SLIDE * LANE) / Math.max(6, bot.v); // нос чуть смотрит туда, куда перестраивается
        bot.h += Math.atan2(Math.sin(spot.h + lean - bot.h), Math.cos(spot.h + lean - bot.h)) * Math.min(1, dt * 4);
      }
    }
    return list;
  }

  // патруль сорвался в погоню: из потока он пропадает на несколько минут
  const take = (id) => {
    near.delete(id);
    away.set(id, clock() + 240);
  };
  return { routes, update, take, get size() { return routes.reduce((n, r) => n + r.count, 0); } };
}

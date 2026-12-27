// Город Алматы без графики: дороги, дома, где асфальт, куда можно ехать. Работает и в Node.
import { createDecks, topOf } from './decks.js';
import { createJoints } from './joints.js';
import { createTransit } from './transit.js';
import { ISLANDS, STATIONS, VENUES, localOf, parkedAt, paved, spotOf } from './venues.js';

export const TILE = 200;
export const WIDTH = [21, 15.5, 11, 7, 5], ONEWAY = [11.5, 10.5, 7.5, 5.5, 4]; // полная ширина: в обе стороны и односторонняя
export const LANE = 3.5;
export const sidewalk = (width) => width / 2 + 6.4; // середина тротуара от оси улицы: асфальт, арык, деревья, тротуар
const key = (i, j) => `${i},${j}`;
const cell = (v) => Math.floor(v / TILE);

function unpack(list) {
  const out = new Array(list.length);
  let x = 0, z = 0;
  for (let i = 0; i < list.length; i += 2) {
    x += list[i];
    z += list[i + 1];
    out[i] = x / 2;
    out[i + 1] = z / 2;
  }
  return out;
}

const within = (v, x, z) => {
  const [a, b] = localOf(v, x, z);
  return Math.abs(a) < v.w / 2 + 5 && b > -v.d / 2 - 5 && b < v.edge;
};

export function createCity(data, venues = [...VENUES, ...STATIONS]) {
  const names = data.names.map((n) => n[0]);
  const tiles = new Map(), segments = [];
  const tile = (x, z) => {
    const k = key(cell(x), cell(z));
    if (!tiles.has(k)) tiles.set(k, { i: cell(x), j: cell(z), roads: [], houses: [], trees: [], paths: [], things: [], stops: [], corners: [], zebras: [], pools: [], decks: new Set(), fences: [], parking: [], play: [], pitch: [] });
    return tiles.get(k);
  };
  const node = (x, z) => `${x},${z}`;

  const roads = data.roads.map(([level, name, flags, packed], id) => {
    const pts = unpack(packed), one = !!(flags & 1), link = !!(flags & 2);
    const road = { id, level, name, one, link, pts, width: flags & 4 ? 5.5 : one ? (link ? 5.5 : ONEWAY[level]) : WIDTH[level] };
    road.from = node(pts[0], pts[1]);
    road.to = node(pts.at(-2), pts.at(-1));
    return road;
  });
  for (const road of roads) {
    const p = road.pts;
    let s0 = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      // длинные участки режем, чтобы кусок карты находил их по середине
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az);
      if (!len) continue;
      const n = Math.max(1, Math.ceil(len / 90));
      for (let k = 0; k < n; k++) {
        const s = { road, level: road.level, name: road.name, width: road.width, s0: s0 + (len * k) / n, len: len / n, ux: (bx - ax) / len, uz: (bz - az) / len, ax: ax + ((bx - ax) * k) / n, az: az + ((bz - az) * k) / n, bx: ax + ((bx - ax) * (k + 1)) / n, bz: az + ((bz - az) * (k + 1)) / n };
        segments.push(s);
        tile((s.ax + s.bx) / 2, (s.az + s.bz) / 2).roads.push(s);
      }
      s0 += len;
    }
    road.len = s0;
  }
  for (const [h, packed, kind = 0] of data.buildings) {
    const pts = unpack(packed);
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    let area = 0, cx = 0, cz = 0;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      box[0] = Math.min(box[0], pts[i]);
      box[1] = Math.min(box[1], pts[i + 1]);
      box[2] = Math.max(box[2], pts[i]);
      box[3] = Math.max(box[3], pts[i + 1]);
      area += pts[j] * pts[i + 1] - pts[i] * pts[j + 1];
      cx += pts[i];
      cz += pts[i + 1];
    }
    const n = pts.length / 2;
    // на участках заведений стоят наши здания
    if (venues.some((v) => Math.hypot(cx / n - v.x, cz / n - v.z) < 90 && pts.some((_, i) => i % 2 === 0 && within(v, pts[i], pts[i + 1])))) continue;
    tile(cx / n, cz / n).houses.push({ h, kind, pts, box, area: area / 2, x: cx / n, z: cz / n });
  }
  // зелень и дворы с открытой карты
  const green = unpack(data.trees ?? []);
  for (let i = 0; i < green.length; i += 2) tile(green[i], green[i + 1]).trees.push(green[i], green[i + 1]);
  for (const name of ['parking', 'play', 'pitch']) for (const packed of data[name] ?? []) {
    const pts = unpack(packed), n = pts.length / 2;
    let x = 0, z = 0;
    for (let i = 0; i < pts.length; i += 2) {
      x += pts[i] / n;
      z += pts[i + 1] / n;
    }
    tile(x, z)[name].push(pts);
  }
  for (const packed of data.fences ?? []) {
    const p = unpack(packed);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (len < 1) continue;
      // отрезок записываем во все куски, через которые он идёт
      const seen = new Set();
      for (let d = 0; d <= len; d += Math.min(len, 40)) {
        const t = tile(p[i] + ((p[i + 2] - p[i]) * d) / len, p[i + 1] + ((p[i + 3] - p[i + 1]) * d) / len);
        if (!seen.has(t)) t.fences.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
        seen.add(t);
      }
    }
  }

  for (const v of venues) {
    // само здание и машины на парковке: сквозь них не проехать
    for (const [x, z, w, d] of [[0, 0, v.w, v.d], ...parkedAt(v).map(([a, b]) => [a, b, 1.7, 4.2]), ...(v.station ? ISLANDS : [])]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => spotOf(v, x + (a * w) / 2, z + (b * d) / 2));
      const xs = c.map((p) => p.x), zs = c.map((p) => p.z), mid = spotOf(v, x, z);
      tile(mid.x, mid.z).houses.push({ h: 0, venue: true, pts: c.flatMap((p) => [p.x, p.z]), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], area: w * d, x: mid.x, z: mid.z });
    }
  }

  // входы в метро: сквозь них не пройти, заходят спереди
  for (const [, , , x, z, h] of data.transit?.metro ?? []) {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => spotOf({ x, z, h }, a * 2.6, b * 5.5)), xs = c.map((p) => p.x), zs = c.map((p) => p.z);
    tile(x, z).houses.push({ h: 0, venue: true, pts: c.flatMap((p) => [p.x, p.z]), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], area: 57, x, z });
  }

  for (const [k, list] of Object.entries(data.things ?? {})) for (let i = 0; i < list.length; i += 2) tile(list[i] / 2, list[i + 1] / 2).things.push([k, list[i] / 2, list[i + 1] / 2]);
  for (const [x, z, r] of data.fountains ?? []) tile(x / 2, z / 2).pools.push([x / 2, z / 2, r / 2]);
  for (const [x, z, name, flags] of data.stops) tile(x / 2, z / 2).stops.push({ x: x / 2, z: z / 2, name: data.stopNames?.[name] ?? '', flags });
  for (const [width, packed] of data.paths ?? []) {
    const p = unpack(packed);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (len > 0.5) tile((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2).paths.push({ ax: p[i], az: p[i + 1], ux: (p[i + 2] - p[i]) / len, uz: (p[i + 3] - p[i + 1]) / len, len, width });
    }
  }

  function* around(x, z, r = 1) {
    for (let i = cell(x) - r; i <= cell(x) + r; i++)
      for (let j = cell(z) - r; j <= cell(z) + r; j++) {
        const t = tiles.get(key(i, j));
        if (t) yield [key(i, j), t];
      }
  }

  const away = (s, x, z) => {
    const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    return Math.hypot(x - s.ax - s.ux * t, z - s.az - s.uz * t);
  };

  // ближайшая дорога: название и расстояние от края асфальта; skip — не считать эту дорогу
  // y — на какой высоте стоим: дорога над головой или под мостом не считается
  function roadAt(x, z, skip = null, y = null) {
    let best = null, gap = Infinity, named = '', namedGap = 6;
    for (const [, t] of around(x, z))
      for (const s of t.roads) {
        if (s.road === skip) continue;
        const g = away(s, x, z) - s.width / 2;
        if (y !== null && (s.h0 || s.h1 || Math.abs(y) > 2) && Math.abs(topOf(s, (x - s.ax) * s.ux + (z - s.az) * s.uz) - y) > 2.4) continue;
        if (g < gap) [best, gap] = [s, g];
        // рядом со съездом показываем большую улицу, а не безымянный кусок
        if (g < namedGap && names[s.name]) [named, namedGap] = [names[s.name], g];
      }
    return { name: named, gap, segment: best };
  }

  function houseAt(x, z) {
    for (const [, t] of around(x, z))
      for (const house of t.houses) {
        const { box, pts } = house;
        if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
        let inside = false;
        for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2)
          if (pts[i + 1] > z !== pts[j + 1] > z && x < ((pts[j] - pts[i]) * (z - pts[i + 1])) / (pts[j + 1] - pts[i + 1]) + pts[i]) inside = !inside;
        if (inside) return house;
      }
    return null;
  }
  const blocked = (x, z) => houseAt(x, z) !== null;

  // точка внутри дома: направление и расстояние до ближайшей стены, иначе null
  function push(x, z) {
    let best = null;
    for (const [, t] of around(x, z))
      for (const { box, pts } of t.houses) {
        if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) continue;
        let inside = false, near = null;
        for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
          const ax = pts[j], az = pts[j + 1], dx = pts[i] - ax, dz = pts[i + 1] - az;
          if (pts[i + 1] > z !== az > z && x < ((ax - pts[i]) * (z - pts[i + 1])) / (az - pts[i + 1]) + pts[i]) inside = !inside;
          const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ox = ax + dx * k - x, oz = az + dz * k - z, depth = Math.hypot(ox, oz);
          if (!near || depth < near.depth) near = { depth, x: ox / (depth || 1), z: oz / (depth || 1) };
        }
        if (inside && (!best || near.depth > best.depth)) best = near;
      }
    return best;
  }

  // где поставить машину на улице с таким названием, ближе всего к точке
  // место на дороге: у названной улицы — середина ближайшего отрезка, без названия — ближайшая точка к x, z
  // deep — до какого уровня дорог: 2 — улицы, 4 — ещё и дворовые проезды
  function place(name, x = 0, z = 0, along = 0.5, deep = 2) {
    let best = null, dist = Infinity;
    const onto = (s) => Math.max(5, Math.min(s.len - 5, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    for (const s of segments) {
      if (s.level > deep || s.len < 12 || (name && names[s.name] !== name)) continue;
      const at = name ? s.len / 2 : onto(s), d = Math.hypot(s.ax + s.ux * at - x, s.az + s.uz * at - z);
      if (d < dist) [best, dist] = [s, d];
    }
    if (!best) return null;
    const off = best.road.one ? (best.width > 9 ? LANE : 0) : best.width / 2 - LANE * 0.65; // правостороннее движение
    const d = name ? best.len * along : onto(best);
    return { x: best.ax + best.ux * d - best.uz * off, z: best.az + best.uz * d + best.ux * off, heading: Math.atan2(best.ux, best.uz) };
  }

  const pavedAt = (x, z, more) => venues.some((v) => Math.abs(v.x - x) < 90 && Math.abs(v.z - z) < 90 && paved(v, x, z, more));
  // весь участок заведения и полотно трамвая: здесь не растут чужие деревья
  const transit = data.transit ? createTransit(data.transit.lrt) : null;
  if (transit) transit.metro = data.transit.metro;
  const claimed = (x, z) => transit?.claimed(x, z, 0.6) || data.transit?.metro.some(([, , , a, b]) => Math.hypot(a - x, b - z) < 7.5) || venues.some((v) => {
    const [a, b] = localOf(v, x, z);
    return Math.abs(a) < v.w / 2 + 4 && b > -v.d / 2 - 3 && b < v.edge + (v.station ? 1 : -5); // у заправки вывеску видно с дороги
  });
  const city = { tile, tileAt: (x, z) => tiles.get(key(cell(x), cell(z))), data, names, roads, segments, venues, transit, claimed, around, roadAt, blocked, houseAt, push, paved: pavedAt, place, parks: data.parks.map(unpack), water: data.water.map(unpack) };
  city.joints = createJoints(city);
  city.decks = createDecks(city);
  // переход под мостом на плоской карте мог попасть на сам мост: оттуда его убираем
  city.joints.zebras = city.joints.zebras.filter((q) => {
    const high = Math.abs(city.decks.along(q.road, q.x, q.z)) > 1;
    if (high) q.road.zebras.splice(q.road.zebras.indexOf(q), 1);
    return !high;
  });
  for (const c of city.joints.corners) tile(c.x, c.z).corners.push(c);
  for (const c of city.joints.zebras) tile(c.x, c.z).zebras.push(c);
  return city;
}

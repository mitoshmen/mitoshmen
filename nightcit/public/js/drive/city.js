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

// дома в глубине кварталов (tools/build_almaty.py → houses.bin): 122 тысячи прямоугольников по восемь байт
function readSmall(buffer) {
  const n = new DataView(buffer).getUint32(0, true), at = (Type, from, size) => new Type(buffer.slice(4 + from * n, 4 + (from + size) * n));
  return { n, x: at(Int16Array, 0, 2), z: at(Int16Array, 2, 2), w: at(Uint8Array, 4, 1), d: at(Uint8Array, 5, 1), turn: at(Uint8Array, 6, 1), look: at(Uint8Array, 7, 1) };
}

const within = (v, x, z) => {
  const [a, b] = localOf(v, x, z);
  return Math.abs(a) < v.w / 2 + 5 && b > -v.d / 2 - 5 && b < v.edge;
};

// кусок карты: дома из глубины кварталов раскрываются, когда до него дошло дело, — в памяти телефона только те, что рядом
class Tile {
  constructor(i, j) {
    Object.assign(this, { i, j, main: [], deep: null, roads: [], trees: [], paths: [], things: [], stops: [], corners: [], zebras: [], pools: [], decks: new Set(), fences: [], frames: [], hoards: [], parking: [], play: [], pitch: [] });
  }
  get houses() {
    if (this.deep) {
      const more = this.deep;
      this.deep = null;
      more(this.main);
    }
    return this.main;
  }
}

export function createCity(data, venues = [...VENUES, ...STATIONS], small = null) {
  const names = data.names.map((n) => n[0]);
  const tiles = new Map(), segments = [];
  const tile = (x, z) => {
    const k = key(cell(x), cell(z));
    if (!tiles.has(k)) tiles.set(k, new Tile(cell(x), cell(z)));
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
    tile(cx / n, cz / n).main.push({ h, kind, pts, box, area: area / 2, x: cx / n, z: cz / n });
  }
  const transit = data.transit ? createTransit(data.transit.lrt) : null;
  const deep = small && readSmall(small), near = [...venues, ...(data.transit?.metro ?? []).map(([, , , x, z]) => ({ x, z }))];
  const unfold = (from, till) => (houses) => {
    for (let k = from; k < till; k++) {
      const x = deep.x[k] / 2, z = deep.z[k] / 2;
      if (near.some((v) => Math.abs(v.x - x) < 60 && Math.abs(v.z - z) < 60 && (v.w ? Math.abs(localOf(v, x, z)[0]) < v.w / 2 + 14 && Math.abs(localOf(v, x, z)[1]) < v.edge + 14 : Math.hypot(v.x - x, v.z - z) < 16)) || transit?.claimed(x, z, 6)) continue;
      const a = (deep.turn[k] * Math.PI) / 256, c = Math.cos(a), s = Math.sin(a), w = deep.w[k] / 8, d = deep.d[k] / 8;
      const pts = [], box = [x - Math.abs(c * w) - Math.abs(s * d), z - Math.abs(s * w) - Math.abs(c * d), x + Math.abs(c * w) + Math.abs(s * d), z + Math.abs(s * w) + Math.abs(c * d)];
      for (const [p, q] of [[-w, -d], [w, -d], [w, d], [-w, d]]) pts.push(x + c * p - s * q, z + s * p + c * q);
      houses.push({ h: deep.look[k] & 31, kind: deep.look[k] >> 5, pts, box, area: w * d * 4, x, z, deep: true });
    }
  };
  for (let k = 0, from = 0; deep && k < deep.n; k++) {
    const here = [cell(deep.x[k] / 2), cell(deep.z[k] / 2)];
    if (k + 1 < deep.n && cell(deep.x[k + 1] / 2) === here[0] && cell(deep.z[k + 1] / 2) === here[1]) continue;
    const t = tile(deep.x[k] / 2, deep.z[k] / 2), was = t.deep, own = unfold(from, k + 1);
    t.deep = was ? (list) => { was(list); own(list); } : own; // на границе кусков один дом мог округлиться к соседям
    from = k + 1;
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
  // стройки (tools/build_sites.py): каркасы домов и забор вокруг
  for (const [x, z, turn, floors, crane] of data.sites?.frames ?? []) tile(x / 2, z / 2).frames.push({ x: x / 2, z: z / 2, turn: (turn * Math.PI) / 512, floors, crane: !!crane });
  const hoards = (data.sites?.hoard ?? []).map(unpack);
  for (const [name, p] of [...(data.fences ?? []).map((packed) => ['fences', unpack(packed)]), ...hoards.map((p) => ['hoards', p])]) {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (len < 1) continue;
      // отрезок записываем во все куски, через которые он идёт
      const seen = new Set();
      for (let d = 0; d <= len; d += Math.min(len, 40)) {
        const t = tile(p[i] + ((p[i + 2] - p[i]) * d) / len, p[i + 1] + ((p[i + 3] - p[i + 1]) * d) / len);
        if (!seen.has(t)) t[name].push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
        seen.add(t);
      }
    }
  }

  for (const v of venues) {
    // само здание и машины на парковке: сквозь них не проехать
    for (const [x, z, w, d] of [[0, 0, v.w, v.d], ...parkedAt(v).map(([a, b]) => [a, b, 1.7, 4.2]), ...(v.station ? ISLANDS : [])]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => spotOf(v, x + (a * w) / 2, z + (b * d) / 2));
      const xs = c.map((p) => p.x), zs = c.map((p) => p.z), mid = spotOf(v, x, z);
      tile(mid.x, mid.z).main.push({ h: 0, venue: true, pts: c.flatMap((p) => [p.x, p.z]), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], area: w * d, x: mid.x, z: mid.z });
    }
  }

  // входы в метро: сквозь них не пройти, заходят спереди
  for (const [, , , x, z, h] of data.transit?.metro ?? []) {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => spotOf({ x, z, h }, a * 2.6, b * 5.5)), xs = c.map((p) => p.x), zs = c.map((p) => p.z);
    tile(x, z).main.push({ h: 0, venue: true, pts: c.flatMap((p) => [p.x, p.z]), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], area: 57, x, z });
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
        const ways = [];
        for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
          const ax = pts[j], az = pts[j + 1], dx = pts[i] - ax, dz = pts[i + 1] - az;
          if (pts[i + 1] > z !== az > z && x < ((ax - pts[i]) * (z - pts[i + 1])) / (az - pts[i + 1]) + pts[i]) inside = !inside;
          const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ox = ax + dx * k - x, oz = az + dz * k - z, depth = Math.hypot(ox, oz);
          const way = { depth, x: ox / (depth || 1), z: oz / (depth || 1) };
          ways.push(way);
          if (!near || depth < near.depth) near = way;
        }
        // стена общая с соседним домом — выходим через другую, иначе дома перекидывали бы машину друг другу
        if (inside) near = ways.sort((a, b) => a.depth - b.depth).find((w) => !houseAt(x + w.x * (w.depth + 0.05), z + w.z * (w.depth + 0.05))) ?? near;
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
  if (transit) transit.metro = data.transit.metro;
  // перед больницей, ЦОН или аптекой проход свободен: ни кустов, ни машин
  const doors = new Map();
  for (const [x, z, face, kind] of data.services ?? []) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const k = `${Math.floor(x / 40) + i},${Math.floor(z / 40) + j}`;
    if (!doors.has(k)) doors.set(k, []);
    doors.get(k).push([x, z, Math.sin(face), Math.cos(face), kind.startsWith('svc_') ? 5.6 : 3.6, kind.startsWith('svc_') ? 11 : 6]);
  }
  const entrance = (x, z) => !!doors.get(`${Math.floor(x / 40)},${Math.floor(z / 40)}`)?.some(([a, b, s, c, half, deep]) => {
    const out = (x - a) * s + (z - b) * c;
    return out > -1.5 && out < deep && Math.abs((x - a) * c - (z - b) * s) < half;
  });
  const claimed = (x, z) => entrance(x, z) || transit?.claimed(x, z, 0.6) || data.transit?.metro.some(([, , , a, b]) => Math.hypot(a - x, b - z) < 7.5) || venues.some((v) => {
    const [a, b] = localOf(v, x, z);
    return Math.abs(a) < v.w / 2 + 4 && b > -v.d / 2 - 3 && b < v.edge + (v.station ? 1 : -5); // у заправки вывеску видно с дороги
  });
  const water = data.water.map(unpack), wet = water.map((p) => [Math.min(...p.filter((_, i) => !(i % 2))), Math.min(...p.filter((_, i) => i % 2)), Math.max(...p.filter((_, i) => !(i % 2))), Math.max(...p.filter((_, i) => i % 2))]);
  const swim = (x, z) => water.some((p, n) => { // озёра и пруды
    const b = wet[n];
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
    let on = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on;
    return on;
  });
  // море: туда не заехать и не зайти. В наших городах вода подо льдом и снегом
  const sea = (x, z) => !!data.sea && swim(x, z) && roadAt(x, z).gap > 1;
  // клетка без дорог и домов тоже нужна: на ней растёт парк или роща, а не голый снег
  for (const k of [...tiles.keys()]) {
    const [i, j] = k.split(',').map(Number);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) tile((i + a + 0.5) * TILE, (j + b + 0.5) * TILE);
  }
  // в больнице, полиции или детском саду на первом этаже нет магазинов
  for (const [x, z, face, kind] of data.services ?? []) if (/^svc_(?!market|bazar|dealer)/.test(kind)) {
    const home = houseAt(x - Math.sin(face) * 1.2, z - Math.cos(face) * 1.2);
    if (home) home.civic = true;
  }

  const city = { swim, sea, hoards, tile, tileAt: (x, z) => tiles.get(key(cell(x), cell(z))), data, names, roads, segments, venues, transit, claimed, around, roadAt, blocked, houseAt, push, paved: pavedAt, place, parks: data.parks.map(unpack), water };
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

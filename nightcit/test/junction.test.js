import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { arrows, lanesOf, without } from '../public/js/drive/joints.js';
import { FLOOR, topOf } from '../public/js/drive/decks.js';
import { buildRoutes, createTraffic, halts } from '../public/js/drive/traffic.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const { joints, decks } = city;

test('дороги сходятся в настоящих узлах, углы скруглены и не выворачиваются', () => {
  const corners = joints.corners.filter((c) => c.kind === 'corner');
  assert.ok(corners.length > 30000);
  for (const c of corners) for (const [x, z] of c.arc) assert.ok(Number.isFinite(x + z) && Math.hypot(x - c.x, z - c.z) < 90);
  for (const r of city.roads) for (const e of r.ends) for (const side of [e.L, e.R]) assert.ok(side.k >= 0 && Number.isFinite(side.k + side.g + side.p + e.m));
});

test('переходы стоят на своих улицах, по одному на месте', () => {
  assert.ok(joints.zebras.length > 3000);
  for (const z of joints.zebras) assert.ok(decks.along(z.road, z.x, z.z) <= 1 && city.roadAt(z.x, z.z).gap < 0 && z.d >= 0 && z.d <= z.road.len + 0.1);
});

test('стрелки на полосах повторяют разрешённые повороты', () => {
  assert.deepEqual(arrows(3, { left: true, straight: true, right: true }), [{ left: true, straight: false, right: false }, { left: false, straight: true, right: false }, { left: false, straight: true, right: true }]);
  assert.deepEqual(arrows(2, { left: true, straight: false, right: true }), [{ left: true, straight: false, right: false }, { left: false, straight: false, right: true }]);
  assert.deepEqual(without(0, 10, [[2, 3], [9, 20]]), [[0, 2], [3, 9]]);
  assert.equal(lanesOf({ one: true, width: 11.5 }), 3);
});

test('запреты поворотов с карты действуют на ботов', () => {
  const { bans } = city.data;
  assert.ok(bans.length > 4000);
  assert.equal(joints.allowed(city.roads[bans[0]], city.roads[bans[1]]), false);
  for (const r of buildRoutes(city.roads, joints.allowed, decks.along)) for (let i = 1; i < r.parts.length; i++) assert.ok(r.parts[i] === r.parts[i - 1] || joints.allowed(r.parts[i - 1], r.parts[i]));
});

test('эстакады: наверх можно заехать, под мостом можно проехать', () => {
  assert.ok(decks.level.size > 60);
  for (const s of decks.raised) assert.ok(s.h0 >= -FLOOR - 0.01 && s.h1 >= -FLOOR - 0.01 && s.h0 <= 2 * FLOOR && Math.abs(s.h1 - s.h0) / s.len < 0.25);
  // высокий участок Сатпаева: сверху дорога на своей высоте, снизу — земля
  const s = decks.raised.find((q) => city.names[q.name] === 'Қаныш Сәтбаев көшесі' && q.h0 === FLOOR && q.h1 === FLOOR && q.len > 40), x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2;
  assert.equal(decks.at(x, z, FLOOR), FLOOR);
  assert.equal(decks.at(x, z, 0), 0);
  assert.equal(decks.wall(x, z, FLOOR), null);
  assert.equal(decks.wall(x, z, 0), null);
  const o = s.width / 2 + 0.3, edge = decks.wall(x - s.uz * o, z + s.ux * o, FLOOR);
  assert.ok(edge && edge.depth > 0, 'перила держат');
  assert.equal(topOf(s, 5), FLOOR);
});

test('тоннели: заезд вниз, проезд под улицей и выезд наверх', () => {
  const deep = city.roads.filter((r) => r.deep), routes = buildRoutes(city.roads, joints.allowed, decks.along).filter((r) => r.parts.some((q) => q.deep));
  assert.ok(deep.length > 50 && routes.length > 15);
  let under = 0;
  for (const r of routes) for (let i = 0; i < r.parts.length; i++) if (r.parts[i].deep && !r.parts[i - 1]?.deep) {
    // едем по середине дороги от места за 200 метров до спуска: высота под колёсами идёт за дорогой
    let y = null, from = r.at[i] - 200, lowest = 0;
    for (let j = 1; j < r.at.length; j++) {
      if (r.at[j] < from || r.at[j] > r.at[i] + 420) continue;
      const [ax, az, bx, bz] = r.pts.slice(j * 2 - 2, j * 2 + 2), len = Math.hypot(bx - ax, bz - az), h = Math.atan2(bx - ax, bz - az);
      for (let d = 0; d < len; d += 0.5) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
        y ??= r.tops[j - 1];
        const next = decks.at(x, z, y, h);
        assert.ok(Math.abs(next - y) < 0.6, `ступенька ${(next - y).toFixed(2)} у ${x.toFixed(0)},${z.toFixed(0)}`);
        y = next;
        lowest = Math.min(lowest, y);
      }
    }
    if (lowest < -FLOOR + 0.3) under++;
  }
  assert.ok(under > 15, `под землёй проехали ${under}`);
  // сверху над тоннелем обычная земля, внутри держат стены, в открытую выемку сбоку не съехать
  let lids = 0;
  for (const s of city.segments) if (s.h0 < -5.9 && s.h1 < -5.9) for (const [a, b] of s.cover ?? []) {
    const d = (a + b) / 2, x = s.ax + s.ux * d, z = s.az + s.uz * d;
    if (b - a < 2) continue;
    lids++;
    assert.equal(decks.at(x, z, 0), 0, `провал у ${x.toFixed(0)},${z.toFixed(0)}`);
    assert.ok(Math.abs(decks.at(x, z, -FLOOR) + FLOOR) < 0.01 && decks.inside(x, z, -FLOOR) && !decks.inside(x, z, 0));
  }
  assert.ok(lids > 200);
  // над въездом в тоннель на Саина стоит парапет: с крыши вниз не съехать
  assert.ok(decks.wall(-2121, 4175, 0) && decks.pit(-2121, 4175) && !decks.pit(-2131, 4152));
  const pit = city.segments.find((s) => s.road.deep && !s.cover?.length && s.h0 < -4 && s.h1 < -4 && s.len > 8 && [-1, 1].some((k) => city.roadAt(s.ax + s.ux * 5 - s.uz * k * (s.width / 2 + 2), s.az + s.uz * 5 + s.ux * k * (s.width / 2 + 2)).gap > 1));
  const k = [-1, 1].find((n) => city.roadAt(pit.ax + pit.ux * 5 - pit.uz * n * (pit.width / 2 + 2), pit.az + pit.uz * 5 + pit.ux * n * (pit.width / 2 + 2)).gap > 1), o = k * (pit.width / 2 - 0.2);
  assert.ok(decks.wall(pit.ax + pit.ux * 5 - pit.uz * o, pit.az + pit.uz * 5 + pit.ux * o, 0)?.depth > 0, 'ограда выемки держит');
});

test('высота дороги меняется без скачков', () => {
  for (const r of buildRoutes(city.roads, joints.allowed, decks.along)) for (let i = 1; i < r.tops.length; i++) assert.ok(Math.abs(r.tops[i] - r.tops[i - 1]) <= 0.35 + (r.at[i] - r.at[i - 1]) * 0.25, `${r.pts[i * 2]},${r.pts[i * 2 + 1]}`);
});

test('автобус останавливается у остановки и едет дальше', () => {
  const stops = city.data.stops.map(([x, z]) => ({ x: x / 2, z: z / 2, road: city.roadAt(x / 2, z / 2).segment?.road }));
  assert.ok(city.data.stops.filter((s) => s[2] >= 0).length > 1200, 'у остановок есть названия');
  const long = buildRoutes(city.roads, joints.allowed, decks.along).filter((r) => r.level < 2);
  assert.ok(long.reduce((n, r) => n + halts(r, stops).length, 0) > 600);
  let time = 40000, stood = 0, left = 0;
  const traffic = createTraffic(city, () => time, null, () => 12), seen = new Map();
  for (let i = 0; i < 900; i++, time += 0.1) for (const bot of traffic.update(0.1, -381, 385, 420, 60, [])) if (bot.bus) {
    const was = seen.get(bot.id);
    if (bot.dwell > 0 && bot.v < 0.4) { if (!was) { stood++; seen.set(bot.id, true); } } else if (was && bot.v > 2) { left++; seen.delete(bot.id); }
  }
  assert.ok(stood > 0 && left > 0, `стояли ${stood}, уехали ${left}`);
});

test('у подножия Көк-Төбе машину держит склон, на вершине 130 метров', async () => {
  const src = readFileSync(new URL('../public/js/drive/hill.js', import.meta.url), 'utf8').match(/export function createSlope[\s\S]*?\n}\n/)[0].replace('export ', '');
  const slope = new Function(`${src}; return createSlope;`)()(city.data.hill), [x, z, high] = city.data.hill;
  assert.ok(Math.abs(slope.height(x, z) - high) < 1);
  assert.equal(slope.height(x + 500, z), 0);
  assert.equal(slope.push(x + 500, z), null);
  assert.ok(slope.push(x + 100, z).depth > 50);
  for (const r of city.roads) for (let i = 0; i < r.pts.length; i += 2) assert.equal(slope.push(r.pts[i], r.pts[i + 1]), null, 'дорога внутри горы');
});

test('модели обочины на месте', () => {
  for (const f of ['models/details.glb', 'models/tower.glb', 'img/almaty/packed.jpg', 'img/almaty/wall.jpg', 'img/almaty/mosaic.jpg']) assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
  assert.ok(existsSync(new URL('../public/models/roadside.glb', import.meta.url)));
});

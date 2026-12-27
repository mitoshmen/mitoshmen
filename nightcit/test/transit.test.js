import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { PLATFORM, TRACK, createTransit, rideAt, rideTime } from '../public/js/drive/transit.js';
import { buildRoutes, pointOn } from '../public/js/drive/traffic.js';

const data = JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))), city = createCity(data), line = city.transit;

test('разгон и торможение сходятся с временем в пути', () => {
  for (const len of [40, 200, 900]) {
    const all = rideTime(len, 14, 1);
    assert.deepEqual(rideAt(all, len, 14, 1), [len, 0]);
    let was = 0;
    for (let t = 0; t <= all; t += 0.1) {
      const [d, v] = rideAt(t, len, 14, 1);
      assert.ok(d >= was && d - was < 1.45 && v <= 14.001);
      was = d;
    }
  }
});

test('линия и перроны свободны от домов и не висят в воздухе', () => {
  assert.equal(line.stops.length, 17);
  for (let s = 1; s < line.len; s += 6) for (const side of [-3.4, 0, 3.4]) {
    const p = line.on(s, side);
    assert.equal(city.blocked(p.x, p.z), false, `дом на рельсах: ${s}`);
    assert.ok(Math.abs(city.decks.at(p.x, p.z, 0)) < 0.1);
    const back = line.off(p.x, p.z);
    assert.ok(Math.abs(back.s - s) < 0.6 && Math.abs(back.side - side) < 0.2, `${s} ${side} → ${back.s} ${back.side}`);
  }
  for (const stop of line.stops) for (const side of [-1, 1]) for (const d of [-16, 0, 16]) {
    const p = line.on(stop.s + d, side * (PLATFORM.inner + PLATFORM.width / 2));
    assert.equal(city.blocked(p.x, p.z), false, `перрон «${stop.name}» в доме`);
    assert.deepEqual([line.platformAt(p.x, p.z)?.stop.i, line.platformAt(p.x, p.z)?.dir], [stop.i, side > 0 ? 0 : 1]);
  }
});

test('трамваи едут плавно, стоят на остановках и не сталкиваются', () => {
  assert.ok(line.count > 14 && line.count < 30);
  let was = line.trams(5000), stood = 0;
  for (let t = 5000.5; t < 5000 + line.cycle; t += 0.5) {
    const now = line.trams(t);
    now.forEach((a, i) => {
      assert.ok(Math.abs(a.s - was[i].s) < 7.2, 'прыжок');
      assert.ok(Math.abs(a.side - was[i].side) < 0.7, 'прыжок вбок');
      if (a.open) stood++, assert.ok(Math.abs(a.s - line.stops[a.stop].s) < 0.01 && a.side === (a.dir ? -TRACK : TRACK));
      for (const b of now.slice(i + 1)) if (Math.abs(a.s - b.s) < 33) assert.ok(Math.abs(a.side - b.side) > 2.9, `трамваи ${a.n} и ${b.n} на одном пути у ${a.s | 0}`);
    });
    was = now;
  }
  assert.ok(stood > 1000);
});

test('табло на остановке говорит правду', () => {
  for (const [stop, dir] of [[0, 0], [8, 0], [8, 1], [16, 1]]) {
    const time = 7777, wait = line.due(stop, dir, time);
    assert.ok(wait >= 0 && wait <= line.gap);
    assert.ok(line.trams(time + wait + 0.2).some((t) => t.stop === stop && t.dir === dir));
  }
});

test('перед трамваем поперечным улицам красный', () => {
  const signals = createSignals(city), crossed = signals.junctions.filter((j) => j.tram);
  assert.ok(crossed.length > 14, `перекрёстков с трамваем ${crossed.length}`);
  let seen = 0;
  for (let t = 9000; t < 9000 + 400; t += 1) for (const tram of line.trams(t)) if (tram.stop < 0) for (const j of crossed) {
    if (Math.abs(j.tram.s - tram.s) > 12 || Math.abs(tram.v) < 3) continue;
    seen++;
    assert.equal(signals.state(j, j.tram.group, t), 'red', `у ${j.id} трамваю не уступают`);
  }
  assert.ok(seen > 100);
});

test('машины вдоль линии держатся правее рельсов и перронов', () => {
  const routes = buildRoutes(city.roads, city.joints.allowed, city.decks.along, line);
  let checked = 0;
  for (const r of routes) for (let s = 0; s < r.len; s += 9) {
    const mid = pointOn(r, s, 0), p = line.off(mid.x, mid.z, 9);
    if (!p) continue;
    const q = line.on(p.s), along = Math.abs(Math.sin(mid.h) * Math.sin(q.h) + Math.cos(mid.h) * Math.cos(q.h));
    if (along < 0.97) continue; // поперечные улицы и повороты пересекают рельсы
    const road = city.roadAt(mid.x, mid.z).segment?.road;
    if (!road || road.level !== 1 || !/Төле би/.test(city.names[road.name])) continue;
    checked++;
    const need = line.stopNear(p.s, -1) ? PLATFORM.inner + PLATFORM.width + 0.7 : 4;
    assert.ok(p.far > need, `машина на рельсах: s ${p.s | 0}, от оси ${p.far.toFixed(1)}, нужно ${need}`);
  }
  assert.ok(checked > 800, `${checked}`);
});

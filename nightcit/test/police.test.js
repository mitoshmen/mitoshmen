import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createNav } from '../public/js/drive/nav.js';
import { createCar, isCar, step } from '../public/js/drive/physics.js';
import { createPolice } from '../public/js/drive/police.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const wide = city.segments.filter((s) => s.level < 2 && !s.road.link && Math.abs(city.decks.along(s.road, (s.ax + s.bx) / 2, (s.az + s.bz) / 2)) < 0.1).sort((a, b) => b.len - a.len)[0];
const at = (d, side = 3) => ({ x: wide.ax + wide.ux * d - wide.uz * side, z: wide.az + wide.uz * d + wide.ux * side, h: Math.atan2(wide.ux, wide.uz) });
const player = (d, speed) => {
  const p = at(d), me = Object.assign(createCar('semerka', p.x, p.z, p.h), { speed });
  return me;
};
const patrol = (d) => ({ id: 'bot', ...at(d, 6), y: 0, v: 10 });

test('без патруля рядом гонять и дрифтовать можно, при патруле начинается погоня', () => {
  for (const [near, mode] of [[false, 'calm'], [true, 'chase']]) for (const make of [(me) => (me.speed = 35), (me) => ((me.speed = 14), (me.slip = 0.6))]) {
    const police = createPolice(city, () => 0.5), me = player(20, 0);
    let first = null;
    for (let t = 0; t < 2; t += 0.1) {
      make(me);
      for (const e of police.update(0.1, t, me, { limit: 80, patrols: near ? [patrol(60)] : [] })) first ??= e;
    }
    assert.equal(police.mode, mode);
    if (near) assert.deepEqual([first.type, first.bot], ['start', 'bot']);
  }
});

test('остановился сразу — протокол без «неподчинения»; после оплаты патруль отпускает', () => {
  const police = createPolice(city, () => 0.5), me = player(20, 35);
  let caught = null;
  for (let t = 0; t < 40 && !caught; t += 1 / 30) {
    step(me, police.mode === 'chase' ? { brake: me.speed > 0.4 ? 1 : 0, hand: 1 } : {}, 1 / 30);
    for (const e of police.update(1 / 30, t, me, { limit: 80, patrols: [patrol(70)] })) if (e.type === 'caught') caught = { ...e, t };
  }
  assert.ok(caught, `${police.mode} ${police.units.map((u) => u.far)}`);
  assert.equal(caught.early, true);
  assert.deepEqual(caught.deeds.map((d) => d.why), ['speed']);
  assert.ok(caught.deeds[0].over > 15);
  police.release(caught.t);
  assert.equal(police.stars, 0);
  for (let t = caught.t; t < caught.t + 20; t += 0.1) police.update(0.1, t, me);
  assert.deepEqual([police.mode, police.units.length], ['calm', 0]);
});

test('погоня по настоящему маршруту: патруль держится следом, не въезжает в дома, машин и звёзд прибавляется', () => {
  const nav = createNav(city), from = city.place('Абай даңғылы', 0, 0), path = nav.route({ x: from.x, z: from.z, heading: from.heading }, { x: from.x + 1500, z: from.z - 1200 });
  assert.ok(path?.x?.length > 5, 'маршрут');
  const police = createPolice(city, () => 0.5), me = createCar('semerka', path.x[0], path.z[0], Math.atan2(path.x[1] - path.x[0], path.z[1] - path.z[0]));
  let i = 0, d = 0, near = 0, all = 0, inside = 0, top = 0, caught = 0;
  const was = new Map();
  police.update(0.1, 0, me);
  for (let t = 0.05; t < 90 && i < path.x.length - 1; t += 0.05) {
    const len = Math.hypot(path.x[i + 1] - path.x[i], path.z[i + 1] - path.z[i]) || 0.01;
    d += 19 * 0.05;
    while (d > len && i < path.x.length - 2) [d, i] = [0, i + 1];
    if (i >= path.x.length - 2) break;
    const l = Math.hypot(path.x[i + 1] - path.x[i], path.z[i + 1] - path.z[i]) || 0.01, h = Math.atan2(path.x[i + 1] - path.x[i], path.z[i + 1] - path.z[i]);
    Object.assign(me, { x: path.x[i] + ((path.x[i + 1] - path.x[i]) * d) / l, z: path.z[i] + ((path.z[i + 1] - path.z[i]) * d) / l, heading: h, course: h, speed: 19 });
    for (const e of police.update(0.05, t, me, { limit: 20, patrols: police.mode === 'calm' ? [{ id: 'b', x: me.x - 12 * Math.sin(h), z: me.z - 12 * Math.cos(h), y: 0, h, v: 15 }] : [] })) caught += e.type === 'caught';
    top = Math.max(top, police.stars);
    if (t < 12) continue;
    all++;
    if (police.units.some((u) => u.far < 45)) near++;
    for (const u of police.units) {
      if (city.blocked(u.x, u.z)) inside++;
      // едет как настоящая машина: не прыгает по карте и не разгоняется рывком
      const w = was.get(u.id);
      if (w) assert.ok(Math.hypot(u.x - w.x, u.z - w.z) < 3.6 && (u.speed - w.v) / 0.05 < 15.5, `рывок на ${t.toFixed(1)} с`);
      was.set(u.id, { x: u.x, z: u.z, v: u.speed });
    }
  }
  assert.ok(near / all > 0.8, `рядом ${near} из ${all}`);
  assert.equal(inside, 0);
  assert.ok(top >= 3 && !caught, `${top} ${caught}`);
});

test('спрятался — ищут, потом теряют; номер помнят, пока его не сменить', () => {
  const police = createPolice(city, () => 0.5), me = player(20, 35), seen = new Set();
  for (let t = 0; t < 1.5; t += 0.1) police.update(0.1, t, me, { limit: 80, patrols: [patrol(60)] });
  assert.equal(police.mode, 'chase');
  me.y = 40; // другой уровень: никто не видит
  me.speed = 0;
  let t = 1.5;
  for (; t < 60 && police.mode !== 'calm'; t += 0.1) for (const e of police.update(0.1, t, me)) seen.add(e.type);
  assert.ok(seen.has('lost') && seen.has('escaped'), [...seen].join());
  assert.equal(police.wanted, true);
  police.forget();
  assert.equal(police.wanted, false);
});

test('патрульную машину игроку не взять', () => assert.equal(isCar('kuzet'), false));

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { buildRoutes, pointOn } from '../public/js/drive/traffic.js';
import { CLEAN, createPdd, praise, wrongWay } from '../public/js/drive/pdd.js';
import { createPolice } from '../public/js/drive/police.js';
import { createCar } from '../public/js/drive/physics.js';
import { hits } from '../public/js/halls/heist.js';
import { HALLS } from '../public/js/halls/plan.js';
import { Room } from '../lib/room.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
test('встречная: справа от осевой можно, слева нельзя, по одностороннему — только по ходу', () => {
  let two = 0, one = 0;
  for (const s of city.segments) {
    if (s.len < 60 || s.level > 2 || s.road.link) continue;
    const spot = (side, way) => ({ x: s.ax + s.ux * s.len / 2 - s.uz * side * way, z: s.az + s.uz * s.len / 2 + s.ux * side * way, course: Math.atan2(s.ux * way, s.uz * way), speed: 12 });
    if (s.road.one) {
      one++;
      assert.equal(wrongWay(s, spot(0, 1)), false);
      assert.equal(wrongWay(s, spot(0, -1)), true);
    } else for (const way of [1, -1]) {
      two++;
      assert.equal(wrongWay(s, spot(2.5, way)), false);
      assert.equal(wrongWay(s, spot(-2.5, way)), true);
    }
  }
  assert.ok(two > 20 && one > 20, `${two} ${one}`);
});
test('машины-боты сами едут по правилам', () => {
  let n = 0, bad = 0;
  for (const r of buildRoutes(city.roads).slice(0, 400)) for (let at = 40; at < r.len - 40; at += 90) {
    const a = { ...pointOn(r, at, 0) }, b = { ...pointOn(r, at + 1, 0) }, { segment, gap } = city.roadAt(a.x, a.z);
    if (gap > 0) continue;
    n++;
    bad += wrongWay(segment, { x: a.x, z: a.z, course: Math.atan2(b.x - a.x, b.z - a.z), speed: 12 });
  }
  assert.ok(n > 300, String(n));
  assert.ok(bad / n < 0.03, `${bad} из ${n}`);
});
test('баллы: нарушение снимает и сбрасывает чистый путь, премию проверяет сервер', () => {
  const pdd = createPdd(), seen = [];
  for (let t = 0; t < 10; t += 0.5) seen.push(...pdd.update(0.5, t, { speed: 20, over: 30 }));
  assert.deepEqual(seen.map((e) => e.why), ['speed']);
  assert.ok(pdd.points < 100);
  for (let t = 20; t < 20 + CLEAN / 18; t += 0.5) seen.push(...pdd.update(0.5, t, { speed: 20 }));
  assert.equal(seen.at(-1).type, 'clean');
  const room = new Room(), p = room.join('А'), had = p.coins;
  assert.equal(room.clean(p.id), 0);
  for (let i = 0; i <= 200; i++) room.drive(p.id, { x: i * 10, z: 0, h: 0, car: 'nexia' }, 1e6 + i * 600);
  assert.equal(room.clean(p.id), praise(0));
  assert.equal(p.coins, had + praise(0));
  assert.equal(room.clean(p.id), 0);
});
test('ограбление: только у стойки, деньги после погони, попался — всё забрали', () => {
  const room = new Room(), p = room.join('А'), t = 1e12, h = HALLS.kaspi;
  assert.ok(room.heist(p.id, { do: 'start' }, t).error);
  const inside = () => { p.drive = null; [p.x, p.z] = [200, (h.room[1] + h.room[3]) / 2]; };
  inside();
  assert.equal(room.heist(p.id, { do: 'start' }, t).bank, 'kaspi');
  assert.ok(room.heist(p.id, { do: 'grab' }, t).loot > 0);
  assert.ok(room.heist(p.id, { do: 'grab' }, t + 10).error, 'слишком быстро');
  const { loot } = room.heist(p.id, { do: 'grab' }, t + 9000), had = p.coins;
  room.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' }, t + 10000);
  assert.equal(room.heist(p.id, { do: 'safe' }, t + 60000).sum, loot);
  assert.equal(p.coins, had + loot);
  assert.ok(room.heist(p.id, { do: 'safe' }, t + 60000).error);
  inside();
  assert.ok(room.heist(p.id, { do: 'start' }, t + 70000).error, 'охрана начеку');
  room.heist(p.id, { do: 'start' }, t + 9e6);
  room.heist(p.id, { do: 'grab' }, t + 9e6);
  room.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' }, t + 9.1e6);
  const was = p.coins, bill = room.police(p.id, { deeds: [{ why: 'flee', n: 1 }] });
  assert.ok(bill.loot > 0 && bill.list[0].why === 'heist' && p.coins < was);
  assert.equal(p.heist, null);
});
test('инспектор: за мелочь и вежливость прощает один раз, спорщику скидки нет', () => {
  const room = new Room(), p = room.join('А'), deeds = [{ why: 'dark', n: 1 }];
  room.drive(p.id, { x: 0, z: 0, h: 0, car: 'nexia' });
  assert.equal(room.police(p.id, { deeds, early: true, talk: 'sorry' }, 1e12).sum, 0);
  assert.ok(room.police(p.id, { deeds, early: true, talk: 'sorry' }, 1e12 + 1000).sum > 0);
  assert.equal(room.police(p.id, { deeds, early: true, talk: 'argue' }, 1e12).sum, 500);
});
test('после банка погоня начинается сразу с трёх звёзд; стрелка замка', () => {
  const police = createPolice(city, () => 0.5), s = city.segments.filter((v) => v.level < 2).sort((a, b) => b.len - a.len)[0], me = createCar('semerka', s.ax, s.az, 0);
  police.update(0.1, 1, me, {});
  police.raid(1.1, me);
  assert.equal(police.stars, 3);
  assert.equal(police.mode, 'chase');
  assert.ok(hits(0.05, [0.95, 0.2]) && !hits(0.5, [0.95, 0.2]));
});

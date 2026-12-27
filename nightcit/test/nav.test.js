import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createSignals } from '../public/js/drive/signals.js';
import { createNav, cue, lanes, meters, stretches } from '../public/js/drive/nav.js';
import { match, phrases, slug, spoken, streetTitle, streetWords } from '../public/js/drive/say.js';
import { busy, jam, score, slower } from '../public/js/drive/jams.js';
import { createSergek } from '../public/js/drive/sergek.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url))));
const nav = createNav(city), signals = createSignals(city), sergek = createSergek(city, signals);

test('маршрут находится между известными зданиями и идёт по дорогам', () => {
  const marks = city.data.marks;
  let found = 0, all = 0, worst = 0;
  for (let i = 0; i < marks.length; i++) for (const k of [3, 7]) {
    const [, ax, az] = marks[i], [, bx, bz] = marks[(i + k) % marks.length];
    if (Math.hypot(ax - bx, az - bz) < 300) continue;
    all++;
    const t = performance.now(), r = nav.route({ x: ax, z: az, heading: 0 }, { x: bx, z: bz });
    worst = Math.max(worst, performance.now() - t);
    if (!r) continue;
    found++;
    // центр большого здания далеко от дороги: до начала и от конца пути ещё есть отрезки, короче прямой всё вместе быть не может; запас сверху — на разворот на Аль-Фараби
    const away = Math.hypot(ax - bx, az - bz), ends = Math.hypot(r.x[0] - ax, r.z[0] - az) + Math.hypot(r.x.at(-1) - bx, r.z.at(-1) - bz);
    assert.ok(ends < 420 && r.len + ends > away - 1 && r.len < away * 3 + 3000, `${marks[i][0]}: ${r.len}, края ${ends}, прямо ${away}`);
    for (let n = 0; n < r.x.length; n += 5) assert.ok(city.roadAt(r.x[n], r.z[n]).gap <= 0);
    for (let n = 1; n < r.x.length; n++) assert.ok(r.at[n] >= r.at[n - 1]);
    assert.equal(r.steps.at(-1).kind, 'arrive');
  }
  console.log(`маршрутов ${found}/${all}, самый долгий расчёт ${worst.toFixed(0)} мс`);
  assert.ok(found === all);
});

test('односторонние улицы не проезжаются против движения', () => {
  const [, ax, az] = city.data.marks[0], [, bx, bz] = city.data.marks[9];
  const r = nav.route({ x: ax, z: az }, { x: bx, z: bz });
  for (let n = 1; n < r.x.length; n++) {
    const s = city.roadAt((r.x[n] + r.x[n - 1]) / 2, (r.z[n] + r.z[n - 1]) / 2).segment;
    if (r.road[n] !== s.road || !s.road.one || r.at[n] - r.at[n - 1] < 1) continue;
    assert.ok((r.x[n] - r.x[n - 1]) * s.ux + (r.z[n] - r.z[n - 1]) * s.uz > 0);
  }
});

test('следование: едем по линии, сбоку замечаем съезд', () => {
  const [, ax, az] = city.data.marks[2], [, bx, bz] = city.data.marks[8];
  const r = nav.route({ x: ax, z: az }, { x: bx, z: bz });
  let i = 0, s = -1;
  for (let n = 0; n < r.x.length; n++) {
    const f = nav.follow(r, r.x[n], r.z[n], i);
    assert.ok(f.off < 0.01 && f.s >= s - 0.01);
    [i, s] = [f.i, f.s];
  }
  assert.ok(nav.follow(r, r.x[4] + 4000, r.z[4]).off > 25);
});

test('предлагаем до трёх разных путей, самый быстрый первым', () => {
  const marks = city.data.marks, slow = (road) => slower(jam(road, 18.5));
  let several = 0;
  for (let i = 0; i < marks.length; i++) {
    const [, ax, az] = marks[i], [, bx, bz] = marks[(i + 5) % marks.length], list = nav.routes({ x: ax, z: az, heading: 0 }, { x: bx, z: bz }, slow);
    assert.ok(list.length >= 1 && list.length <= 3);
    several += list.length > 1;
    for (const r of list) {
      assert.ok(r.time >= list[0].time && r.len <= list[0].len * 2 + 300 && r.tag);
      const parts = stretches(r, (road) => jam(road, 18.5));
      assert.ok(Math.abs(parts.reduce((sum, p) => sum + p.to - p.from, 0) - r.len) < 1);
      for (const s of r.steps) if (s.kind === 'left' || s.kind === 'right') assert.equal(city.roadAt(s.x, s.z).gap <= 0, true);
    }
  }
  assert.ok(several > marks.length * 0.7, `выбор есть только в ${several} из ${marks.length}`);
});

test('голос предупреждает заранее, потом у поворота, и не повторяется', () => {
  const road = city.roads.find((r) => city.names[r.name]), step = { s: 2000, kind: 'left', road, lanes: 3 }, next = { s: 2060, kind: 'right', road, lanes: 2 }, memo = {}, said = [];
  for (let s = 0; s < 1996; s += 3) {
    const words = cue(memo, step, next, 2000 - s, 14);
    if (words) said.push(words.filter((w) => typeof w === 'string'));
  }
  assert.deepEqual(said, [['on-2000'], ['go-300-left'], ['now-left', 'then-right']]);
  // повернули, а следующий поворот уже рядом
  assert.equal(cue(memo, next, null, 60, 5)[0], 'go-50-right');
  assert.deepEqual(lanes(step), [true, false, false]);
  assert.deepEqual(lanes(next), [false, true]);
  assert.deepEqual(lanes({ kind: 'left', lanes: 1 }), []);
});

test('каждая фраза и улица записаны на двух языках', () => {
  const list = JSON.parse(readFileSync(new URL('../public/voice/streets.json', import.meta.url)));
  assert.deepEqual([...new Set(spoken(city).map(slug))].sort(), list);
  for (const lang of ['ru', 'kk']) for (const key of [...Object.keys(phrases(lang)), ...list.map((n) => `to-${n}`)]) {
    const file = new URL(`../public/voice/${lang}/${key}.mp3`, import.meta.url);
    assert.ok(existsSync(file) && statSync(file).size > 1200, `${lang}/${key}`);
  }
  assert.equal(phrases('ru')['go-200-right'], 'Через двести метров поверните направо');
  assert.equal(phrases('kk')['go-1000-left'], 'Бір шақырымнан кейін солға бұрылыңыз');
});

test('улицы называем правильно и находим в любом написании', () => {
  for (const [name, ru] of [['Абай даңғылы', 'на проспект Абая'], ['Розыбакиев көшесі', 'на улицу Розыбакиева'], ['Хиуаз Доспанова көшесі', 'на улицу Доспановой'], ['улица Алматинская', 'на улицу Алматинскую'], ['проспект Абая', 'на проспект Абая'], ['Ақсай көшесі', 'на улицу Аксай']]) assert.equal(streetWords(name, 'ru'), ru);
  assert.equal(streetWords('Абай даңғылы', 'kk'), 'Абай даңғылына');
  assert.equal(streetTitle('Шығыс айналма жолы'), 'Восточная объездная');
  assert.equal(meters(1240), '1,2 км');
  for (const [ask, name] of [['абая', 'Абай даңғылы'], ['пр. Аль-Фараби', 'Әл-Фараби даңғылы'], ['САТПАЕВА', 'Қаныш Сәтбаев көшесі'], ['толе би', 'Төле би көшесі'], ['сейфул', 'Сейфуллин даңғылы'], ['достык', 'Достық даңғылы'], ['клуб', 'Клуб «NightCit»']]) assert.ok(match(ask, name) >= 2, ask);
  assert.equal(match('абая', 'Төле би көшесі'), 0);
  assert.equal(match('', 'Абай даңғылы'), 0);
});

test('пробки: вечером плотнее, чем ночью', () => {
  assert.ok(busy(18.5) > 0.9 && busy(3) < 0.1);
  const big = city.roads.find((r) => r.level === 0);
  assert.ok(jam(big, 18) > jam(big, 3) && jam(big, 18) <= 1);
  assert.ok(slower(1) > slower(0) && score(18) > 6);
});

test('«Сергек» ловит превышение и прощает до 10 км/ч', () => {
  assert.ok(sergek.list.length > 40, String(sergek.list.length));
  const cam = sergek.list[0], fx = Math.sin(cam.h), fz = Math.cos(cam.h);
  const a = { x: cam.x - fx, z: cam.z - fz }, b = { x: cam.x + fx * 0.5, z: cam.z + fz * 0.5 };
  assert.ok(sergek.pass(a, b, cam.h, (cam.limit + 30) / 3.6).over === 30);
  assert.equal(sergek.pass(a, b, cam.h, (cam.limit + 8) / 3.6).over, 0);
  assert.equal(sergek.pass(b, a, cam.h, 40), null);
  assert.ok(sergek.ahead(cam.x - fx * 100, cam.z - fz * 100, cam.h).left > 90);
});

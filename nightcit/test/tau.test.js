import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOARD, COURSES, LIFTS, LIMIT, PRIZE, RINK, SKI, createCable, createCourse, createRelief, createWalls, crossed, glide, inStadium, lane, medal, onRink, rampsOf, rider, settle, spotsOf, treeHit } from '../public/js/tau/plan.js';
import { Room, START_COINS, within } from '../lib/room.js';
import { Slopes } from '../lib/slopes.js';
import { cleanBest } from '../lib/race.js';

const at = (name) => new URL(`../public/tau/${name}`, import.meta.url);
const load = () => JSON.parse(readFileSync(at('plan.json')));
const plan = settle(load()), raw = readFileSync(at('height.bin'));
const relief = createRelief(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('горы: высоты похожи на настоящие, лёд ровный', () => {
  for (let s = 0; s < 400; s += 20) assert.ok(Math.abs(relief.height(...lane(s))) < 0.15, `лёд на ${s} м: ${relief.height(...lane(s))}`);
  const base = relief.height(80, 1120), pass = relief.height(2510, 2751);
  assert.ok(base > 540 && base < 650, `Шымбулак выше Медеу на ${base}`);
  assert.ok(pass > 1400 && pass < 1560, `перевал выше на ${pass}`);
});

test('уклон считается верно: совпадает с разностью высот', () => {
  for (const [x, z] of [[600, 1400], [-1450, -1600], [1800, 2300], [-300.5, 47.3]]) {
    const g = { ...relief.ground(x, z) }, d = 0.05;
    assert.ok(Math.abs((relief.height(x + d, z) - relief.height(x - d, z)) / (2 * d) - g.dx) < 0.01);
    assert.ok(Math.abs((relief.height(x, z + d) - relief.height(x, z - d)) / (2 * d) - g.dz) < 0.01);
  }
});

test('круг катка — 400 метров и весь на льду', () => {
  const lap = createCourse(plan, 'lap');
  assert.ok(Math.abs(lap.line.long - 400) < 1, `${lap.line.long}`);
  for (const g of lap.gates) assert.ok(onRink(g.x, g.z, -2));
  assert.ok(!onRink(RINK.x + 90, RINK.z));
});

test('места стоят свободно: не в стене и не в ёлке', () => {
  const walls = createWalls(plan);
  for (const s of spotsOf(plan)) {
    assert.ok(!walls(s.x, s.z), `${s.id} в доме`);
    assert.ok(!treeHit(relief, s.x, s.z, 1), `${s.id} в ёлке`);
    if (s.id !== 'rink') assert.ok(!inStadium(s.x, s.z), `${s.id} на трибуне`);
  }
});

test('канаты идут от станции до станции и не касаются земли', () => {
  for (const id of Object.keys(LIFTS)) {
    const cable = createCable(plan.lifts[id]);
    let low = Infinity;
    for (let s = 0; s <= cable.long; s += 15) {
      const p = cable.rope(s);
      low = Math.min(low, p.y - relief.height(p.x, p.z));
    }
    assert.ok(low > 4.3, `${id}: кабина в ${low.toFixed(1)} м от каната до земли`);
  }
});

// автопилот: держит на ворота; умение 0…1
function ride(id, skill, gear = SKI) {
  const c = createCourse(plan, id), g = c.gates, r = rider(g[0].x - Math.sin(g[0].h) * 3, g[0].z - Math.cos(g[0].h) * 3, g[0].h), dt = 1 / 50, track = [];
  r.y = relief.height(r.x, r.z);
  let i = 0, t = 0, miss = 0, trees = 0;
  while (i < g.length && t < 500) {
    const e = wrap(r.h - Math.atan2(g[i].x - r.x, g[i].z - r.z)), ax = r.x, az = r.z;
    glide(r, { turn: Math.max(-1, Math.min(1, e * 2.5)), tuck: Math.abs(e) < 0.25 ? skill : 0.05, brake: skill < 1 && r.speed > 14 ? 0.5 : 0 }, relief, dt, gear);
    const hit = crossed(g[i], ax, az, r.x, r.z);
    if (hit) i++, (miss += hit < 0);
    if (treeHit(relief, r.x, r.z)) trees++;
    t += dt;
    track.push([r.x, r.z, t]);
  }
  return { t, miss, trees, done: i === g.length, track };
}
test('все спуски проходимы: и новичком, и в стойке, на лыжах и на доске', () => {
  for (const id of ['slalom', 'giant', 'downhill']) {
    const easy = ride(id, 0.6), fast = ride(id, 1), board = ride(id, 1, BOARD);
    for (const v of [easy, fast, board]) assert.ok(v.done && v.miss <= 1 && !v.trees, `${id}: ${JSON.stringify({ ...v, track: 0 })}`);
    assert.ok(fast.t < easy.t, `${id}: в стойке быстрее`);
    assert.equal(medal(id, fast.t), 'gold');
    assert.notEqual(medal(id, easy.t), 'none');
    assert.ok(fast.t > COURSES[id].least);
  }
});

test('с горы не падают сквозь снег, а трамплин подбрасывает', () => {
  const high = createRelief(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), [jump] = rampsOf(plan);
  high.ramps.push(...rampsOf(plan));
  const r = rider(jump.x - jump.fx * 60, jump.z - jump.fz * 60, jump.h);
  r.y = high.height(r.x, r.z);
  r.vx = jump.fx * 14;
  r.vz = jump.fz * 14;
  let flew = 0;
  for (let i = 0; i < 400; i++) {
    glide(r, { turn: 0, tuck: 0, brake: 0 }, high, 0.02);
    flew = Math.max(flew, r.high);
    assert.ok(r.high > -0.01 && Number.isFinite(r.x + r.y + r.z));
  }
  assert.ok(flew > 0.8, `взлетел на ${flew}`);
});

test('ехать в гору сам не начнёт, а тормоз останавливает', () => {
  const r = rider(605, 1410, 0), g = relief.ground(605, 1410);
  Object.assign(r, { y: g.y, h: Math.atan2(-g.dx, -g.dz) });
  for (let i = 0; i < 200; i++) glide(r, { turn: 0, tuck: 0, brake: 0 }, relief, 0.02);
  const going = r.speed;
  assert.ok(going > 4);
  for (let i = 0; i < 400; i++) glide(r, { turn: 0, tuck: 0, brake: 1 }, relief, 0.02);
  assert.ok(r.speed < 0.6, `осталось ${r.speed}`);
});

test('сервер: в горы и обратно, координаты в своих границах', () => {
  const room = new Room(), p = room.join('Айжан', {});
  room.climb(p.id);
  room.move(p.id, { x: 2510, y: 1487, z: 2751, ry: 1, g: 1 });
  assert.deepEqual([p.at, p.x, p.y, p.z, p.g], ['tau', 2510, 1487, 2751, 1]);
  room.move(p.id, { x: 99999, y: -9999, z: -99999, ry: 1, g: 77 });
  assert.deepEqual([p.x, p.y, p.z], [LIMIT.x, LIMIT.low, -LIMIT.z]);
  assert.ok(p.g <= 31);
  room.climb(p.id, true);
  assert.equal(p.at, undefined);
  assert.deepEqual({ x: p.x, y: p.y, z: p.z }, within(p.x, 0, p.z));
  room.climb(p.id);
  room.drive(p.id, { x: 1, z: 1, h: 0, car: 'bogus' });
  assert.equal(p.at, 'tau', 'неизвестная машина ничего не меняет');
});

function race(id, track, { speed = 1, skip = 0 } = {}) {
  const room = new Room(), slopes = (room.slopes = new Slopes(load())), p = room.join('Дәурен', {}), c = slopes.courses[id];
  room.climb(p.id);
  room.move(p.id, { x: c.gates[0].x, y: 0, z: c.gates[0].z, ry: 0 });
  const go = 1e9, ok = slopes.start(p, id, go);
  let t = 0;
  for (const [x, z, s] of track.slice(skip)) if (s - t >= 0.1) room.move(p.id, { x, y: 0, z, ry: 0, g: 1 }), (t = s);
  const end = track.at(-1);
  room.move(p.id, { x: end[0], y: 0, z: end[1], ry: 0, g: 1 });
  return { p, ok, slopes, done: slopes.done(p, { id, ms: end[2] * 1000 * speed, miss: 0 }, go + end[2] * 1000 + 150) };
}
test('сервер засчитывает честный слалом и платит один раз полностью', () => {
  const { track } = ride('slalom', 1), { p, ok, slopes, done } = race('slalom', track);
  assert.ok(ok);
  assert.equal(done.medal, 'gold');
  assert.equal(done.prize, PRIZE.gold);
  assert.equal(p.coins, START_COINS + PRIZE.gold);
  assert.equal(done.place, 1);
  assert.equal(p.best.slalom, done.ms);
  assert.equal(cleanBest(p.best).slalom, done.ms, 'рекорд хранится в кошельке');
  assert.equal(slopes.done(p, { id: 'slalom', ms: 1 }), null, 'второй раз тот же финиш не засчитан');
  assert.equal(slopes.board(1e9).slalom.length, 1);
  assert.ok(!('key' in slopes.board(1e9).slalom[0]), 'номер кошелька наружу не уходит');
});
test('сервер не верит слишком быстрому времени и прыжку к финишу', () => {
  const { track } = ride('slalom', 1), cheat = race('slalom', track, { speed: 0.5 });
  assert.ok(cheat.done.ms >= track.at(-1)[2] * 1000 - 1200, 'время не меньше того, что видел сервер');
  assert.equal(race('slalom', track.slice(-1)).done, null, 'перенёсся к финишу');
  const room = new Room(), slopes = new Slopes(load()), p = room.join('A', {});
  assert.equal(slopes.start(p, 'slalom'), false, 'старт только в горах');
  assert.equal(slopes.start(p, 'constructor'), false);
});

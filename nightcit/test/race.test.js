import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RACES, RIVALS, createPace, createRun, createTrack, prize, showScore } from '../public/js/drive/races.js';
import { CARS, createCar, step } from '../public/js/drive/physics.js';
import { Races, cleanBest } from '../lib/race.js';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';

const lines = JSON.parse(readFileSync(new URL('../public/almaty/races.json', import.meta.url)));
const city = () => {
  const mail = [], room = new Room(), races = (room.races = new Races(lines, { tell: (id, m) => mail.push([id, m]), crowd: () => [...room.players.values()].filter((p) => p.drive), random: () => 0.5 }));
  return { mail, room, races, of: (p, kind) => mail.filter(([id, m]) => id === p.id && m.do === kind).map(([, m]) => m) };
};
const sit = (room, p, at, now, more) => room.drive(p.id, { x: at.x, z: at.z, h: at.h, car: 'semerka', ...more }, now);
// проехать трассу ровно со скоростью v, кадр раз в 100 мс; slide — машина боком
function ride({ room, races }, p, id, go, v, { slide = 0, cut = null, claim } = {}) {
  const track = races.tracks[id], s0 = track.start - 5;
  for (let ms = 0; ms < 600000; ms += 100) {
    const s = s0 + (v * ms) / 1000;
    if (s > track.finish + 20) break;
    if (cut && s > cut[0] && s < cut[1]) continue;
    races.tick(go + ms);
    const at = track.spot(s);
    sit(room, p, { ...at, h: at.h + slide }, go + ms);
  }
  races.done(p, claim ?? ((track.length + 5) / v) * 1000, go + 600);
  return ((track.length + 5) / v) * 1000;
}

test('трассы: ворота по порядку, место на старте и точки на линии', () => {
  for (const id in RACES) {
    const t = createTrack(lines[id]);
    assert.ok(t.gates.every((s, i) => s > (t.gates[i - 1] ?? t.start) && s < t.finish), id);
    assert.ok(t.total >= t.finish + 60);
    const spots = [0, 1, 2, 3].map(t.slot);
    for (const a of spots) for (const b of spots) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2.6);
    for (let s = 60; s < t.finish; s += 137) assert.ok(Math.abs(t.along(t.spot(s).x, t.spot(s).z, s - 20).s - s) < 1);
  }
  assert.ok(Math.abs(createTrack(lines.mile).length - 402) < 1);
});

test('бот: с места, без рывков, быстрый быстрее, в повороте тормозит', () => {
  for (const id in RACES) {
    const t = createTrack(lines[id]), all = RIVALS.map((r, i) => createPace(t, r, i));
    assert.ok(all[0].finish > all[1].finish && all[1].finish > all[2].finish, id);
    for (const p of all) {
      let last = p.at(-1);
      assert.equal(p.at(-5).v, 0);
      for (let s = 0; s < p.finish / 1000 + 30; s += 0.1) {
        const now = p.at(s);
        assert.ok(Math.hypot(now.x - last.x, now.z - last.z) < 7.5 && now.v < 61);
        last = now;
      }
      assert.ok(last.v < 1, 'после финиша останавливается');
    }
    console.log(id, all.map((p) => showScore('mile', p.finish)).join(' '));
  }
});

test('на трассе нельзя пропустить ворота, поперёк линии финиш не засчитать', () => {
  const t = createTrack(lines.drift), run = createRun(t), a = t.spot(t.finish - 5), b = t.spot(t.finish + 5);
  assert.equal(run.move(a, b), null);
  for (const s of t.gates) assert.ok(run.move(t.spot(s - 3), t.spot(s + 3)));
  assert.equal(run.move(b, a), null, 'назад через финиш');
  assert.ok(Math.abs(run.move(a, b).finish - 0.5) < 0.02);
});

test('один на старте: три бота, приз, рекорд и место', () => {
  const c = city(), { room, races } = c, p = room.join('Айдос');
  assert.equal(races.call(p, 'mile', 0), false, 'без машины не зовут');
  sit(room, p, races.tracks.mile.slot(0), 0);
  assert.ok(races.call(p, 'mile', 0));
  const go = c.of(p, 'lobby')[0].left;
  races.tick(go - 3900);
  assert.equal(c.of(p, 'grid')[0].rivals.length, 3);
  const coins = p.coins, ms = ride(c, p, 'mile', go, 40), [end] = c.of(p, 'finish');
  assert.equal(end.place, 1);
  assert.ok(Math.abs(end.score - ms) < 5, `${end.score} ${ms}`);
  assert.equal(p.coins, coins + RACES.mile.prize);
  assert.ok(end.record && end.first && p.best.mile === end.score && p.race === null);
  assert.deepEqual(races.board(p).mile, [{ name: 'Айдос', score: end.score, me: 1 }]);
  assert.equal(JSON.stringify([...room.players.values()]).includes('best'), false);
});

test('друзья: приглашение, свои места, порядок по времени, ушедший не мешает', () => {
  const c = city(), { room, races } = c, [a, b, d] = ['А', 'Б', 'В'].map((n) => room.join(n));
  for (const [i, p] of [a, b, d].entries()) sit(room, p, races.tracks.mile.slot(i), 0);
  races.call(a, 'mile', 0);
  const [call] = c.of(b, 'call');
  assert.equal(call.host, 'А');
  assert.ok(races.join(b, call.n, 100) && races.call(d, 'mile', 200), 'позвал на ту же трассу — встал к ним');
  const go = 18000;
  races.tick(go - 3900);
  assert.equal(new Set(c.of(a, 'grid')[0].list.map((r) => r.slot)).size, 3);
  assert.equal(c.of(a, 'grid')[0].rivals.length, 1);
  const late = room.join('Г');
  sit(room, late, races.tracks.mile.slot(3), 0);
  assert.equal(races.join(late, call.n, go - 1000), false);
  races.leave(d);
  const track = races.tracks.mile, speed = new Map([[a, 30], [b, 45]]), wall = new Set();
  for (let ms = 0; ms < 20000; ms += 100) for (const [p, v] of speed) {
    const s = track.start - 5 + (v * ms) / 1000;
    if (s < track.finish + 10) sit(room, p, track.spot(s), go + ms);
    else if (!wall.has(p)) wall.add(p), races.done(p, (407 / v) * 1000, go + ms);
  }
  assert.equal(c.of(b, 'finish')[0].place, 1);
  assert.ok(c.of(a, 'finish')[0].place > c.of(b, 'finish')[0].place);
  assert.equal(c.of(a, 'table').at(-1).list.find((r) => r.name === 'В').gone, true);
  assert.equal(a.race, null);
});

test('обмануть судью нельзя', () => {
  const start = (id) => {
    const c = city(), p = c.room.join('Хитрец');
    sit(c.room, p, c.races.tracks[id].slot(0), 0);
    c.races.call(p, id, 0);
    const go = c.of(p, 'lobby')[0].left;
    c.races.tick(go - 3900);
    return { c, p, go };
  };
  let { c, p, go } = start('mile');
  c.races.done(p, 1000, go + 1000);
  assert.equal(c.of(p, 'finish').length, 0, 'одного слова игрока мало');
  ({ c, p, go } = start('mile'));
  const real = ride(c, p, 'mile', go, 40, { claim: 100 });
  assert.ok(c.of(p, 'finish')[0].score > real - 1000, 'своё время только около настоящего');
  ({ c, p, go } = start('ring'));
  ride(c, p, 'ring', go, 50, { cut: [400, 4300] });
  assert.equal(c.of(p, 'finish').length, 0);
  assert.equal(c.of(p, 'out').length, 1, 'перенос');
  ({ c, p, go } = start('mile'));
  c.races.tick(go + 61000);
  assert.match(c.of(p, 'out')[0].why, /Время/);
});

test('дрифт считает сервер, без заноса очков нет', () => {
  const got = [0, 0.7].map((slide) => {
    const c = city(), p = c.room.join('Боком');
    sit(c.room, p, c.races.tracks.drift.slot(0), 0);
    c.races.call(p, 'drift', 0);
    const go = c.of(p, 'lobby')[0].left;
    c.races.tick(go - 3900);
    ride(c, p, 'drift', go, 14, { slide });
    return c.of(p, 'finish')[0];
  });
  assert.ok(got[0].score < 60 && got[0].place === 4, `${got[0].score}`);
  assert.ok(got[1].score > 3200 && got[1].place === 1, `${got[1].score}`);
  assert.ok(prize('drift', 1, 100) < prize('drift', 1, 2000));
});

test('рекорды лежат в кошельке и возвращаются в таблицу', () => {
  const w = new Wallet('ключ'), c = city(), p = c.room.join('А');
  Object.assign(p.best, { mile: 11230, drift: 4200 });
  const token = w.save(p), again = city(), q = again.room.join('А', undefined, w.open(token));
  again.races.remember(q);
  assert.deepEqual(q.best, p.best);
  assert.equal(again.races.board(q).mile[0].score, 11230);
  assert.deepEqual(cleanBest({ mile: -1, ring: 'x', drift: 5, чужое: 1 }), { drift: 5 });
  assert.equal(showScore('mile', 11230), '11,23');
  assert.equal(showScore('ring', 125040), '2:05,04');
});

test('на обычной машине можно обогнать хотя бы одного бота', () => {
  const slow = createPace(createTrack(lines.mile), RIVALS[0], 1).finish / 1000, took = {};
  for (const kind in CARS) {
    const car = createCar(kind, 0, 0, 0);
    let t = 0;
    for (; car.z < 407 && t < 60; t += 1 / 60) step(car, { gas: 1 }, 1 / 60, { ice: 0.4 });
    took[kind] = +t.toFixed(1);
  }
  console.log('боты от', slow.toFixed(1), JSON.stringify(took));
  assert.ok(Object.values(took).filter((t) => t < slow).length >= Object.keys(took).length / 2);
});

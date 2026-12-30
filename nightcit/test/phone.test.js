// Телефон: симка, переводы, вклад, звонки
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, START_COINS } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';
import { NEW_SIM, deposit, grown, niceNumber, RATE, TOP } from '../public/js/phone/rules.js';

const two = () => {
  const r = new Room(), a = r.join({ name: 'А' }), b = r.join({ name: 'Б' });
  r.buySim(a.id, { op: 0, number: '102938' });
  r.buySim(b.id, { op: 1, number: '475869' });
  return { r, a, b };
};

test('симка: первая бесплатно, чужой номер не взять, красивый дороже', () => {
  const { r, a, b } = two();
  assert.equal(a.coins, START_COINS);
  assert.ok(r.buySim(b.id, { op: 1, number: '102938' }).error);
  assert.ok(r.buySim(b.id, { op: 7 }).error);
  assert.ok((b.coins = 2000, r.buySim(b.id, { op: 1, number: '777123' })).error, 'не хватает денег');
  assert.equal(r.buySim(b.id, { op: 2 }).price, NEW_SIM);
  assert.ok(niceNumber('111234') && niceNumber('123456') && niceNumber('121212') && !niceNumber('102938'));
});

test('перевод: деньги не появляются и не теряются', () => {
  const { r, a, b } = two();
  a.coins = b.coins = 100;
  assert.equal(r.pay(a.id, { number: '475869', sum: 40 }).sum, 40);
  assert.deepEqual([a.coins, b.coins], [60, 140]);
  for (const sum of [0, -5, 1.5, 61, NaN, '10', Infinity]) assert.ok(r.pay(a.id, { number: '475869', sum }).error, String(sum));
  assert.ok(r.pay(a.id, { number: '102938', sum: 1 }).error, 'себе нельзя');
  assert.deepEqual([a.coins, b.coins], [60, 140]);
});

test('вклад растёт по часам, но не дольше суток и не больше предела', () => {
  const HOUR = 3600e3, one = deposit(null, 1000, 600, 0);
  assert.deepEqual([one.save, one.coins], [[600, 0], 400]);
  assert.equal(grown(one.save, 10 * HOUR), 30);
  assert.equal(grown(one.save, 1000 * HOUR), 600 * RATE * 24);
  assert.equal(grown([1_000_000, 0], HOUR), TOP * RATE);
  assert.equal(grown(one.save, -HOUR), 0);
  const back = deposit(one.save, one.coins, -630, 10 * HOUR);
  assert.deepEqual([back.save, back.coins], [null, 1030]);
  assert.ok(deposit(one.save, 0, -601, 0).error && deposit(null, 5, 6, 0).error && deposit(null, 5, 0.5, 0).error);
});

test('симка и вклад переживают выход', () => {
  const { r, a } = two(), w = new Wallet('ключ');
  a.coins = 100;
  r.keepSafe(a.id, 30, 1000);
  const token = w.save(a);
  r.leave(a.id);
  const again = r.join({ name: 'А' }, null, w.open(token));
  assert.deepEqual([again.sim, again.save, again.coins], [[0, '102938'], [30, 1000], 70]);
});

test('звонок: слышно только после ответа, занятому и из чёрного списка не дозвониться', () => {
  const { r, a, b } = two(), c = r.join({ name: 'В' });
  r.buySim(c.id, { op: 0, number: '564738' });
  for (const p of [a, b, c]) Object.assign(p, { x: 40, z: 40 });
  assert.equal(r.ring(a.id, '475869').to, b);
  assert.ok(!r.canTalk(a.id, b.id));
  assert.ok(r.ring(c.id, '475869').error);
  assert.equal(r.pick(a.id), null, 'за другого трубку не взять');
  assert.equal(r.pick(b.id), a);
  assert.ok(r.canTalk(a.id, b.id) && r.canTalk(b.id, a.id) && !r.canTalk(c.id, b.id));
  assert.equal(r.hang(a.id), b);
  assert.ok(!r.canTalk(a.id, b.id) && !b.line);
  b.bans.add('102938');
  assert.ok(r.ring(a.id, '475869').error);
});

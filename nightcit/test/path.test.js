import { TOWNS } from '../public/js/drive/towns.js';
import { fare, roadKm, travel } from '../public/js/trips.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS, BUSINESS, GROW, bossed, cleanBiz, growPrice, income, levelOf, perHour } from '../public/js/money.js';
import { SALUTE, STEPS, TICKET, VISA, cleanPath, packPath, progress, rank } from '../public/js/path.js';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';
import { pay } from '../public/js/drive/orders.js';
import { local } from '../public/js/bazaar.js';

const HOUR = 3600e3;
test('бизнес растёт по ступеням, управляющий бережёт кассу', () => {
  const r = new Room(), p = r.join('А'), t = 1e12;
  p.coins = 5_000_000;
  assert.match(r.trade(p.id, { do: 'grow', i: 0 }, t).error, /купите/);
  assert.match(r.trade(p.id, { do: 'boss' }, t).error, /купите/);
  r.trade(p.id, { do: 'biz', i: 0 }, t);
  r.trade(p.id, { do: 'biz', i: 1 }, t);
  const had = p.coins, price = growPrice(p.biz, 1);
  assert.equal(r.trade(p.id, { do: 'grow', i: 1 }, t + HOUR).price, price);
  assert.equal(p.coins, had + BUSINESS[0].hour + BUSINESS[1].hour - price, 'касса не сгорела');
  assert.equal(perHour(p.biz), BUSINESS[0].hour + Math.round(BUSINESS[1].hour * GROW[1].hour));
  r.trade(p.id, { do: 'grow', i: 1 }, t + HOUR);
  assert.equal(levelOf(p.biz, 1), 2);
  assert.ok(r.trade(p.id, { do: 'grow', i: 1 }, t + HOUR).error, 'выше некуда');
  assert.equal(r.trade(p.id, { do: 'boss' }, t + HOUR).price, BOSS.price);
  assert.equal(income(p.biz, t + 999 * HOUR), perHour(p.biz) * BOSS.hours);
  for (const i of [-1, 99, '1', null]) assert.ok(r.trade(p.id, { do: 'grow', i }, t).error);
  // подделать ступени чужого бизнеса нельзя, управляющий остаётся
  assert.deepEqual(cleanBiz([1, 5, 0b1111]), [1, 5, 2]);
  assert.ok(bossed(cleanBiz([0, 0, 1 << 28])));
});

test('цели идут по очереди, награду платят один раз', () => {
  const r = new Room(), p = r.join('Б');
  assert.match(r.trade(p.id, { do: 'step' }).error, /0 из 3/);
  p.work = 3;
  const had = p.coins;
  assert.equal(r.trade(p.id, { do: 'step' }).sum, STEPS[0].prize);
  assert.equal(p.coins, had + STEPS[0].prize);
  assert.ok(r.trade(p.id, { do: 'step' }).error, 'машины ещё нет');
  p.coins = 1e8;
  r.trade(p.id, { do: 'buy', kind: 'semerka' });
  assert.ok(!r.trade(p.id, { do: 'step' }).error);
  r.flat(p.id, { do: 'buy', jk: 0 });
  assert.ok(!r.trade(p.id, { do: 'step' }).error);
  p.work = 20;
  for (const i of [0, 1, 2]) r.trade(p.id, { do: 'biz', i });
  for (let k = 0; k < 4; k++) assert.ok(!r.trade(p.id, { do: 'step' }).error, String(k));
  r.trade(p.id, { do: 'grow', i: 0 });
  r.trade(p.id, { do: 'grow', i: 0 });
  assert.ok(!r.trade(p.id, { do: 'step' }).error);
  assert.equal(STEPS[p.step].id, 'fly');
  assert.match(r.trade(p.id, { do: 'biz', i: 5 }).error, /на месте/);
  const before = p.coins;
  assert.equal(r.trade(p.id, { do: 'fly', to: 'dubai' }).price, VISA + TICKET);
  assert.equal(before - p.coins, VISA + TICKET);
  assert.equal(r.trade(p.id, { do: 'fly', to: 'dubai' }).price, TICKET, 'виза уже есть');
  assert.ok(r.trade(p.id, { do: 'fly', to: 'almaty', way: 'train' }).error && r.trade(p.id, { do: 'fly', to: '__proto__' }).error);
  // прилетел: новый вход с тем же кошельком
  const w = new Wallet('x'), saved = w.open(w.save(p));
  r.leave(p.id);
  const q = r.join('Б', {}, saved, 'dubai');
  assert.equal(q.town, 'dubai');
  assert.ok(!r.trade(q.id, { do: 'step' }).error);
  assert.ok(!r.trade(q.id, { do: 'biz', i: 5 }).error && !r.trade(q.id, { do: 'step' }).error);
  assert.ok(!r.trade(q.id, { do: 'salute' }, 1e12).error);
  assert.match(r.trade(q.id, { do: 'salute' }, 1e12 + 5000).error, /ещё идёт/);
  assert.ok(!r.trade(q.id, { do: 'step' }).error);
  assert.equal(progress(r.pathOf(q)), null);
  assert.equal(q.rank, rank(STEPS.length));
  assert.ok(q.coins >= SALUTE);
});

test('без визы в Дубай не пускают', () => {
  const r = new Room();
  assert.equal(r.join('В', {}, null, 'dubai').town, 'almaty');
});

test('запись пути не портится', () => {
  const p = { work: 7, step: 2, been: 1, seen: 0, gifts: 4, rides: 5 };
  assert.deepEqual(cleanPath(packPath(p)), p);
  assert.deepEqual(cleanPath([1e9, 99, 5, -1, 'x']), { work: 1e6, step: STEPS.length, been: 1, seen: 0, gifts: 0, rides: 0 });
  assert.deepEqual(cleanPath(null), { work: 0, step: 0, been: 0, seen: 0, gifts: 0, rides: 0 });
});

test('переезд носят пешком, на трансфер берут бизнес-класс', () => {
  const r = new Room(), p = r.join('Г'), go = (x, now, f, car = 'nexia') => r.drive(p.id, { x, z: 0, h: 0, car, f }, now), order = { cmd: 'take', kind: 'cargo', from: [0, 0], to: [900, 0] };
  go(0, 0);
  assert.equal(r.job(p.id, { ...order, kind: 'vip' }, 0), null);
  assert.ok(r.job(p.id, order, 0));
  assert.equal(r.job(p.id, { cmd: 'pick' }, 0), null, 'из машины коробки не берут');
  go(5, 1000, [5, 0, 0]);
  assert.ok(r.job(p.id, { cmd: 'pick' }, 1000));
  for (let i = 1; i <= 100; i++) go(i * 9, 1000 + i * 500);
  go(900, 52000, [900, 0, 0]);
  const got = r.job(p.id, { cmd: 'done' }, 52000);
  assert.equal(got.sum, pay('cargo', 900, { left: 99 }).sum);
  assert.ok(got.tips > 0);
  assert.equal(p.work, 1);
});

test('заграничный бизнес в здешних объявлениях не продают', () => {
  for (let d = 0; d < 60; d++) assert.ok(local('almaty', d * 86400e3).every((a) => a.type !== 'biz' || !BUSINESS[a.what].town));
});

test('поездки по стране: цена по расстоянию, попутчики делят бензин, без машины на машине не уедешь', () => {
  const { almaty, astana, taraz, dubai } = TOWNS, p = { coins: 50_000, cars: [], been: 0 };
  const far = roadKm(almaty, astana);
  assert.ok(far > 1050 && far < 1300 && roadKm(almaty, taraz) < 600);
  assert.ok(travel(p, { way: 'car' }, almaty, astana).error && travel(p, { way: 'toString' }, almaty, astana).error && travel(p, { way: 'train' }, almaty, almaty).error);
  assert.equal(travel(p, { way: 'train' }, almaty, astana).price, fare('train', far));
  assert.equal(p.coins, 50_000 - fare('train', far));
  p.cars.push('matiz');
  assert.equal(travel(p, { way: 'car', mates: 99 }, almaty, taraz).price, fare('car', roadKm(almaty, taraz), 3), 'попутчиков не больше трёх');
  assert.ok(fare('car', 500, 3) > 0 && fare('car', 500, 3) < fare('car', 500));
  p.coins = 0;
  assert.ok(travel(p, { way: 'plane' }, almaty, astana).error && travel(p, {}, almaty, dubai).error);
  assert.equal(travel(p, {}, dubai, almaty).price, 0, 'обратный билет уже куплен');
});

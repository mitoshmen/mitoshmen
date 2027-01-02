import test from 'node:test';
import assert from 'node:assert/strict';
import { BACK, BONUS, BUSINESS, FREE, GARAGE, GONE, LOAN, MENU, START, buyCar, cleanCars, earn, firstPay, income, loanFor, packCars, perHour, priceOfCar } from '../public/js/money.js';
import { CARS } from '../public/js/drive/physics.js';
import { HOMES } from '../public/js/flat/rules.js';
import { Room } from '../lib/room.js';
import { Wallet } from '../lib/wallet.js';
import { unpack } from '../lib/wallet.js';
import { fare, pay } from '../public/js/drive/orders.js';

const HOUR = 3600e3;
test('у каждой машины есть цена и класс, начать можно без денег', () => {
  assert.deepEqual(Object.keys(GARAGE).sort(), Object.keys(CARS).sort());
  assert.ok(FREE.length >= 3 && Object.values(GARAGE).every(([, cls]) => cls >= 0 && cls < 3));
  assert.ok(START + fare('taxi', 2500) * 2 > firstPay(priceOfCar('chetverka')), 'первый кредит — после нескольких поездок');
});

test('машину покупают сразу или в кредит, продают дешевле', () => {
  const r = new Room(), p = r.join('А');
  assert.match(r.trade(p.id, { do: 'buy', kind: 'kruzak' }).error, /Не хватает/);
  for (const kind of ['nexia', 'kuzet', '__proto__', null]) assert.ok(r.trade(p.id, { do: 'buy', kind }).error, String(kind));
  p.coins = 60_000;
  assert.ok(!r.trade(p.id, { do: 'buy', kind: 'sorokovka', credit: true }).error);
  assert.deepEqual([p.coins, p.debt, p.cars], [60_000 - firstPay(priceOfCar('sorokovka')), loanFor(priceOfCar('sorokovka')), ['sorokovka']]);
  assert.match(r.trade(p.id, { do: 'buy', kind: 'kobalt', credit: true }).error, /кредит/);
  const debt = p.debt, { bank } = earn(p, 4000);
  assert.deepEqual([bank, p.debt], [4000 * LOAN.cut, debt - bank]);
  r.trade(p.id, { do: 'sell', kind: 'sorokovka' });
  assert.equal(p.debt, debt - bank - priceOfCar('sorokovka') * BACK, 'продажа гасит долг');
  assert.ok(r.trade(p.id, { do: 'sell', kind: 'sorokovka' }).error);
});

test('кредитом нельзя намыть денег', () => {
  for (const kind of Object.keys(GARAGE).filter(priceOfCar)) {
    const p = { coins: 1e7, debt: 0, cars: [] };
    buyCar(p, kind, true);
    const r = new Room(), q = r.join('Б');
    Object.assign(q, p);
    r.trade(q.id, { do: 'sell', kind });
    assert.ok(q.coins - q.debt < 1e7, kind);
  }
  const r = new Room(), p = r.join('В');
  p.coins = 1e6;
  r.flat(p.id, { do: 'buy', jk: 5, credit: true });
  r.flat(p.id, { do: 'buy', jk: 0 });
  assert.ok(p.coins - p.debt + HOMES[0].price < 1e6, 'переезд туда и обратно');
});

test('на чужой машине не работают, в горы — только внедорожник, класс и сытость прибавляют', () => {
  const r = new Room(), p = r.join('А'), order = { cmd: 'take', kind: 'taxi', from: [0, 0], to: [900, 0] };
  const go = (car, x = 0, now = 0) => r.drive(p.id, { x, z: 0, h: 0, car }, now);
  go('kruzak');
  assert.equal(r.job(p.id, order, 0), null, 'тест-драйв');
  go('nexia');
  assert.equal(r.job(p.id, { ...order, kind: 'tour' }, 0), null);
  p.cars = ['kruzak'];
  go('kruzak');
  assert.ok(r.job(p.id, { ...order, kind: 'tour' }, 0));
  assert.ok(r.job(p.id, order, 0) && r.job(p.id, { cmd: 'pick' }, 1));
  for (let i = 1; i <= 100; i++) go('kruzak', i * 9, i * 500);
  p.fed = 1e9;
  const got = r.job(p.id, { cmd: 'done', stars: 5 }, 50_000);
  assert.deepEqual([got.sum, got.tips], Object.values(pay('taxi', 900, { stars: 5 }, 1.6 * 1.1)));
});

test('бизнес: касса копится сутки, покупка нового не сжигает старое', () => {
  const r = new Room(), p = r.join('А'), t = 1e12;
  p.coins = 1e6;
  r.trade(p.id, { do: 'biz', i: 0 }, t);
  assert.ok(r.trade(p.id, { do: 'biz', i: 0 }, t).error && r.trade(p.id, { do: 'biz', i: 9 }, t).error);
  assert.equal(income(p.biz, t + 2 * HOUR), 2 * BUSINESS[0].hour);
  assert.equal(income(p.biz, t + 900 * HOUR), 24 * BUSINESS[0].hour);
  assert.equal(income(p.biz, t - HOUR), 0);
  const was = p.coins;
  r.trade(p.id, { do: 'biz', i: 1 }, t + 2 * HOUR);
  assert.equal(p.coins, was + 2 * BUSINESS[0].hour - BUSINESS[1].price);
  assert.equal(perHour(p.biz), BUSINESS[0].hour + BUSINESS[1].hour);
  assert.ok(r.trade(p.id, { do: 'cash' }, t + 2 * HOUR).error);
  assert.ok(r.trade(p.id, { do: 'cash' }, t + 3 * HOUR).sum > 0);
});

test('бонус за вход: раз в день, растёт неделю', () => {
  const r = new Room(), p = r.join('А'), t = 1.7e12, day = 24 * HOUR;
  assert.deepEqual([0, 0, 1, 2, 9].map((d) => r.greet(p.id, t + d * day).bonus), [BONUS, 0, 2 * BONUS, 3 * BONUS, BONUS]);
  for (let d = 10; d < 30; d++) r.greet(p.id, t + d * day);
  assert.equal(p.day[1], 7);
});

test('имущество переживает выход, старые кошельки пересчитываются', () => {
  const w = new Wallet('ключ'), r = new Room(), p = r.join('А');
  Object.assign(p, { cars: cleanCars(2 ** (Object.keys(GARAGE).length + Object.keys(GONE).length) - 1), debt: 77, biz: [3, 5000], day: [20000, 4], coins: 1234 });
  assert.equal(cleanCars(packCars(p.cars)).length, Object.keys(GARAGE).length - FREE.length);
  const q = new Room().join('А', {}, w.open(w.save(p)));
  assert.deepEqual([q.cars, q.debt, q.biz, q.day, q.coins], [p.cars, 77, [3, 5000], [20000, 4], 1234]);
  assert.ok(!/debt|cars|biz/.test(JSON.stringify(q)), 'чужим не рассылается');
  assert.deepEqual([unpack({ coins: 5000, save: [100, 1] }).coins, unpack({ coins: 5000, save: [100, 1] }).save, unpack({ coins: 3 }).coins], [50_000, [1000, 1], START]);
  assert.ok(MENU.besh.price > MENU.tea.price);
});

test('за снятые с продажи машины хозяину возвращается вся цена, остальные остаются', () => {
  const bits = packCars(['sonat', 'kruzak', 'eska']);
  const p = unpack({ coins: 1000, v: 2, cars: bits });
  assert.deepEqual(p.cars, ['kruzak']);
  assert.ok([1000 + 680_000, 15_000 + 680_000].includes(p.coins));
  assert.deepEqual(cleanCars(packCars(p.cars)), ['kruzak']);
});

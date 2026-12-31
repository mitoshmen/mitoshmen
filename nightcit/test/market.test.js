import test from 'node:test';
import assert from 'node:assert/strict';
import { Market } from '../lib/market.js';
import { Room } from '../lib/room.js';
import { AUCTION, dayOf, local, quick, step, worth } from '../public/js/bazaar.js';
import { HOMES } from '../public/js/flat/rules.js';

const two = () => { const room = new Room(), a = room.join('Айдар'), b = room.join('Бота'); a.coins = b.coins = 5_000_000; return { room, a, b, said: [] }; };

test('объявления жителей: одинаковые весь день, назавтра другие, цены честные', () => {
  const now = Date.UTC(2026, 0, 5, 8), one = local('almaty', now);
  assert.deepEqual(one, local('almaty', now + 3600e3));
  assert.notDeepEqual(one, local('almaty', now + 86400e3));
  assert.notDeepEqual(one, local('astana', now));
  assert.equal(dayOf(now + 86400e3), dayOf(now) + 1);
  assert.equal(new Set(one.map((a) => a.id)).size, one.length);
  for (const a of one) assert.ok(a.price > quick(a.type, a.what), `${a.id}: на срочном выкупе не заработать`);
  for (const a of local('astana', now).filter((o) => o.type === 'home')) assert.equal(HOMES[a.what].town, 'astana');
});

test('машина между игроками: деньги и ключи меняются местами, дважды не продать', () => {
  const { room, a, b } = two(), told = [], m = new Market(room, { tell: (id, x) => told.push([id, x.do]) });
  a.cars = ['kobalt'];
  assert.match(m.sell(a.id, { type: 'car', what: 'malibu', price: 200_000 }).error, /не ваше/);
  assert.match(m.sell(a.id, { type: 'car', what: 'kobalt', price: 10 }).error, /Цена/);
  assert.ok(m.sell(a.id, { type: 'car', what: 'kobalt', price: 150_000 }).ok);
  assert.match(m.sell(a.id, { type: 'car', what: 'kobalt', price: 150_000 }).error, /уже/);
  const [ad] = m.list(b).list;
  assert.equal(ad.name, 'Айдар');
  assert.equal(ad.seller, undefined, 'чужой номер игрока не показываем');
  assert.match(m.buy(a.id, ad.id).error, /ваше/);
  assert.equal(m.buy(b.id, ad.id).price, 150_000);
  assert.deepEqual([a.cars, b.cars, a.coins, b.coins], [[], ['kobalt'], 5_150_000, 4_850_000]);
  assert.deepEqual(told, [[a.id, 'sold']]);
  assert.match(m.buy(b.id, ad.id).error, /продано/);
  room.leave(b.id);
});

test('ушёл из игры — объявление снято; кредит гасится первым', () => {
  const { room, a, b } = two(), m = new Market(room);
  a.cars = ['kobalt', 'onix'];
  a.debt = 100_000;
  m.sell(a.id, { type: 'car', what: 'kobalt', price: 140_000 });
  m.sell(a.id, { type: 'car', what: 'onix', price: 180_000 });
  m.buy(b.id, m.list(b).list.find((x) => x.what === 'kobalt').id);
  assert.equal(a.debt, 0);
  assert.equal(a.coins, 5_040_000);
  room.leave(a.id);
  assert.ok(!m.list(b).list.some((x) => x.name === 'Айдар'));
});

test('жильё: прежнее уходит в зачёт, бизнес отдаёт кассу хозяину', () => {
  const { room, a, b } = two(), m = new Market(room), now = Date.now();
  a.flat = { ...a.flat, jk: 6, n: 3 };
  b.flat = { ...b.flat, jk: 0, n: 1 };
  m.sell(a.id, { type: 'home', what: 6, price: 900_000 });
  assert.equal(m.buy(b.id, m.list(b).list[0].id).price, 900_000 - quick('home', 0));
  assert.equal(a.flat.jk, -1);
  assert.equal(b.flat.jk, 6);
  a.biz = [2, now - 3600e3];
  const had = a.coins;
  assert.equal(m.fast(a.id, { type: 'biz', what: 1, now }).sum, quick('biz', 1));
  assert.equal(a.coins, had + 4_500 + quick('biz', 1));
  assert.deepEqual(a.biz, [0, 0]);
});

test('аукцион: ставки растут, победитель платит, продавец получает', () => {
  const { room, a, b } = two(), told = [], m = new Market(room, { tell: (id, x) => told.push([id, x.do]), random: () => 0 });
  a.cars = ['kobalt'];
  assert.ok(m.put(a.id, { type: 'car', what: 'kobalt' }).ok);
  assert.match(m.fast(a.id, { type: 'car', what: 'kobalt' }).error, /аукционе/);
  let now = Date.now();
  m.tick(false, now);
  const { id, price } = m.show();
  assert.equal(price, Math.round((worth('car', 'kobalt') * AUCTION.start) / 1000) * 1000);
  assert.match(m.bid(a.id, id, now).error, /ваш лот/);
  assert.equal(m.bid(b.id, id, now).sum, price);
  assert.match(m.bid(b.id, id, now).error, /первая/);
  m.tick(true, (now += 4000)); // житель перебил
  assert.equal(m.show().price, price + step(price));
  assert.deepEqual(told.at(-1), [b.id, 'beaten']);
  while (m.show().price < worth('car', 'kobalt') * 0.62 || m.show().top !== b.id) { m.bid(b.id, id, now); m.tick(true, (now += 4000)); assert.ok(now < Date.now() + 400_000); }
  const last = m.show().price;
  m.tick(true, now + 200_000);
  assert.equal(m.show(), null);
  assert.deepEqual([a.cars, b.cars], [[], ['kobalt']]);
  assert.equal(b.coins, 5_000_000 - last);
  assert.equal(a.coins, 5_000_000 + last);
  assert.deepEqual(told.slice(-2), [[a.id, 'sold'], [b.id, 'won']]);
});

test('аукцион без зрителей стоит, без денег лот не отдают', () => {
  const { room, b } = two(), told = [], m = new Market(room, { tell: (id, x) => told.push(x.do), random: () => 0.5 });
  const now = Date.now();
  m.tick(false, now);
  assert.equal(m.show(), null);
  m.tick(true, now);
  assert.ok(m.show());
  m.bid(b.id, m.show().id, now);
  b.coins = 0;
  m.lot.most = 0;
  m.tick(true, now + 200_000);
  assert.deepEqual(told, ['broke']);
  assert.deepEqual(b.cars, []);
});

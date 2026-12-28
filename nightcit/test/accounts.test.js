import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccounts } from '../lib/accounts.js';
import { createDoor } from '../lib/door.js';
import { MemoryStore, PgStore } from '../lib/store.js';
import { Room } from '../lib/room.js';
import { Wallet, pack } from '../lib/wallet.js';
import { badLogin, badPass, cleanKept } from '../public/js/kept.js';

const cost = { N: 2, r: 1, p: 1 }, PASS = 'тауға шықтым 7';
const fresh = (clock) => { const store = new MemoryStore(); return { store, a: createAccounts({ store, cost, clock }) }; };
const guestOf = (wallet, coins) => { const p = new Room().join('Ерлан', {}, null); p.coins = coins; return wallet.save(p); };

// те же проверки идут на настоящей базе, если задать TEST_DATABASE_URL
const kinds = { память: () => new MemoryStore(), ...(process.env.TEST_DATABASE_URL && { postgres: () => new PgStore(process.env.TEST_DATABASE_URL) }) };
for (const [kind, make] of Object.entries(kinds)) test(`хранилище (${kind}): создать, войти, сохранить, удалить`, async () => {
  const store = make(), a = createAccounts({ store, cost }), login = `t${Date.now().toString(36)}`;
  const made = await a.register({ login: login.toUpperCase(), pass: PASS, name: 'Айгерім\0', kept: { look: '{"g":1}', лишнее: '1' } }, { id: `g-${login}`, coins: 777, plate: null, owned: [], best: {}, flat: null }, '1');
  assert.equal(made.error, undefined);
  const row = await a.who(made.session);
  assert.equal(row.name, 'Айгерім');
  assert.deepEqual(row.kept, { look: '{"g":1}' });
  assert.equal(a.saved(row).coins, 777);
  assert.ok(!JSON.stringify(row).includes(PASS) && !JSON.stringify(row).includes(made.code));
  assert.equal((await a.register({ login, pass: PASS }, null, '1')).error, 'Такой логин уже занят');
  assert.equal(await a.guestUsed(`g-${login}`), true);
  const player = { ...a.saved(row), name: 'Айгерім', coins: 900 };
  assert.equal(await a.save(row.id, row.n, player), row.n + 1);
  assert.equal(await a.save(row.id, row.n, { ...player, coins: 5 }), null); // опоздавшая запись не затирает новую
  await a.keep(row.id, { work: '{"trips":3}' });
  const again = await a.login({ login, pass: PASS }, '1'), now = await a.who(again.session);
  assert.equal(a.saved(now).coins, 900);
  assert.deepEqual(now.kept, { look: '{"g":1}', work: '{"trips":3}' });
  for (let i = 0; i < 12; i++) await store.open(row.id, `k${i}-${login}`);
  assert.equal(await a.who(made.session), null); // помним десять последних устройств
  const last = await a.login({ login, pass: PASS }, '1');
  assert.equal((await a.remove(last.session, 'не тот пароль', '1')).error, 'Пароль не подходит');
  await (await a.remove(last.session, PASS, '1')).drop();
  assert.equal(await a.who(last.session), null);
  assert.equal((await a.login({ login, pass: PASS }, '1')).error, 'Логин или пароль не подходят');
  await store.end();
});

test('логин и пароль проверяются понятно', () => {
  assert.equal(badLogin('aru_07'), '');
  for (const v of ['ab', 'Ару', 'a b c', 'x'.repeat(17)]) assert.ok(badLogin(v));
  assert.equal(badPass('алма ағашы'), '');
  for (const v of ['1234567', '12345678', 'aaaaaaaa', 'qwerty123', undefined, 'x'.repeat(200)]) assert.ok(badPass(v), String(v));
  assert.ok(badPass('erlan2007', 'erlan'));
});

test('пароль не подобрать: после десяти ошибок ждём', async () => {
  let t = 1e12;
  const { a } = fresh(() => t);
  await a.register({ login: 'daulet', pass: PASS }, null, '1');
  const all = await Promise.all(Array.from({ length: 30 }, (_, i) => a.login({ login: 'daulet', pass: `wrong-${i}` }, `ip${i}`)));
  assert.ok(all.every((v) => v.error));
  assert.match((await a.login({ login: 'daulet', pass: PASS }, '1')).error, /Подождите 15 минут|через минуту/);
  t += 16 * 60e3;
  assert.ok((await a.login({ login: 'daulet', pass: PASS }, '1')).session);
});

test('забытый пароль меняется по коду, код одноразовый, старые входы закрыты', async () => {
  const { a } = fresh(), made = await a.register({ login: 'madina', pass: PASS }, null, '1');
  assert.match(made.code, /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  assert.ok((await a.recover({ login: 'madina', code: 'AAAA-AAAA-AAAA-AAAA', pass: 'жаңа сөз 55' }, '1')).error);
  const next = await a.recover({ login: 'madina', code: made.code.toLowerCase().replaceAll('-', ' '), pass: 'жаңа сөз 55' }, '1');
  assert.ok(next.session && next.code !== made.code);
  assert.equal(await a.who(made.session), null);
  assert.ok((await a.recover({ login: 'madina', code: made.code, pass: 'тағы бір 66' }, '1')).error);
  assert.ok((await a.login({ login: 'madina', pass: PASS }, '1')).error);
  assert.ok((await a.login({ login: 'madina', pass: 'жаңа сөз 55' }, '1')).session);
});

test('новый запасной код выдаётся только с паролем', async () => {
  const { a } = fresh(), made = await a.register({ login: 'timur', pass: PASS }, null, '1');
  assert.equal((await a.recode(made.session, 'мимо мимо', '1')).error, 'Пароль не подходит');
  const { code } = await a.recode(made.session, PASS, '1');
  assert.ok((await a.recover({ login: 'timur', code: made.code, pass: 'жаңа сөз 55' }, '1')).error);
  assert.ok((await a.recover({ login: 'timur', code, pass: 'жаңа сөз 55' }, '1')).session);
});

test('деньги гостя переходят в аккаунт один раз', async () => {
  const { a } = fresh(), wallet = new Wallet('s'), door = createDoor({ accounts: a, wallet, log() {} }), token = guestOf(wallet, 5000);
  const one = await a.register({ login: 'first1', pass: PASS }, wallet.open(token), '1'), two = await a.register({ login: 'second2', pass: PASS }, wallet.open(token), '1');
  assert.equal(a.saved(await a.who(one.session)).coins, 5000);
  assert.equal(a.saved(await a.who(two.session)), null); // начнёт с обычных ста
  assert.equal(await door.guest(wallet.open(token)), null);
});

const reqOf = (session) => ({ headers: { host: 'x', origin: 'http://x', cookie: `a=1; nightcit=${session}` }, socket: {} });
const world = async (coins) => {
  const { a, store } = fresh(), wallet = new Wallet('s'), door = createDoor({ accounts: a, wallet, log() {}, soon: 5 }), room = new Room();
  const { session } = await a.register({ login: 'asel', pass: PASS }, wallet.open(guestOf(wallet, coins)), '1'), kicked = [];
  const come = async (tag) => {
    const owner = await door.owner(reqOf(session));
    let p;
    return door.settle(owner.id, reqOf(session), (saved) => (p = room.join('Әсел', {}, saved)), (why) => { kicked.push([tag, why]); room.leave(p.id); });
  };
  return { a, store, door, room, come, kicked, session, id: (await a.who(session)).id };
};

test('второй телефон забирает игру у первого вместе с последней тенге', async () => {
  const w = await world(300), one = await w.come('первый');
  assert.equal(one.coins, 300);
  one.coins = 450; // ещё не записано
  const two = await w.come('второй');
  assert.equal(two.coins, 450);
  assert.deepEqual(w.kicked, [['первый', 'elsewhere']]);
  one.coins = 9999; // старая вкладка больше ничего не меняет
  w.door.leave(w.id, one);
  two.coins = 460;
  w.door.touch(w.id);
  await new Promise((ok) => setTimeout(ok, 40));
  assert.equal(w.a.saved(await w.a.who(w.session)).coins, 460);
  const [three, four] = await Promise.all([w.come('третий'), w.come('четвёртый')]); // два сразу
  assert.equal(w.room.players.size, 1);
  assert.equal(four.coins, 460);
  assert.ok(three);
});

test('база молчала — игра сохранится, когда она ответит', async () => {
  const w = await world(100), p = await w.come('первый'), save = w.store.save.bind(w.store);
  w.store.save = async () => { throw new Error('нет связи'); };
  p.coins = 640;
  await w.door.leave(w.id, p);
  await assert.rejects(w.come('второй')); // старую сумму не подсовываем
  w.store.save = save;
  assert.equal((await w.come('второй')).coins, 640);
});

test('чужая страница в аккаунт не войдёт, без базы аккаунтов нет', async () => {
  const w = await world(100), req = reqOf(w.session);
  assert.ok(await w.door.owner(req));
  assert.equal(await w.door.owner({ ...req, headers: { ...req.headers, origin: 'http://evil' } }), null);
  assert.equal(await w.door.owner({ ...req, headers: { ...req.headers, origin: undefined } }), null);
  const off = createDoor({ accounts: null, wallet: new Wallet('s') }), saved = { id: 'q' };
  assert.equal(off.on, false);
  assert.equal(await off.guest(saved), saved);
  assert.equal(await off.owner(req), null);
});

test('вещи из браузера принимаются только известные и небольшие', () => {
  assert.deepEqual(cleanKept({ look: '{}', drive: '{}', work: 5, tune: 'не json', care: `"${'x'.repeat(7000)}"`, __proto__: { read: '[]' } }), { look: '{}' });
  assert.deepEqual(cleanKept(null), {});
});

test('квартира, тюнинг и рекорды переживают запись', () => {
  const wallet = new Wallet('s'), room = new Room(), p = room.join('А', {}, null);
  p.coins = 9000;
  Object.assign(p.best, { drag: 13000 });
  const saved = wallet.open(wallet.save(p));
  assert.equal(saved.coins, 9000);
  assert.equal(pack(p).plate, p.plate);
});

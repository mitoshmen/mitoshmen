import { createServer } from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Market } from './lib/market.js';
import { Room, GIFT } from './lib/room.js';
import { Table } from './lib/games/table.js';
import * as durak from './lib/games/durak.js';
import * as chess from './lib/games/chess.js';
import * as draughts from './lib/games/draughts.js';
import * as domino from './lib/games/domino.js';
import * as asyk from './lib/games/asyk.js';
import { Moments } from './lib/moments.js';
import { Posts } from './lib/posts.js';
import { Races } from './lib/race.js';
import { Slopes } from './lib/slopes.js';
import { Wrecks } from './lib/wrecks.js';
import { cleanDents } from './public/js/drive/dents.js';
import { Wallet } from './lib/wallet.js';
import { createStations } from './lib/stations.js';
import { createWeather } from './lib/weather.js';
import { createAccounts } from './lib/accounts.js';
import { createDoor } from './lib/door.js';
import { openStore } from './lib/store.js';
import { order } from './lib/order.js';
import { MENU, tg } from './public/js/money.js';
import { TOWNS } from './public/js/drive/towns.js';
import * as cards from './lib/games/cards.js';
import * as pool from './lib/games/pool.js';
import * as togyz from './lib/games/togyz.js';
import { SPOTS, tableNear } from './public/js/games/spots.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(root, 'public');
const THREE = join(root, 'node_modules/three');
const squeeze = promisify(gzip), files = new Map(); // путь → готовый файл: метка содержимого и сжатая копия
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg' };
const MAX_PLAYERS = 40;
const stations = createStations();
const wallet = new Wallet();
const store = openStore(), door = createDoor({ accounts: store && createAccounts({ store }), wallet });

const http = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/account/')) return await door.answer(req, res, path);
    if (path === '/radio.json') return res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-cache' }).end(JSON.stringify(await stations()));
    const vendor = path.startsWith('/vendor/');
    const base = vendor ? THREE : PUBLIC;
    const file = normalize(join(base, vendor ? path.slice(8) : path === '/' ? 'index.html' : path));
    if (!file.startsWith(base + sep)) throw new Error('outside root');
    if (extname(file) === '.mp4') {
      // фильм отдаём кусками: без этого нельзя перемотать на середину сеанса, а iPhone не играет вовсе
      const { size } = await stat(file);
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      const start = range?.[1] ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end) return res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      res.writeHead(range ? 206 : 200, { 'content-type': TYPES['.mp4'], 'accept-ranges': 'bytes', 'content-length': end - start + 1, ...(range && { 'content-range': `bytes ${start}-${end}/${size}` }) });
      return createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
    }
    // не изменившийся файл телефон второй раз не качает, даже после обновления игры: метка считается по содержимому
    const { size, mtimeMs } = await stat(file), key = `${size}-${mtimeMs}`;
    let known = files.get(file), body = null;
    if (known?.key !== key) {
      body = await readFile(file);
      files.set(file, (known = { key, etag: `"${createHash('sha1').update(body).digest('base64url').slice(0, 16)}"`, packed: null }));
    }
    const { etag } = known, headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', etag, 'cache-control': 'no-cache' };
    if ((req.headers['if-none-match'] ?? '').replace(/^W\//, '') === etag) return res.writeHead(304, headers).end();
    // карта и модели большие: отдаём сжатыми; сжимаем один раз и не задерживая остальных
    if (['.json', '.bin', '.glb', '.js', '.css', '.html'].includes(extname(file)) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      known.packed ??= (async () => squeeze(body ?? await readFile(file)))();
      body = await known.packed;
      headers['content-encoding'] = 'gzip';
    }
    body ??= await readFile(file);
    headers['content-length'] = body.length;
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

const room = new Room();
const sockets = new Map(); // id -> ws
let timers = [];

const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const broadcast = (msg, except = null) => sockets.forEach((ws, id) => id !== except && send(ws, msg));
const among = (town, msg, except = null) => sockets.forEach((ws, id) => id !== except && room.players.get(id)?.town === town && send(ws, msg)); // только этому городу
const weather = Object.fromEntries(Object.entries(TOWNS).map(([id, { lat, lon }]) => [id, createWeather({ lat, lon, changed: (now) => among(id, { t: 'weather', now }) })]));
// деньги, покупки или рекорд изменились: гостю — подписанный кошелёк в браузер, хозяину аккаунта — запись в базу
const coins = (id, why) => { // why — строка для выписки в телефоне
  if (!sockets.has(id)) return;
  const p = room.players.get(id);
  if (p.account) door.touch(p.account);
  send(sockets.get(id), { t: 'coins', why, coins: p.coins, sim: p.sim, save: p.save, plate: p.plate, owned: p.owned, cars: p.cars, debt: p.debt, biz: p.biz, fed: p.fed, cards: p.cards, plans: p.plans, phone: p.phone, wear: p.wear, kits: p.kits, path: room.path(p), wallet: p.account ? null : wallet.save(p) });
};

const LIKE = 50; // тенге автору за сердечко
const homes = () => broadcast({ t: 'homes', list: room.homes() }); // кто где живёт и горит ли там свет
const seeOff = (id) => { for (const guest of room.sendAway(id)) send(sockets.get(guest), { t: 'flat', do: 'out' }); };

// у каждого города свои трассы и свои рекорды
const races = Object.fromEntries(Object.keys(TOWNS).map((town) => [town, new Races(JSON.parse(readFileSync(new URL(`public/${town}/races.json`, import.meta.url))), {
  town, tell: (id, m) => sockets.has(id) && send(sockets.get(id), m), paid: (id) => coins(id, 'Гонка'), crowd: () => [...room.players.values()].filter((p) => p.drive && p.town === town),
})]));
// объявления и аукцион: шлём только тем, у кого открыт рынок в телефоне
const looking = () => [...room.players.values()].filter((p) => p.looking && sockets.has(p.id));
const market = new Market(room, {
  paid: (id, why) => coins(id, why), moved: (id) => (seeOff(id), homes()), tell: (id, m) => sockets.has(id) && send(sockets.get(id), { t: 'market', ...m }),
  changed: (lot = false) => { for (const p of looking()) send(sockets.get(p.id), { t: 'market', do: lot ? 'lot' : 'list', ...(lot ? { lot: market.show(), queue: market.queue.length } : market.list(p)) }); },
});
setInterval(() => market.tick(looking().length > 0), 1000).unref();
room.races = { leave: (p) => races[p.town].leave(p), moved: (p, ...way) => races[p.town].moved(p, ...way) };
const slopes = (room.slopes = new Slopes(JSON.parse(readFileSync(new URL('public/tau/plan.json', import.meta.url)))));
const wrecks = new Wrecks(); // сломанное на улицах
const posts = new Posts(); // посты «Сурет» тоже
const moments = new Moments(); // живут, пока работает сервер
const GAMES = { pool, cards, togyz, durak, chess, draughts, domino, asyk };
const tables = Object.fromEntries(Object.keys(SPOTS).map((k) => [k, new Table(GAMES[k])]));
const botTimers = {};

// каждый получает свой вид стола: чужие карты не отправляются
function showTable(key, only) {
  for (const [id, ws] of only ? [[only, sockets.get(only)]] : sockets) send(ws, { t: 'table', key, ...tables[key].view(id) });
  if (only || botTimers[key] || !tables[key].botToMove) return;
  // бильярдному боту даём досмотреть, как катятся шары
  botTimers[key] = setTimeout(() => {
    botTimers[key] = null;
    if (tables[key].botMove()) showTable(key);
  }, key === 'pool' || key === 'asyk' ? 6000 : 1100);
}

function leaveTables(id) {
  for (const key of Object.keys(tables)) if (tables[key].leave(id)) showTable(key);
}

function playTable(id, m) {
  const table = tables[m.key];
  if (!Object.hasOwn(tables, m.key) || tableNear(room.players.get(id)) !== m.key) return false;
  if (m.cmd === 'look') return showTable(m.key, id), true;
  const done = m.cmd === 'join' ? table.join(id, room.players.get(id).name)
    : m.cmd === 'bot' ? table.addBot(id)
    : m.cmd === 'start' ? table.start(id)
    : m.cmd === 'act' ? table.act(id, m.action)
    : false;
  if (done) showTable(m.key);
  return done;
}

// телефон: симка, сообщения, переводы, вклад, звонки. Переписку сервер не хранит: она лежит на телефоне у собеседников
const tell = (id, m) => sockets.has(id) && send(sockets.get(id), { t: 'phone', ...m });
function hang(id) {
  const other = room.hang(id);
  if (other) tell(other.id, { do: 'end' });
}
const DEALS = { car: 'Покупка машины', home: 'Покупка жилья', biz: 'Покупка бизнеса' };
function bazaar(me, ws, m, every) {
  const say = (more) => send(ws, { t: 'market', do: m.do, ...more }), id = me.id;
  if (m.do === 'look') {
    me.looking = m.on === true;
    if (me.looking) send(ws, { t: 'market', do: 'list', ...market.list(me) });
  } else if (!every('deal', 350)) say({ error: 'Слишком быстро' });
  else if (m.do === 'buy') {
    const done = market.buy(id, m.id);
    if (!done.error) coins(id, DEALS[done.type]);
    say(done);
  } else if (m.do === 'fast') {
    const done = market.fast(id, { type: m.type, what: m.what });
    if (!done.error) coins(id, 'Срочная продажа');
    say(done);
  } else if (m.do === 'sell') say(market.sell(id, { type: m.type, what: m.what, price: m.price }));
  else if (m.do === 'drop') say(market.drop(id, m.id));
  else if (m.do === 'put') say(market.put(id, { type: m.type, what: m.what }));
  else if (m.do === 'bid') say(market.bid(id, m.lot));
}
function phone(me, ws, m, every) {
  const say = (more) => send(ws, { t: 'phone', do: m.do, ...more }), card = { name: me.name, number: me.sim?.[1] };
  if (m.do === 'sim' && every('sim', 600)) {
    if (me.line) return say({ error: 'Сначала закончите звонок' });
    const done = room.buySim(me.id, m);
    if (!done.error) coins(me.id, 'Симка');
    say(done);
  } else if (m.do === 'book' && every('book', 700)) {
    say({ list: [...room.players.values()].filter((p) => p !== me && p.sim).map((p) => ({ name: p.name, number: p.sim[1], op: p.sim[0] })) });
  } else if (m.do === 'sms') {
    if (!every('sms', 500)) return say({ error: 'Слишком быстро', key: m.key });
    const to = room.byNumber(String(m.number)), text = room.chat(m.text);
    if (!me.sim || !text) return say({ error: 'Сначала возьмите симку', key: m.key });
    if (!to || to === me || to.bans.has(card.number)) return say({ error: 'Абонент не в игре', key: m.key });
    tell(to.id, { do: 'got', from: card, text });
    say({ key: m.key, ok: true });
  } else if (m.do === 'pay' && every('pay', 800)) {
    const done = room.pay(me.id, m);
    if (done.error) return say(done);
    coins(me.id, `Перевод: ${done.to.name}`);
    coins(done.to.id, `Перевод от ${me.name}`);
    tell(done.to.id, { do: 'paid', from: card, sum: done.sum });
    say({ sum: done.sum, name: done.to.name, number: m.number });
  } else if (m.do === 'save' && every('save', 500)) {
    const done = room.keepSafe(me.id, m.sum);
    if (!done.error) coins(me.id, m.sum > 0 ? 'На вклад' : 'Со вклада');
    say(done.error ? done : { gain: done.gain });
  } else if (m.do === 'bank' && every('bank', 500)) {
    const done = room.bank(me.id, { ...m, do: m.act });
    if (!done.error) coins(me.id, { card: 'Выпуск карты', loan: 'Кредит', clear: 'Рассрочка закрыта', phone: 'Сулпак' }[m.act]);
    say({ act: m.act, ...done });
  } else if (m.do === 'ban' && /^\d{6}$/.test(m.number) && me.bans.size < 200) me.bans[m.off ? 'delete' : 'add'](m.number);
  else if (m.do === 'ring' && every('ring', 1500)) {
    const done = room.ring(me.id, m.number);
    if (done.error) return say(done);
    tell(done.to.id, { do: 'ringing', from: card });
    say({ name: done.to.name, id: done.to.id });
  } else if (m.do === 'pick') {
    const other = room.pick(me.id);
    if (!other) return tell(me.id, { do: 'end' });
    tell(other.id, { do: 'talk', id: me.id });
    tell(me.id, { do: 'talk', id: other.id });
  } else if (m.do === 'end') hang(me.id);
  else if (m.do === 'posts' && every('posts', 400)) say({ list: posts.list(me.id) });
  else if (m.do === 'post') {
    if (!every('post', 15000)) return say({ error: 'Новый пост можно выложить через 15 секунд' });
    say(posts.add(me, m) ? { ok: true } : { error: 'Выберите место' });
  } else if (m.do === 'heart' && every('heart', 250)) {
    const item = posts.like(m.id, me.id), author = item && room.players.get(item.by);
    if (!author) return;
    author.coins += LIKE;
    coins(item.by, 'Лайк в «Сурет»');
    tell(item.by, { do: 'liked', name: me.name });
  } else if (m.do === 'flag' && every('flag', 500)) posts.report(m.id, me.id);
}

function stopToi() {
  timers.forEach(clearTimeout);
  timers = [];
  room.endToi();
  broadcast({ t: 'toi', on: false });
}

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 16384 }); // описания голосового соединения длиннее обычных сообщений

wss.on('connection', (ws, req) => {
  const agent = String(req.headers['user-agent'] ?? '').slice(0, 200);
  let me = null, joining = false;
  let budget = 60; // сообщений в секунду
  const refill = setInterval(() => (budget = 60), 1000);
  const last = {};
  const every = (key, ms) => (Date.now() - (last[key] ?? 0) < ms ? false : ((last[key] = Date.now()), true));
  ws.on('error', () => {});

  // в город входят гостем (кошелёк из браузера) или в аккаунт (по куке)
  async function join(m) {
    const owner = m.guest === true ? null : await door.owner(req), saved = owner ? null : await door.guest(wallet.open(m.wallet));
    const enter = (from, account = 0) => {
      if (ws.readyState !== 1) return null;
      if (sockets.size >= MAX_PLAYERS) return ws.close(1013, 'full'), null;
      const p = room.join(m.name, m.look, from, m.town);
      Object.defineProperty(p, 'account', { value: account }); // наружу не уходит
      Object.defineProperty(p, 'dents', { value: [], writable: true }); // вмятины рассылаются отдельно и редко
      sockets.set(p.id, ws);
      return (me = p);
    };
    if (owner) {
      // ушёл, пока ждали базу: close уже был, прибираем сами
      const kick = (why) => { bye(); ws.close({ removed: 4003, expired: 4004 }[why] ?? 4001, why); };
      if (!await door.settle(owner.id, req, (from) => enter(from, owner.id), kick)) return ws.close(4002, 'account');
    } else if (!enter(saved)) return;
    send(ws, { t: 'welcome', me, players: [...room.players.values()], toi: !!room.toi, now: Date.now(), wrecks: wrecks.all(Date.now(), me.town), weather: weather[me.town].now(), account: me.account > 0 });
    for (const p of room.players.values()) if (p !== me && p.dents.length) send(ws, { t: 'dents', id: p.id, list: p.dents });
    weather[me.town].tick();
    const { bonus, paid, late } = room.greet(me.id);
    coins(me.id, bonus ? 'Бонус за вход' : undefined);
    if (paid) send(ws, { t: 'note', text: `Рассрочка: списано ${tg(paid)}${late ? `. Не хватило, долг вырос на ${tg(late)}` : ''}` });
    if (bonus) send(ws, { t: 'note', text: `Бонус за вход, день ${me.day[1]}: +${tg(bonus)}. Завтра больше` });
    if (me.flat.jk >= 0) {
      send(ws, { t: 'flat', do: 'mine', own: me.flat.own });
      homes();
    } else send(ws, { t: 'homes', list: room.homes() });
    races[me.town].remember(me);
  }
  ws.on('message', (raw) => {
    if (budget-- <= 0 || left) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!me) {
      if (m.t === 'join' && !joining) {
        joining = true;
        join(m).catch((e) => {
          console.log('аккаунт не открылся:', e.message);
          ws.close(4002, 'account');
        });
      }
      return;
    }
    if (m.t === 'keep') {
      if (me.account && every('keep', 200)) door.keep(me.account, m.kept);
    } else if (m.t === 'oops') { // игра не открылась: записываем причину и браузер, без имени
      if (every('oops', 5000)) console.log('ошибка у игрока:', JSON.stringify([String(m.text).slice(0, 600), agent]));
    } else if (m.t === 'rtc') {
      // «пока» должно доходить и после выхода из зала
      if (m.data && (m.data.bye === true ? sockets.has(m.to) : room.canTalk(me.id, m.to))) send(sockets.get(m.to), { t: 'rtc', from: me.id, data: m.data });
    } else if (m.t === 'feed' && every('feed', 500)) {
      send(ws, { t: 'feed', items: moments.list() });
    } else if (m.t === 'moment') {
      if (!every('moment', 20000)) return send(ws, { t: 'note', text: 'Новый момент можно выложить через 20 секунд' });
      if (moments.add(me, m)) send(ws, { t: 'posted' });
    } else if (m.t === 'like' && every('like', 300)) {
      const item = moments.like(m.id, me.id);
      if (!item) return;
      broadcast({ t: 'feed', item });
      const author = room.players.get(item.by);
      if (!author) return;
      author.coins += LIKE;
      coins(item.by, 'Лайк в ленте');
      send(sockets.get(item.by), { t: 'note', text: `❤️ ${me.name} оценил(а) ваш момент: +${tg(LIKE)}` });
    } else if (m.t === 'report' && every('report', 1000)) {
      moments.report(m.id, me.id);
    } else if (m.t === 'order') {
      if (!every('order', 4000)) return;
      const done = order(me, m.item, m.adult);
      if (!done) return send(ws, { t: 'note', text: 'Заказ можно сделать в клубе, если хватает тенге' });
      if (done.limit) return send(ws, { t: 'note', text: 'Бармен: на сегодня хватит. Могу налить воды' });
      coins(me.id, 'Бар в клубе');
      send(ws, { t: 'note', text: `Официант пошёл за заказом: ${MENU[done.item].name}${MENU[done.item].fed ? `. Сытому платят на 10% больше, хватит на ${MENU[done.item].fed} минут` : ''}` });
      broadcast({ t: 'order', ...done });
    } else if (m.t === 'table') {
      if (m.cmd === 'leave') leaveTables(me.id);
      else playTable(me.id, m);
    } else if (m.t === 'move') room.move(me.id, m);
    else if (m.t === 'drive') {
      const paid = room.drive(me.id, m);
      if (!paid) return;
      coins(me.id, 'Дрифт');
      send(ws, { t: 'drift', tenge: paid });
    } else if (m.t === 'wreck' && every('wreck', 60)) {
      const one = wrecks.add(me, m);
      if (one) among(me.town, { t: 'wreck', ...one }, me.id);
    } else if (m.t === 'dents' && every('dents', 150)) {
      me.dents = cleanDents(m.list);
      broadcast({ t: 'dents', id: me.id, list: me.dents }, me.id);
    } else if (m.t === 'metro' && every('metro', 300)) {
      if (room.descend(me.id, m.i) && room.fare(me.id)) coins(me.id, 'Метро');
    } else if (m.t === 'ride' && every('ride', 1500)) {
      if (room.fare(me.id)) coins(me.id, 'Проезд');
    } else if (m.t === 'tau') {
      if (every('tau', 200) || m.off) room.climb(me.id, m.off === true);
      if (!m.off) send(ws, { t: 'slope', do: 'tops', tops: slopes.board(), best: me.best });
    } else if (m.t === 'slope') {
      if (m.do === 'go') slopes.start(me, m.id);
      else if (m.do === 'off') slopes.off(me);
      else if (m.do === 'tops' && every('slopes', 500)) send(ws, { t: 'slope', do: 'tops', tops: slopes.board(), best: me.best });
      else if (m.do === 'done') {
        const done = slopes.done(me, m);
        if (done) coins(me.id, 'Забег в горах');
        send(ws, done ? { t: 'slope', do: 'done', ...done, tops: slopes.board(), best: me.best } : { t: 'slope', do: 'out' });
      }
    } else if (m.t === 'tune' && every('tune', 250)) {
      const done = room.tune(me.id, m);
      if (!done.error) coins(me.id, 'Тюнинг');
      send(ws, { t: 'tune', slot: m.slot, item: m.item, ...done });
    } else if (m.t === 'wear' && every('wear', 250)) {
      const done = room.dress(me.id, m);
      if (m.do === 'buy' && !done.error) coins(me.id, 'Одежда');
      send(ws, { t: 'wear', do: m.do, i: m.i, ...done });
      if (!done.error) broadcast({ t: 'look', id: me.id, look: done.look }, me.id);
    } else if (m.t === 'trade' && every('trade', 250)) {
      const done = room.trade(me.id, m);
      if (!done.error) coins(me.id, { buy: 'Автосалон', sell: 'Продажа машины', repay: 'Кредит', biz: 'Покупка бизнеса', cash: 'Доход бизнеса', grow: 'Развитие бизнеса', boss: 'Управляющий', fly: 'Поездка', mount: 'Транспорт', salute: 'Салют городу', step: 'Награда за цель' }[m.do]);
      if (!done.error && m.do === 'salute') broadcast({ t: 'salute', name: me.name });
      if (!done.error && m.do === 'step') broadcast({ t: 'rank', id: me.id, rank: me.rank });
      send(ws, { t: 'trade', do: m.do, kind: m.kind, i: m.i, ...done });
    } else if (m.t === 'service' && every('service', 500)) {
      const done = room.service(me.id, m);
      if (!done.error) coins(me.id, { fuel: 'Заправка', wash: 'Мойка', fix: 'Ремонт', kit: 'Ремкомплект', patch: 'Ремкомплект потрачен', tow: 'Буксир', winch: 'Помощь на дороге' }[m.do] ?? 'Станция');
      send(ws, { t: 'service', do: m.do, ...done });
    } else if (m.t === 'rope' && every(`rope-${m.do}`, 700)) { // взять на трос: ask — предложить, yes — согласен, off — отцепить
      const to = m.do === 'off' ? room.players.get(m.id) : room.rope(me.id, m.id);
      if (['ask', 'yes', 'no', 'off'].includes(m.do) && to && sockets.has(to.id)) send(sockets.get(to.id), { t: 'rope', do: m.do, id: me.id, name: me.name });
      else if (m.do === 'ask') send(ws, { t: 'note', text: 'Машина уже далеко' });
    } else if (m.t === 'clean' && every('clean', 20000)) {
      const sum = room.clean(me.id);
      if (sum) coins(me.id, 'Премия за езду по правилам');
      send(ws, { t: 'clean', sum });
    } else if (m.t === 'heist' && every(`heist-${m.do}`, 700)) {
      const done = room.heist(me.id, m);
      if (done.sum) coins(me.id, 'Сумка из банка');
      if (m.do === 'start' && !done.error) for (const p of room.players.values()) if (p !== me && p.town === me.town && sockets.has(p.id)) send(sockets.get(p.id), { t: 'note', text: `🚨 Сигнализация в банке «${done.bank === 'kaspi' ? 'Каспий' : 'Freedom'}»! Полиция выехала` });
      send(ws, { t: 'heist', do: m.do, ...done });
    } else if (m.t === 'ears') me.ears = m.on === true;
    else if (m.t === 'shop' && every('shop', 400)) {
      const done = room.shop(me.id, m);
      if (!done.error) coins(me.id, done.why);
      send(ws, { t: 'shop', item: m.item, ...done });
    } else if (m.t === 'flat') {
      if (m.do === 'in' && every('in', 300)) send(ws, { t: 'flat', do: 'in', of: m.of, ok: room.enter(me.id, m.of) });
      else if (m.do === 'call' && me.flat.jk >= 0 && every('invite', 10000)) {
        me.home.open = true;
        homes();
        for (const [id, guest] of sockets) if (id !== me.id) send(guest, { t: 'flat', do: 'call', of: me.id, name: me.name });
        send(ws, { t: 'flat', do: 'called', n: sockets.size - 1 });
      } else if (['buy', 'item', 'lamp', 'door'].includes(m.do) && every('flat', 200)) {
        const done = room.flat(me.id, m);
        if (m.do === 'door' && !me.home.open) seeOff(me.id);
        if (!done.error && (m.do === 'buy' || m.do === 'item')) coins(me.id, m.do === 'buy' ? 'Недвижимость' : 'Мебель');
        if (!done.error) homes();
        send(ws, { t: 'flat', do: m.do, jk: m.jk, n: me.flat.n, slot: m.slot, item: m.item, own: me.flat.own, ...done });
      }
    } else if (m.t === 'race') {
      const own = races[me.town];
      if (m.do === 'done') own.done(me, m.ms);
      else if (m.do === 'leave') own.leave(me);
      else if (m.do === 'tops' && every('tops', 300)) send(ws, { t: 'race', do: 'tops', tops: own.board(me), best: me.best });
      else if (m.do === 'join' && every('join', 500)) own.join(me, m.n);
      else if (m.do === 'call' && every('call', 1000)) own.call(me, m.id);
    } else if (m.t === 'job') {
      const done = room.job(me.id, m);
      if (m.cmd === 'done' && done) coins(me.id, 'Заказ');
      if (m.cmd !== 'drop') send(ws, { t: 'job', cmd: m.cmd, ok: !!done, ...(done?.sum && done) });
    } else if (m.t === 'doner') {
      const done = room.doner(me.id, m);
      if (done?.sum) coins(me.id, 'Дөнерная');
      if (done) send(ws, { t: 'doner', ...done });
    } else if (m.t === 'plate' && every('plate', 400)) {
      const done = room.plate(me.id, m);
      if (done.error) return send(ws, { t: 'plate', error: done.error });
      coins(me.id, 'Номер на машину');
      send(ws, { t: 'plate', plate: me.plate, price: done.price });
    } else if (m.t === 'redlight' && every('redlight', 5000)) {
      const sum = room.fine(me.id);
      coins(me.id, 'Штраф: красный свет');
      send(ws, { t: 'fine', sum });
    } else if (m.t === 'speeding' && every('speeding', 4000)) {
      const bill = room.speeding(me.id, m.over);
      coins(me.id, 'Штраф «Сергек»');
      send(ws, { t: 'fine', ...bill, why: 'speed' });
    } else if (m.t === 'police' && every('police', 4000)) {
      const bill = room.police(me.id, m);
      if (!bill) return;
      coins(me.id, 'Штраф патруля');
      send(ws, { t: 'fine', ...bill, why: 'police' });
    }
    else if (m.t === 'phone') phone(me, ws, m, every);
    else if (m.t === 'market') bazaar(me, ws, m, every);
    else if (m.t === 'chat' && every('chat', 700)) {
      const text = room.chat(m.text);
      if (text) broadcast({ t: 'chat', id: me.id, name: me.name, text });
    } else if ((m.t === 'dance' || m.t === 'shashu') && every(m.t, 1500)) {
      broadcast({ t: m.t, id: me.id, ...(Number.isInteger(m.k) && m.k >= 0 && m.k < 20 && { k: m.k }) });
    } else if (m.t === 'toi') {
      const steps = room.startToi(me.id);
      if (!steps) return send(ws, { t: 'note', text: room.toi ? 'Той уже идёт' : 'Той начинается внутри той-холла' });
      broadcast({ t: 'toi', on: true });
      timers = steps.map((s) => setTimeout(() => {
        broadcast({ t: 'tamada', text: s.text, action: s.action });
        if (s.action === 'end') stopToi();
      }, s.at));
    } else if (m.t === 'gift' && every('gift', 500)) {
      if (!room.gift(me.id)) return send(ws, { t: 'note', text: 'Подарок дарят гости во время тоя, нужно ' + tg(GIFT) });
      coins(me.id, 'Подарок на той');
      coins(room.toi.hostId, 'Подарок от гостя');
      broadcast({ t: 'chat', id: 0, name: '🎁', text: `${me.name} дарит ${tg(GIFT)}` });
    }
  });
  let left = false;
  function bye() {
    if (!me || left) return;
    left = true;
    if (me.account) door.leave(me.account, me);
    const wasHost = room.toi?.hostId === me.id;
    const lived = me.flat.jk >= 0;
    seeOff(me.id);
    hang(me.id);
    room.leave(me.id);
    sockets.delete(me.id);
    leaveTables(me.id);
    broadcast({ t: 'left', id: me.id });
    if (lived) homes();
    if (wasHost) stopToi();
  }
  ws.on('close', () => {
    clearInterval(refill);
    bye();
  });
});

setInterval(() => Object.values(races).forEach((r) => r.tick()), 100);
setInterval(() => new Set([...room.players.values()].map((p) => p.town)).forEach((id) => weather[id].tick()), 60e3); // где никого нет, погоду не спрашиваем
setInterval(() => sockets.size && broadcast({ t: 'state', players: [...room.players.values()] }), 100);

const port = Number(process.env.PORT) || 3000;
http.listen(port, () => {
  console.log(`QALA: http://localhost:${port}`);
  stations().catch(() => {}); // список радио готов до первого слушателя
});

// Render перед обновлением просит закончить: сначала записываем аккаунты, потом отпускаем игроков — они подключатся к новой версии
process.once('SIGTERM', async () => {
  await Promise.race([door.saveAll(), new Promise((ok) => setTimeout(ok, 8000))]).catch(() => {});
  for (const ws of sockets.values()) ws.close(1012, 'restart');
  setTimeout(() => process.exit(0), 700);
});

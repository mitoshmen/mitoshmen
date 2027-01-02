import { buyWear, cleanLook, cleanWear } from '../public/js/wardrobe.js';
import { FED, LIMIT, START, buyBiz, buyCar, classOf, CLASSES, cleanBiz, cleanDay, collect, earn, greet, growBiz, hireBoss, ownsCar, repay, sellCar, tg } from '../public/js/money.js';
import { RIDES, getMount, mayRide } from '../public/js/mounts.js';
import { travel } from '../public/js/trips.js';
import { claim, cleanPath, packPath, progress, rank, salute } from '../public/js/path.js';
import { GOOD, createKitchen } from '../public/js/kitchen.js';
import { CARS, isCar, offOf } from '../public/js/drive/physics.js';
import { CAN, KINDS, price, tankOf, KIT, TOW, cleanKits, towPrice } from '../public/js/drive/care.js';
import { plotsOf, venueNear } from '../public/js/drive/venues.js';
import { TOWNS, isTown } from '../public/js/drive/towns.js';
import { createJudge } from '../public/js/drive/drift.js';
import { buy, cleanOwned, fitted } from '../public/js/drive/tuning.js';
import { HOMES, ROOM, SPOTS, WEST, cleanFlat, furnish, moveIn } from '../public/js/flat/rules.js';
import { cleanSave, cleanSim, deposit, simPrice, transfer } from '../public/js/phone/rules.js';
import { COLLEGE, FROM as CAMPUS, TILL } from '../public/js/college/plan.js';
import { NEAR as HALLS, hallAt, keep } from '../public/js/halls/plan.js';
import { HERE, WEST as UNDER, isPlace } from '../public/js/metro/plan.js';
import { LIMIT as TAU } from '../public/js/tau/plan.js';
import { bill, clear, cleanCards, cleanPhone, cleanPlans, issue, lend, settle, takePhone, tipOf } from '../public/js/bank.js';
import { cleanBest } from './race.js';
import { CLEAN, praise } from '../public/js/drive/pdd.js';
import { SNACKS, priceOfSnack } from '../public/js/shop.js';
import { TOUGH, afoot, createShift } from '../public/js/drive/orders.js';
import { CHANGE, parsePlate, platePrice, randomPlate } from '../public/js/drive/plates.js';
// Состояние города и правила. Сервер доверяет только этому модулю.
export const BOUND = 60;
export const EAST = 105; // на востоке большой парк
// парк на Көк-Төбе стоит в стороне от городских помещений: x1, x2, z1, z2, верх (смотровая телебашни)
export const HILL = { from: 300, x1: 420, x2: 660, z1: -230, z2: 200, low: -90, high: 170 };
export const HALL = { x: 0, z: -30, w: 26, d: 20 };
export const START_COINS = START;
export const GIFT = 1_000;
export const FARE = 120; // проезд
export const RED_LIGHT = 1_500; // штраф за красный свет
// штраф за скорость растёт не ровно, а всё круче: +20 — 500 ₸, +40 — 2 250 ₸, +60 — 5 000 ₸, +100 — 14 000 ₸
export const speedPrice = (over) => Math.min(15_000, Math.max(250, Math.round((over * over) / 180) * 250));
const AGAIN = 10 * 60000; // нарушил снова за десять минут — дороже в полтора раза, в третий раз и дальше — вдвое
// протокол патруля: тенге за каждое нарушение
const HEIST = { sum: [9_000, 15_000], fine: 12_000, every: 20 * 60e3, bank: 3 * 60e3, crack: 2_500, chase: 25_000, locks: 3 }; // добыча с замка, штраф, перерывы грабителя и банка, мс
const POLICE = { heist: 0, wrong: 4_000, dark: 500, drift: 2_000, red: 1_500, crash: 2_000, ram: 5_000, wanted: 2_000, flee: 4_000 };

const clean = (s, max) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// где может стоять гость: в городских помещениях, на Көк-Төбе или в квартире
export function within(x, y, z, at) {
  if (at === 'tau') return { x: clamp(x, -TAU.x, TAU.x), y: Number.isFinite(y) ? clamp(y, TAU.low, TAU.high) : 0, z: clamp(z, -TAU.z, TAU.z) };
  if (x < UNDER) return { x: clamp(x, HERE.x - 9, HERE.x + 9), y: Number.isFinite(y) ? clamp(y, 0, 9) : 0, z: clamp(z, -46, 32) };
  if (x < WEST) return { x: clamp(x, ROOM.x - ROOM.w / 2, ROOM.x + ROOM.w / 2), y: 0, z: clamp(z, ROOM.z - ROOM.d / 2, ROOM.z + ROOM.d / 2 + 2) };
  if (x > HILL.from) return { x: clamp(x, HILL.x1, HILL.x2), y: Number.isFinite(y) ? clamp(y, HILL.low, HILL.high) : 0, z: clamp(z, HILL.z1, HILL.z2) };
  if (x > CAMPUS && x < TILL && z < HALLS) return keep(x, z);
  if (x > CAMPUS && x < TILL) return { x: clamp(x, COLLEGE.room[0], COLLEGE.room[2]), y: 0, z: clamp(z, COLLEGE.room[1], COLLEGE.room[3] + 2) };
  return { x: clamp(x, -BOUND, EAST), y: Number.isFinite(y) ? clamp(y, 0, 6) : 0, z: clamp(z, -BOUND, BOUND) };
}
export const inHall = (p) => Math.abs(p.x - HALL.x) <= HALL.w / 2 && Math.abs(p.z - HALL.z) <= HALL.d / 2;

export class Room {
  players = new Map();
  heists = new Map(); // номер машины или банк → когда снова можно
  toi = null;
  races = null; // гонки подключает сервер
  slopes = null; // забеги в горах тоже
  #nextId = 1;

  // saved — кошелёк из прошлого раза: { id, n, coins, plate }
  join(name, look, saved = null, town = 'almaty') {
    const twin = saved && [...this.players.values()].some((q) => q.wallet?.id === saved.id); // та же вкладка второй раз
    const p = {
      id: this.#nextId++,
      name: clean(name, 16) || 'Қонақ',
      town: isTown(town) && (!TOWNS[town].abroad || (saved && !twin && saved.path?.been)) ? town : 'almaty', // по какому городу едет; помещения у всех общие
      look: cleanLook(look, saved && !twin ? saved.wear : 0),
      x: (Math.random() - 0.5) * 4, z: 8, ry: Math.PI,
      sit: false, coins: saved && !twin ? saved.coins : START_COINS, plate: null,
    };
    if (saved && !twin) {
      Object.defineProperty(p, 'wallet', { value: { id: saved.id, n: saved.n }, writable: true }); // наружу кошелёк не уходит
      if (saved.plate && !this.#taken(saved.plate)) p.plate = saved.plate;
    } else Object.defineProperty(p, 'wallet', { value: undefined, writable: true });
    p.plate ??= this.#freePlate(TOWNS[p.town].code);
    for (const [key, value] of Object.entries({ heist: null, spared: 0, way: 0, streak: 0 })) Object.defineProperty(p, key, { value, writable: true }); // way — метров без нарушений
    Object.defineProperty(p, 'judge', { value: createJudge() });
    Object.defineProperty(p, 'shift', { value: createShift() });
    Object.defineProperty(p, 'owned', { value: cleanOwned(saved && !twin ? saved.owned : null), writable: true });
    // имущество: купленные машины, остаток кредита, бизнес [маска, когда забирали], бонус [день, серия], до какого времени сыт
    const mine = saved && !twin ? saved : null;
    for (const [key, value] of Object.entries({ cars: [...(mine?.cars ?? [])], debt: mine?.debt ?? 0, biz: cleanBiz(mine?.biz), day: cleanDay(mine?.day), fed: 0, cards: cleanCards(mine?.cards), plans: cleanPlans(mine?.plans), phone: cleanPhone(mine?.phone), wear: cleanWear(mine?.wear), kits: cleanKits(mine?.kits), helped: 0, ...cleanPath(mine?.path && packPath(mine.path)), lit: 0 })) Object.defineProperty(p, key, { value, writable: true });
    if (TOWNS[p.town].abroad) p.seen = 1;
    p.rank = rank(p.step);
    Object.defineProperty(p, 'best', { value: cleanBest(saved && !twin ? saved.best : null) }); // рекорды в гонках
    Object.defineProperty(p, 'race', { value: null, writable: true });
    // квартира: jk −1 — нет; lit — горит ли свет, open — пускают ли гостей. p.at — в чьей квартире сейчас (видно всем)
    Object.defineProperty(p, 'flat', { value: cleanFlat(saved && !twin ? saved.flat : null), writable: true });
    Object.defineProperty(p, 'home', { value: { lit: true, open: false } });
    // телефон: симка [оператор, номер], вклад [сумма, когда], line — с кем говорит, bans — чёрный список
    Object.defineProperty(p, 'sim', { value: saved && !twin ? cleanSim(saved.sim) : null, writable: true });
    if (p.sim && this.byNumber(p.sim[1])) p.sim = null;
    Object.defineProperty(p, 'save', { value: saved && !twin ? cleanSave(saved.save) : null, writable: true });
    Object.defineProperty(p, 'line', { value: null, writable: true });
    Object.defineProperty(p, 'bans', { value: new Set() });
    Object.defineProperty(p, 'moved', { value: 0, writable: true });
    Object.defineProperty(p, 'shots', { value: [], writable: true });
    this.players.set(p.id, p);
    return p;
  }

  byNumber(number) {
    return [...this.players.values()].find((p) => p.sim?.[1] === number) ?? null;
  }

  // симка: op — оператор, number — выбранный номер, без него случайный. Возвращает { price } или { error }
  buySim(id, { op, number } = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    if (number !== undefined && !/^\d{6}$/.test(number)) return { error: 'В номере шесть цифр' };
    let own = number;
    while (!own || (!number && this.byNumber(own))) own = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
    const sim = cleanSim([op, own]);
    if (!sim) return { error: 'Такого оператора нет' };
    if (p.sim?.[1] === own && p.sim[0] === op) return { error: 'Эта симка уже ваша' };
    const other = this.byNumber(own);
    if (other && other !== p) return { error: 'Этот номер занят' };
    const price = simPrice(!p.sim, number);
    if (p.coins < price) return { error: `Не хватает тенге: нужно ${tg(price)}` };
    p.coins -= price;
    p.sim = sim;
    return { price };
  }

  // перевод по номеру: деньги сразу у получателя. Возвращает { sum, to } или { error }
  pay(id, { number, sum } = {}) {
    const p = this.players.get(id), to = this.byNumber(String(number ?? ''));
    if (!p?.sim) return { error: 'Сначала возьмите симку' };
    if (!to) return { error: 'Этот номер сейчас не в игре' };
    if (to === p) return { error: 'Это ваш номер' };
    const done = transfer(p.coins, sum);
    if (done.error) return done;
    if (to.coins + sum > LIMIT) return { error: 'У получателя полный кошелёк' };
    p.coins -= sum;
    to.coins += sum;
    return { sum, to };
  }

  // вклад: sum больше нуля — положить, меньше — снять
  keepSafe(id, sum, now = Date.now()) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    const done = deposit(p.save, p.coins, sum, now);
    if (done.error) return done;
    if (done.coins > LIMIT) return { error: 'Столько на карту не положить' };
    p.coins = done.coins;
    p.save = done.save;
    return done;
  }

  // банк: card — выпустить карту, loan — кредит деньгами, clear — закрыть рассрочку раньше, phone — телефон из магазина
  bank(id, m = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    if (m.do === 'card') return issue(p, m.bank, m.design, String(Math.floor(Math.random() * 1e4)).padStart(4, '0'));
    if (m.do === 'loan') return lend(p, m.sum);
    if (m.do === 'clear') return clear(p, m.i);
    return m.do === 'phone' ? takePhone(p, m.i, m.how) : { error: 'Непонятный запрос' };
  }

  // гардероб: купить вещь или переодеться в своё. Возвращает { look } или { error }
  dress(id, m = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    if (m.do === 'buy') return buyWear(p, m.i, m.how);
    p.look = cleanLook(m.look, p.wear);
    return { look: p.look };
  }

  // звонок: оба с симкой, никто не занят и не в чёрном списке. Возвращает собеседника или { error }
  ring(id, number) {
    const p = this.players.get(id), to = this.byNumber(String(number ?? ''));
    if (!p?.sim) return { error: 'Сначала возьмите симку' };
    if (!to || to === p || to.bans.has(p.sim[1])) return { error: 'Абонент недоступен' };
    if (p.line || to.line) return { error: 'Занято' };
    p.line = { with: to.id, on: false, mine: true };
    to.line = { with: p.id, on: false };
    return { to };
  }

  // взять трубку может только тот, кому звонят
  pick(id) {
    const p = this.players.get(id), other = this.players.get(p?.line?.with);
    if (!p?.line || p.line.mine || p.line.on || other?.line?.with !== id) return null;
    p.line.on = other.line.on = true;
    return other;
  }

  hang(id) {
    const p = this.players.get(id), other = this.players.get(p?.line?.with);
    if (!p?.line) return null;
    p.line = null;
    if (other?.line?.with === id) other.line = null;
    return other ?? null;
  }

  #taken(plate) {
    return [...this.players.values()].some((p) => p.plate === plate);
  }

  #freePlate(region) {
    for (;;) {
      const { text } = randomPlate(Math.random, region);
      if (!this.#taken(text)) return text;
    }
  }

  // Новый номер: text — выбранный, без него — случайный подешевле. Возвращает { price } или { error }.
  plate(id, { text, region } = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    const own = text ? parsePlate(text) : parsePlate(`111 AAA ${region}`) ? { text: this.#freePlate(region) } : null;
    if (!own) return { error: 'Номер выглядит так: 123 ABC 02' };
    if (own.text === p.plate) return { error: 'Этот номер уже ваш' };
    if (this.#taken(own.text)) return { error: 'Этот номер уже занят' };
    const price = text ? platePrice(own) : CHANGE;
    if (p.coins < price) return { error: `Не хватает тенге: нужно ${tg(price)}` };
    p.coins -= price;
    p.plate = own.text;
    return { price };
  }

  fine(id, price = RED_LIGHT) {
    const p = this.players.get(id);
    if (!p?.drive) return 0;
    p.way = p.streak = 0;
    const sum = Math.min(p.coins, price);
    p.coins -= sum;
    return sum;
  }

  // камера «Сергек»: чем быстрее ехали, тем дороже. sum — штраф, paid — сколько нашлось в кошельке, again — который раз подряд
  speeding(id, over, now = Date.now()) {
    const p = this.players.get(id);
    if (!p?.drive || !Number.isFinite(over) || over <= 0) return { sum: 0, paid: 0, again: 0 };
    p.shots = (p.shots ?? []).filter((t) => now - t < AGAIN).slice(-9);
    p.shots.push(now);
    const again = p.shots.length, sum = Math.round((speedPrice(over) * (again > 2 ? 2 : again > 1 ? 1.5 : 1)) / 50) * 50;
    return { sum, paid: this.fine(id, sum), again };
  }

  // протокол патруля: deeds — [{ why, over, n }], early — остановился сразу, тогда половина
  // talk — как говорил с инспектором: sorry — извинился (мелочь прощают раз в 15 минут), argue — спорил, скидки нет
  police(id, { deeds, early, talk } = {}, now = Date.now()) {
    const p = this.players.get(id), list = [];
    if (!p?.drive || !Array.isArray(deeds)) return null;
    for (const d of deeds.slice(0, 8)) {
      if (list.some((v) => v.why === d?.why)) continue;
      const one = d?.why === 'speed' && Number.isFinite(d.over) && d.over > 0 ? speedPrice(d.over) : Object.hasOwn(POLICE, d?.why) ? POLICE[d.why] : 0;
      if (one) list.push({ why: d.why, sum: one * clamp(Math.floor(d.n) || 1, 1, 3) });
    }
    const loot = p.heist ? this.heist(id, { do: 'drop' }).lost : 0;
    if (loot || deeds.some((d) => d?.why === 'heist')) list.unshift({ why: 'heist', sum: HEIST.fine });
    if (!list.length) return null;
    const full = list.reduce((n, v) => n + v.sum, 0), kind = early === true && talk !== 'argue';
    const spare = talk === 'sorry' && kind && full <= 3_000 && now > (p.spared ?? 0), sum = spare ? 0 : Math.ceil(full * (kind ? 0.5 : 1) * (talk === 'sorry' ? 0.9 : 1));
    if (spare) p.spared = now + 15 * 60e3;
    p.way = p.streak = 0;
    return { list, full, sum, early: kind, spare, loot, paid: this.fine(id, sum) };
  }

  // премия за два километра без нарушений: путь меряет сервер
  clean(id) {
    const p = this.players.get(id);
    if (!p?.drive || !(p.way >= CLEAN * 0.85)) return 0;
    const sum = praise(p.streak);
    p.way = 0;
    p.streak++;
    earn(p, sum);
    return sum;
  }

  // ограбление: start — вошёл в хранилище, grab — открыт замок, safe — оторвался от погони, drop — всё потерял
  heist(id, { do: act } = {}, now = Date.now()) {
    const p = this.players.get(id), h = p?.heist;
    if (!p) return { error: 'Сначала войдите в город' };
    if (act === 'start') {
      const bank = !p.drive && p.at === undefined ? hallAt(p.x, p.z)?.hall : null;
      if (bank !== 'kaspi' && bank !== 'freedom') return { error: 'Подойдите к стойке банка' };
      const rest = Math.max((this.heists.get(p.plate) ?? 0) - now, (this.heists.get(bank) ?? 0) - now);
      if (rest > 0) return { error: `Хранилище пустое, охрана начеку. Приходите через ${Math.ceil(rest / 60e3)} мин` };
      this.heists.set(p.plate, now + HEIST.every).set(bank, now + HEIST.bank);
      p.heist = { bank, loot: 0, locks: 0, at: now };
      return { bank };
    }
    if (!h) return { error: 'Денег из банка у вас нет' };
    if (act === 'grab') {
      if (h.locks >= HEIST.locks || p.drive || now - h.at < HEIST.crack * h.locks) return { error: 'Замок не поддался' };
      h.locks++;
      h.loot += Math.round((HEIST.sum[0] + Math.random() * (HEIST.sum[1] - HEIST.sum[0])) / 100) * 100;
      h.out = now;
      return { loot: h.loot, text: tg(h.loot) };
    }
    p.heist = null;
    if (act !== 'safe' || !p.drive || !h.loot || now - h.out < HEIST.chase || now - h.out > 20 * 60e3) return { lost: h.loot };
    return { sum: h.loot, ...earn(p, h.loot) };
  }

  // тюнинг: купить деталь. Возвращает { price } или { error }
  tune(id, { slot, item } = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    const done = buy(p.owned, p.coins, slot, item);
    if (done.error) return done;
    p.coins -= done.price;
    p.owned = done.owned;
    return { price: done.price };
  }

  // автосалон, кредит и бизнес: m.do — buy, sell, repay, biz, cash. Возвращает { price } или { sum } или { error }
  trade(id, m = {}, now = Date.now()) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    if (m.do === 'buy') return buyCar(p, m.kind, m.credit);
    if (m.do === 'sell') return sellCar(p, m.kind);
    if (m.do === 'repay') return repay(p, m.sum);
    if (m.do === 'biz') return buyBiz(p, m.i, now);
    if (m.do === 'grow') return growBiz(p, m.i, now);
    if (m.do === 'boss') return hireBoss(p, now);
    if (m.do === 'fly') return travel(p, m, TOWNS[p.town], isTown(m.to) && TOWNS[m.to]);
    if (m.do === 'mount') return getMount(p, m);
    if (m.do === 'salute') return salute(p, now);
    if (m.do === 'step') {
      const done = claim(this.pathOf(p));
      p.rank = rank(p.step);
      return done;
    }
    return m.do === 'cash' ? collect(p, now) : { error: 'Непонятный запрос' };
  }
  // игрок глазами списка целей: номер дома лежит в квартире, остальное — как есть
  pathOf(p) {
    const jk = p.flat.jk;
    return new Proxy(p, { get: (o, k) => (k === 'jk' ? jk : o[k]), set: (o, k, v) => ((o[k] = v), true) });
  }
  path(p) { // что показать игроку
    const now = progress(this.pathOf(p));
    return { work: p.work, step: p.step, been: p.been, gifts: p.gifts, rides: p.rides, have: now?.have ?? 0 };
  }
  // первый вход за день
  greet(id, now = Date.now()) {
    const p = this.players.get(id), was = p?.day[0];
    if (!p) return { bonus: 0, paid: 0, late: 0 };
    const bonus = greet(p, now); // сначала бонус, потом платежи по рассрочке за прошедшие сутки
    return { bonus, ...bill(p, was ? p.day[0] - was : 0) };
  }

  // ---------- квартира ----------
  // кто где живёт: одинаково для всех, рассылается только при переменах
  homes() {
    return [...this.players.values()].filter((p) => p.flat.jk >= 0).map(({ id, name, flat, home }) => ({ id, name, jk: flat.jk, n: flat.n, set: flat.set, ...home }));
  }

  // m.do: buy — купить или переехать, item — поставить вещь, lamp и door — свет и дверь. Возвращает { price } или { error }
  flat(id, m = {}) {
    const p = this.players.get(id);
    if (!p) return { error: 'Сначала войдите в город' };
    if (m.do === 'buy') {
      const busy = new Set([...this.players.values()].filter((q) => q !== p && q.flat.jk === m.jk).map((q) => q.flat.n));
      const free = Array.from({ length: SPOTS }, (_, n) => n).filter((n) => !busy.has(n));
      return moveIn(p, m.jk, HOMES[m.jk]?.house && free.includes(m.n) ? m.n : free[Math.floor(Math.random() * free.length)] ?? 0, m.credit); // частный дом выбирают сами
    }
    if (m.do === 'item') {
      const done = furnish(p.flat, p.coins, m.slot, m.item);
      if (done.error) return done;
      p.coins -= done.price;
      p.flat = done.flat;
      return { price: done.price };
    }
    if (p.flat.jk < 0) return { error: 'Сначала купите жильё' };
    if (m.do === 'lamp') p.home.lit = m.on === true;
    if (m.do === 'door') p.home.open = m.on === true;
    return { price: 0 };
  }

  // войти: к себе, к тому, кто открыл дверь, или посмотреть показную квартиру (of: 0, там всегда один)
  enter(id, of) {
    const p = this.players.get(id), host = this.players.get(of);
    if (!p) return false;
    if (of === 0) p.at = -id;
    else if (host?.flat.jk >= 0 && (host === p || host.home.open)) p.at = of;
    else return false;
    p.drive = null;
    return true;
  }

  // хозяин закрыл дверь или ушёл из игры: гости выходят. Возвращает их номера
  sendAway(id) {
    const guests = [...this.players.values()].filter((p) => p.at === id && p.id !== id);
    for (const p of guests) delete p.at;
    return guests.map((p) => p.id);
  }

  // заправка, мойка, ремонт: m = { do, n: сколько сделать от 0 до 1, dents }. На дороге — только мастер и канистра, дороже
  service(id, m = {}) {
    const p = this.players.get(id);
    if (['kit', 'patch', 'tow', 'winch', 'help'].includes(m.do)) return this.rescue(p, m);
    if (!KINDS.includes(m.do) || !(m.n >= 0 && m.n <= 1) || !Number.isInteger(m.dents ?? 0) || m.dents < 0 || m.dents > 9 || !(m.n > 0 || (m.do === 'fix' && m.dents > 0))) return { error: 'Такой услуги нет' };
    const car = p?.drive?.car, out = !!car && !venueNear(plotsOf(p.town).stations, p.drive.x, p.drive.z);
    if (!car || (out && (m.do === 'wash' || (m.do === 'fuel' && m.n * tankOf(car).litres > CAN + 0.01)))) return { error: 'Подъезжайте к заправке' };
    const cost = price(m.do, m.n, car, { dents: m.do === 'fix' ? m.dents ?? 0 : 0, out });
    if (p.coins < cost) return { error: `Не хватает тенге: нужно ${tg(cost)}` };
    p.coins -= cost;
    return { price: cost };
  }

  // помощь на дороге: купить и потратить ремкомплект, буксир до станции, вытащить из сугроба, помощь без денег
  rescue(p, m, now = Date.now()) {
    if (!p?.drive) return { error: 'Сначала сядьте в машину' };
    const { stations } = plotsOf(p.town), { x, z } = p.drive, at = venueNear(stations, x, z);
    if (m.do === 'kit') {
      if (!at) return { error: 'Ремкомплекты продают на АЗС и СТО' };
      if (p.kits >= KIT.most) return { error: `С собой можно только ${KIT.most} ремкомплекта` };
      const bad = settle(p, 'Ремкомплект', KIT.price);
      if (bad) return bad;
      p.kits++;
      return { price: KIT.price };
    }
    if (m.do === 'patch') {
      if (!(p.kits > 0)) return { error: 'Ремкомплекта нет. Купите на АЗС или СТО' };
      p.kits--;
      return { price: 0 };
    }
    if (m.do === 'help') { // денег нет совсем: раз в десять минут немного бензина и мотор на ход
      if (!at || p.coins >= KIT.price || now - (p.helped ?? 0) < 600e3) return { error: 'Бесплатно помогают только тем, у кого пусто на карте, и не чаще раза в десять минут' };
      p.helped = now;
      return { price: 0 };
    }
    const to = m.do === 'winch' ? null : stations[m.to];
    if (m.do === 'tow' && !to) return { error: 'Такой станции нет' };
    const cost = Math.min(p.coins, to ? towPrice(Math.hypot(to.x - x, to.z - z) * 1.3) : TOW.winch); // у кого не хватает, довезут за сколько есть
    p.coins -= cost;
    return { price: cost };
  }

  // трос между игроками: кого и кто просит. Возвращает того, кому передать
  rope(id, to) {
    const a = this.players.get(id), b = this.players.get(to);
    return a?.drive && b?.drive && a !== b && a.town === b.town && Math.hypot(a.drive.x - b.drive.x, a.drive.z - b.drive.z) < 40 ? b : null;
  }

  // перекус, аптечка, скорая. У кого не хватает на скорую, того лечат бесплатно
  shop(id, { item } = {}) {
    const p = this.players.get(id), cost = priceOfSnack(item);
    if (!p || cost === undefined) return { error: 'Такого в продаже нет' };
    if (item === 'doctor') return { price: this.fine(id, cost), why: 'Скорая помощь' };
    return settle(p, SNACKS[item].title, cost) ?? { price: cost, why: SNACKS[item].title };
  }

  // спуститься в метро на станцию i; дальше место меняет сам шаг в вагон и из вагона (move)
  descend(id, i) {
    const p = this.players.get(id);
    if (!p || !Number.isInteger(i) || !isPlace(`m${i}`)) return false;
    p.at = `m${i}`;
    p.drive = null;
    return true;
  }

  // уехать на Медеу и вернуться; там свои координаты, поэтому место меняет только эта команда
  climb(id, off = false) {
    const p = this.players.get(id);
    if (!p) return false;
    this.slopes?.off(p);
    delete p.g;
    if (off) {
      if (p.at === 'tau') delete p.at, Object.assign(p, within(p.x, 0, p.z));
    } else Object.assign(p, { at: 'tau', drive: null, sit: false });
    return true;
  }

  // проезд в трамвае и метро: у кого пусто, едет бесплатно
  fare(id) {
    const p = this.players.get(id), sum = p && p.coins >= FARE ? FARE : 0;
    if (sum) p.coins -= sum;
    return sum;
  }

  // работа: взять заказ, забрать, сдать. Возвращает { sum, tips } за сданный, true за остальное, null — не получилось
  job(id, m = {}, now = Date.now()) {
    const p = this.players.get(id);
    if (!p?.drive) return null;
    const { drive: d, shift } = p, foot = d.f && [d.f[0], d.f[1]];
    if (m.cmd === 'drop') return shift.drop(), true;
    // на чужой машине с тест-драйва не работают, в горы берут только внедорожник
    if (m.cmd === 'take') return ((m.kind === 'medic' ? d.car === 'medik' : ownsCar(p.cars, d.car)) && (m.kind !== 'tour' || offOf(d.car) >= TOUGH) && (m.kind !== 'vip' || classOf(d.car) === 2) && shift.take(m, now)) || null;
    // таксист в машине, курьер подходит пешком
    const where = afoot(shift.job?.kind) ? foot : foot ? null : [d.x, d.z];
    if (m.cmd === 'pick') return shift.pick(where, now) || null;
    if (m.cmd !== 'done') return null;
    const kind = shift.job?.kind, fed = p.fed > now ? FED : 1;
    const pay = shift.done(where, m, now, (kind === 'taxi' ? CLASSES[classOf(d.car)].pay : 1) * fed * (1 + tipOf(p.phone)));
    if (pay) p.work++;
    return pay && { ...pay, fed: fed > 1, bank: earn(p, pay.sum + pay.tips).bank };
  }

  // дөнерная: встать к прилавку, отдать дөнер, уйти
  doner(id, m = {}, now = Date.now()) {
    const p = this.players.get(id);
    if (!p?.drive) return { error: 'Дөнерная открыта в городе: сначала выйдите на улицу' };
    p.kitchen ??= createKitchen();
    if (m.do === 'close') return p.kitchen.close(), null;
    if (m.do === 'open') return p.kitchen.open(now);
    const done = m.do === 'serve' && p.kitchen.serve(m.list, now);
    if (!done) return null;
    if (done.right && done.served === GOOD) p.work++;
    return { ...done, bank: done.sum ? earn(p, done.sum + done.tips).bank : 0 };
  }

  leave(id) {
    this.races?.leave(this.players.get(id));
    if (this.players.has(id)) this.slopes?.off(this.players.get(id));
    this.players.delete(id);
  }

  move(id, { x, z, y, ry, sit, at, g } = {}) {
    const p = this.players.get(id);
    if (!p || ![x, z, ry].every(Number.isFinite)) return;
    Object.assign(p, { ...within(x, y, z, p.at), ry, sit: sit === true });
    if (p.at === 'tau') { // g — пешком, на лыжах, на доске, на коньках или в кабине
      p.g = Number.isInteger(g) ? g & 31 : 0;
      return this.slopes?.moved(p);
    }
    if (p.at !== undefined && p.x > WEST) delete p.at; // вышел из квартиры или из метро
    else if (isPlace(at) && isPlace(p.at)) p.at = at;
  }

  // Езда по Алматы: где машина и какая. null — гость снова в городе. Возвращает тенге за законченный дрифт.
  drive(id, { x, z, h, car, color, l, d, off, cops, f, j, u, m } = {}, now = Date.now()) {
    const p = this.players.get(id);
    if (!p) return 0;
    if (off) return this.races?.leave(p), (p.drive = null), 0;
    const was = p.drive;
    if (![x, z, h].every(Number.isFinite) || !(isCar(car) || car === 'medik')) return 0;
    delete p.at;
    delete p.g;
    const limit = (v) => Math.max(-9000, Math.min(9000, v));
    p.drive = { x: limit(x), z: limit(z), h, car, color: Number.isInteger(color) ? color & 0xffffff : 0x1d4fa8, l: Number.isInteger(l) ? l & 1023 : 0 };
    if (was) p.shift.moved([was.x, was.z], [p.drive.x, p.drive.z], now - p.moved);
    const gone = now - p.moved;
    if (was) p.way += Math.min(Math.hypot(p.drive.x - was.x, p.drive.z - was.z), (gone / 1000) * 60);
    p.moved = now;
    // вышел из машины: где он сам и куда смотрит
    if (Array.isArray(f) && [0, 1, 2].every((i) => Number.isFinite(f[i]))) p.drive.f = [limit(f[0]), limit(f[1]), f[2], ...(Number.isInteger(f[3]) && f[3] > 0 && f[3] <= 100 ? [f[3]] : [])]; // f[3] — садится: сколько процентов
    if (p.drive.f && Array.isArray(m) && Number.isFinite(m[1]) && mayRide(p, RIDES[m[0] - 1])) p.drive.m = [m[0], Math.max(-30, Math.min(500, m[1]))]; // верхом: на чём и на какой высоте
    const build = u && fitted(u, p.owned);
    if (build) p.drive.u = build; // тюнинг: только купленное
    if (j === 1 || j === 2 || (j === 3 && car === 'medik')) p.drive.j = j; // на работе: фонарь такси, сумка курьера, сирена скорой
    // кто за ним гонится: другие игроки тоже видят погоню
    if (Array.isArray(cops) && cops.length) p.drive.cops = cops.slice(0, 3).filter((c) => Array.isArray(c) && [0, 1, 2].every((i) => Number.isFinite(c[i])) && Math.hypot(c[0] - x, c[1] - z) < 400).map((c) => [limit(c[0]), limit(c[1]), c[2]]);
    if (p.race) this.races.moved(p, was, p.drive, gone, now);
    const paid = p.judge(p.drive, d === 1 && !p.drive.f && ownsCar(p.cars, car), now);
    if (paid) earn(p, paid);
    return paid;
  }

  // Голосом можно связаться только с другим гостем: оба в зале или говорят по телефону
  canTalk(from, to) {
    const a = this.players.get(from), b = this.players.get(to);
    const road = !!a?.drive && !!b?.drive && a.town === b.town && a.ears === true && b.ears === true; // рация: оба ездят по одному городу и слушают
    return !!a && !!b && a !== b && (road || (inHall(a) && inHall(b)) || (a.line?.on === true && a.line.with === to && b.line?.with === from));
  }

  chat(text) {
    return clean(text, 120);
  }

  // Возвращает сценарий тамады: [{ at: мс, text, action? }] или null.
  startToi(id) {
    const host = this.players.get(id);
    if (!host || this.toi || !inHall(host)) return null;
    this.toi = { hostId: id };
    const guests = [...this.players.values()].filter((p) => p.id !== id && inHall(p)).slice(0, 8);
    const steps = [
      { text: `Армысыздар, қадірлі қонақтар! Бүгін той иесі — ${host.name}! Қош келдіңіздер!` },
      { text: `Алғашқы тілек той иесіне: ${host.name}, шаңырағың биік болсын!`, action: 'toast' },
      ...guests.map((g) => ({ text: `Келесі сөз құрметті қонағымыз ${g.name} үшін. Қол соғайық!`, action: 'toast' })),
      { text: 'Ал енді ортаға! Қара жорға!', action: 'dance' },
      { text: 'Шашу! Той құтты болсын!', action: 'shashu' },
      { text: `Тойымыз тарқады. ${host.name}, рақмет! Келесі тойда кездескенше!`, action: 'end' },
    ];
    return steps.map((s, i) => ({ at: i * 4500, ...s }));
  }

  endToi() {
    this.toi = null;
  }

  gift(id) {
    const from = this.players.get(id);
    const host = this.toi && this.players.get(this.toi.hostId);
    if (!from || !host || host === from || from.coins < GIFT) return false;
    from.coins -= GIFT;
    host.coins += GIFT;
    return true;
  }
}

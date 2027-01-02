import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { LIMIT, START, cleanBiz, cleanCars, cleanDay, goneWorth, packCars } from '../public/js/money.js';
import { cleanOwned } from '../public/js/drive/tuning.js';
import { cleanFlat } from '../public/js/flat/rules.js';
import { cleanSave, cleanSim } from '../public/js/phone/rules.js';
import { cleanCards, cleanPhone, cleanPlans, packCards } from '../public/js/bank.js';
import { cleanWear } from '../public/js/wardrobe.js';
import { cleanKits } from '../public/js/drive/care.js';
import { cleanPath, packPath } from '../public/js/path.js';
import { cleanBest } from './race.js';
import { parsePlate } from '../public/js/drive/plates.js';
// Кошелёк гостя, без базы данных: тенге и номер лежат у игрока в браузере, подписанные сервером.
// Подправить сумму нельзя — подпись не сойдётся. Старую запись, пока сервер работает, повторно не предъявить.
const V = 2; // вторая мерка денег: старые записи были в десять раз мельче

// всё, что есть у игрока, одной короткой записью — и для кошелька в браузере, и для аккаунта в базе
export function pack({ kits, coins, plate, owned, best, flat, sim, save, cars, debt, biz, day, cards, plans, phone, wear, work, step, been, seen, gifts }) {
  const path = packPath({ work, step, been, seen, gifts });
  return { v: V, coins, plate, ...(wear && { wear }), ...(kits > 0 && { kits }), ...(cars?.length && { cars: packCars(cars) }), ...(debt > 0 && { debt }), ...((biz?.[0] || biz?.[2]) && { biz }), ...(path.some(Boolean) && { path }), ...(day?.[0] && { day }), ...(owned?.some(Boolean) && { own: owned }), ...(Object.keys(best ?? {}).length && { best }), ...(flat?.jk >= 0 && { flat: [flat.jk, flat.n, flat.own, flat.set] }), ...(sim && { sim }), ...(save && { save }), ...(packCards(cards) && { cards: packCards(cards) }), ...(plans?.length && { plans }), ...(phone?.[1] && { phone }) };
}
export function unpack(raw) {
  if (!Number.isInteger(raw?.coins)) return null;
  const { plate, own, best, flat } = raw, old = raw.v !== V, k = old ? 10 : 1, coins = old ? Math.max(START, raw.coins * k) : raw.coins, debt = Math.floor(raw.debt);
  return {
    coins: Math.max(0, Math.min(LIMIT, coins + goneWorth(raw.cars))), cars: cleanCars(raw.cars), debt: debt > 0 ? Math.min(LIMIT, debt) : 0, biz: cleanBiz(raw.biz), day: cleanDay(raw.day),
    plate: parsePlate(plate)?.text ?? null, owned: cleanOwned(own), best: cleanBest(best), flat: cleanFlat(flat && { jk: flat[0], n: flat[1], own: flat[2], set: flat[3] }), sim: cleanSim(raw.sim), save: cleanSave(raw.save && [raw.save[0] * k, raw.save[1]]),
    cards: cleanCards(raw.cards), plans: cleanPlans(raw.plans), phone: cleanPhone(raw.phone), wear: cleanWear(raw.wear), kits: cleanKits(raw.kits), path: cleanPath(raw.path),
  };
}

export class Wallet {
  #secret;
  #latest = new Map(); // кошелёк -> номер последней записи

  constructor(secret = process.env.WALLET_SECRET) {
    this.#secret = secret || randomBytes(32).toString('hex');
  }

  #sign(body) {
    return createHmac('sha256', this.#secret).update(body).digest('base64url');
  }

  open(token) {
    const [body, sign] = String(token ?? '').slice(0, 2000).split('.');
    if (!body || !sign) return null;
    const good = Buffer.from(this.#sign(body)), given = Buffer.from(sign);
    if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
    try {
      const raw = JSON.parse(Buffer.from(body, 'base64url')), { id, n } = raw, saved = unpack(raw);
      return !saved || n < (this.#latest.get(id) ?? 0) ? null : { id, n, ...saved };
    } catch {
      return null;
    }
  }

  // player.wallet = { id, n }
  save(player) {
    player.wallet ??= { id: randomBytes(9).toString('base64url'), n: 0 };
    const { id } = player.wallet, n = ++player.wallet.n;
    this.#latest.set(id, n);
    if (this.#latest.size > 20000) this.#latest.delete(this.#latest.keys().next().value);
    const body = Buffer.from(JSON.stringify({ id, n, ...pack(player) })).toString('base64url');
    return `${body}.${this.#sign(body)}`;
  }
}

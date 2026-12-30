import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanOwned } from '../public/js/drive/tuning.js';
import { cleanFlat } from '../public/js/flat/rules.js';
import { cleanSave, cleanSim } from '../public/js/phone/rules.js';
import { cleanBest } from './race.js';
import { parsePlate } from '../public/js/drive/plates.js';
// Кошелёк гостя, без базы данных: тенге и номер лежат у игрока в браузере, подписанные сервером.
// Подправить сумму нельзя — подпись не сойдётся. Старую запись, пока сервер работает, повторно не предъявить.
export const LIMIT = 1_000_000;

// всё, что есть у игрока, одной короткой записью — и для кошелька в браузере, и для аккаунта в базе
export function pack({ coins, plate, owned, best, flat, sim, save }) {
  return { coins, plate, ...(owned?.some(Boolean) && { own: owned }), ...(Object.keys(best ?? {}).length && { best }), ...(flat?.jk >= 0 && { flat: [flat.jk, flat.n, flat.own, flat.set] }), ...(sim && { sim }), ...(save && { save }) };
}
export function unpack(raw) {
  if (!Number.isInteger(raw?.coins)) return null;
  const { coins, plate, own, best, flat } = raw;
  return { coins: Math.max(0, Math.min(LIMIT, coins)), plate: parsePlate(plate)?.text ?? null, owned: cleanOwned(own), best: cleanBest(best), flat: cleanFlat(flat && { jk: flat[0], n: flat[1], own: flat[2], set: flat[3] }), sim: cleanSim(raw.sim), save: cleanSave(raw.save) };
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
    const [body, sign] = String(token ?? '').slice(0, 1600).split('.');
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

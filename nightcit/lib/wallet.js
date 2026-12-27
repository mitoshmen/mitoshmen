import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanOwned } from '../public/js/drive/tuning.js';
import { cleanBest } from './race.js';
import { parsePlate } from '../public/js/drive/plates.js';
// Кошелёк без базы данных: тенге и номер лежат у игрока в браузере, подписанные сервером.
// Подправить сумму нельзя — подпись не сойдётся. Старую запись, пока сервер работает, повторно не предъявить.
export const LIMIT = 1_000_000;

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
    const [body, sign] = String(token ?? '').slice(0, 900).split('.');
    if (!body || !sign) return null;
    const good = Buffer.from(this.#sign(body)), given = Buffer.from(sign);
    if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
    try {
      const { id, n, coins, plate, own, best } = JSON.parse(Buffer.from(body, 'base64url'));
      if (n < (this.#latest.get(id) ?? 0) || !Number.isInteger(coins)) return null;
      return { id, n, coins: Math.max(0, Math.min(LIMIT, coins)), plate: parsePlate(plate)?.text ?? null, owned: cleanOwned(own), best: cleanBest(best) };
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
    const body = Buffer.from(JSON.stringify({ id, n, coins: player.coins, plate: player.plate, ...(player.owned?.some(Boolean) && { own: player.owned }), ...(Object.keys(player.best ?? {}).length && { best: player.best }) })).toString('base64url');
    return `${body}.${this.#sign(body)}`;
  }
}

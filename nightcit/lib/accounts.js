// Аккаунты: логин и пароль, без почты и телефона. Забыли пароль — поможет код, который показали при создании.
// Пароль, код и метка входа лежат в базе только в виде отпечатков.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { badLogin, badPass, cleanKept, cleanLogin } from '../public/js/kept.js';
import { pack, unpack } from './wallet.js';

const stretch = promisify(scrypt), COST = { N: 2 ** 14, r: 8, p: 5 };
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без похожих O и 0, I и 1
const sha = (v) => createHash('sha256').update(v).digest('base64url');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const plainCode = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
const newCode = () => Array.from(randomBytes(16), (b, i) => (i && i % 4 === 0 ? '-' : '') + ABC[b % 32]).join('');
const WAIT = 15 * 60e3, WRONG = 'Логин или пароль не подходят', LATER = 'Слишком много попыток. Подождите 15 минут', BUSY = 'Сейчас входят многие. Попробуйте через минуту';

export function createAccounts({ store, clock = Date.now, cost = COST } = {}) {
  // отпечатки считаются по одному: у сервера мало сил, а игра не должна дёргаться
  let line = Promise.resolve(), waiting = 0;
  const hash = (pass, salt) => {
    waiting++;
    const mine = line.then(() => stretch(pass.normalize('NFKC'), salt, 32, cost));
    line = mine.catch(() => {}).finally(() => waiting--);
    return mine;
  };
  const seal = async (pass) => {
    const salt = randomBytes(16);
    return `${salt.toString('base64url')}.${(await hash(pass, salt)).toString('base64url')}`;
  };
  const fits = async (pass, sealed) => {
    const [salt, good] = sealed.split('.');
    return same((await hash(pass, Buffer.from(salt, 'base64url'))).toString('base64url'), good);
  };
  let decoy = null; // незнакомый логин проверяем так же долго, как знакомый

  // счёт попыток: ключ → [сколько, до какого времени]
  const tries = new Map();
  const count = (key) => { const t = tries.get(key); return t && t[1] > clock() ? t[0] : 0; };
  const add = (key, span = WAIT) => {
    const n = count(key);
    tries.set(key, [n + 1, n ? tries.get(key)[1] : clock() + span]);
    if (tries.size > 5000) for (const [k, v] of tries) if (v[1] <= clock() || tries.size > 5000) tries.delete(k);
  };
  const tooMany = (login, ip) => count(`l:${login}`) >= 10 || count(`i:${ip}`) >= 40;
  const miss = (login, ip) => (add(`l:${login}`), add(`i:${ip}`));

  async function enter(account) {
    const session = randomBytes(32).toString('base64url');
    await store.open(account.id, sha(session));
    return session;
  }

  const who = async (session) => (/^[\w-]{43}$/.test(session ?? '') ? store.bySession(sha(session)) : null);
  // для важных дел спрашиваем пароль ещё раз
  async function sure(session, pass, ip) {
    const account = await who(session);
    if (!account) return { error: 'Вы уже вышли из аккаунта' };
    if (tooMany(account.login, ip)) return { error: LATER };
    if (waiting > 6) return { error: BUSY };
    miss(account.login, ip);
    if (typeof pass !== 'string' || pass.length > 128 || !await fits(pass, account.pass)) return { error: 'Пароль не подходит' };
    tries.delete(`l:${account.login}`);
    return account;
  }

  return {
    // guest — открытый кошелёк гостя (или null): его тенге и вещи переходят в аккаунт один раз
    async register({ login, pass, name, kept }, guest, ip) {
      login = cleanLogin(login);
      const bad = badLogin(login) || badPass(pass, login);
      if (bad) return { error: bad };
      if (count(`n:${ip}`) >= 20) return { error: 'С этого адреса уже создали много аккаунтов. Попробуйте через час' };
      if (waiting > 6) return { error: BUSY };
      if (await store.byLogin(login)) return { error: 'Такой логин уже занят' };
      if (guest && await store.guestUsed(guest.id)) guest = null;
      const code = newCode();
      const account = await store.add({ login, pass: await seal(pass), code: sha(plainCode(code)), name: String(name ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 16), guest: guest?.id ?? null, player: guest && pack(guest), kept: cleanKept(kept) });
      if (!account) return { error: 'Такой логин уже занят' };
      add(`n:${ip}`, 3600e3);
      return { session: await enter(account), code, login };
    },

    async login({ login, pass }, ip) {
      login = cleanLogin(login);
      if (badLogin(login) || typeof pass !== 'string' || !pass || pass.length > 128) return { error: WRONG };
      if (tooMany(login, ip)) return { error: LATER };
      if (waiting > 6) return { error: BUSY };
      miss(login, ip); // засчитываем до проверки: сто запросов разом не проскочат
      const account = await store.byLogin(login);
      const good = await fits(pass, account?.pass ?? (decoy ??= await seal(randomBytes(9).toString('hex'))));
      if (!account || !good) return { error: WRONG };
      tries.delete(`l:${login}`);
      return { session: await enter(account), login };
    },

    // новый пароль по коду: все устройства выходят, код меняется
    async recover({ login, code, pass }, ip) {
      login = cleanLogin(login);
      const bad = badLogin(login) || badPass(pass, login);
      if (bad) return { error: bad };
      if (tooMany(login, ip)) return { error: LATER };
      if (waiting > 6) return { error: BUSY };
      miss(login, ip);
      const account = await store.byLogin(login), given = sha(plainCode(code));
      if (!account || !same(given, account.code)) return { error: 'Логин или код не подходят' };
      const fresh = newCode();
      if (!await store.renew(account.id, account.code, { pass: await seal(pass), code: sha(plainCode(fresh)) })) return { error: 'Этот код уже использован' };
      tries.delete(`l:${login}`);
      await store.closeAll(account.id);
      return { session: await enter(account), code: fresh, login, id: account.id };
    },

    async remove(session, pass, ip) {
      const account = await sure(session, pass, ip);
      return account.error ? account : { id: account.id, drop: () => store.drop(account.id) };
    },
    async recode(session, pass, ip) {
      const account = await sure(session, pass, ip), code = newCode();
      if (account.error) return account;
      if (!await store.renew(account.id, account.code, { pass: account.pass, code: sha(plainCode(code)) })) return { error: 'Код уже сменили. Попробуйте ещё раз' };
      return { code };
    },

    who,
    logout: async (session) => { if (session) await store.close(sha(session)); },
    guestUsed: (id) => store.guestUsed(id),
    saved: (account) => { const s = unpack(account.player); return s && { id: `a${account.id}`, n: 0, ...s }; },
    save: (id, n, player) => store.save(id, n, { player: pack(player), name: player.name }),
    keep: (id, kept) => store.keep(id, cleanKept(kept)),
  };
}

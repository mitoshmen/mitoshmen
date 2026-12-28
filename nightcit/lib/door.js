// Дверь в аккаунт: запросы страницы (/account/…), метка входа в куке и сохранение тех, кто сейчас в городе.
import { cleanKept } from '../public/js/kept.js';

const SOON = 3000, MAX = 32768;

export function createDoor({ accounts, wallet, log = console.log, soon = SOON }) {
  const live = new Map(); // аккаунт → { player, id, n, timer, saving, gone, kick }
  const locks = new Map(); // вход, выход и удаление одного аккаунта идут по очереди
  const inTurn = (id, job) => {
    const mine = (locks.get(id) ?? Promise.resolve()).then(job, job), quiet = mine.catch(() => {}).finally(() => locks.get(id) === quiet && locks.delete(id));
    locks.set(id, quiet);
    return mine;
  };

  const secure = (req) => String(req.headers['x-forwarded-proto'] ?? '').startsWith('https');
  const jar = (req) => (secure(req) ? '__Host-nightcit' : 'nightcit');
  const session = (req) => { const name = jar(req); return String(req.headers.cookie ?? '').split(/; */).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? null; };
  const cookie = (req, value) => `${jar(req)}=${value ?? ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? 180 * 86400 : 0}${secure(req) ? '; Secure' : ''}`;
  const ours = (req) => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
  const ip = (req) => String(req.headers['cf-connecting-ip'] ?? String(req.headers['x-forwarded-for'] ?? '').split(',')[0] ?? '').trim().slice(0, 60) || req.socket.remoteAddress;

  async function body(req) {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      if ((size += part.length) > MAX) throw Object.assign(new Error('слишком длинно'), { code: 413 });
      parts.push(part);
    }
    const v = JSON.parse(Buffer.concat(parts));
    if (!v || typeof v !== 'object') throw Object.assign(new Error('не то'), { code: 400 });
    return v;
  }

  // записывает игрока сейчас; false — не получилось
  function flush(entry) {
    clearTimeout(entry.timer);
    entry.timer = null;
    return (entry.saving = entry.saving.then(async () => {
      if (entry.gone) return true;
      try {
        const n = await accounts.save(entry.id, entry.n, entry.player);
        if (n) entry.n = n;
        else {
          entry.gone = true; // запись новее нашей: играют в другом месте
          entry.kick('elsewhere');
        }
        entry.failed = 0;
        if (entry.left && !entry.timer && live.get(entry.id) === entry) live.delete(entry.id);
        return true;
      } catch (e) {
        if (!entry.failed) log('аккаунт не сохранился:', e.message);
        entry.failed = (entry.failed ?? 0) + 1;
        if (!entry.timer && live.get(entry.id) === entry) entry.timer = setTimeout(flush, 10000, entry);
        return false;
      }
    }));
  }
  // сначала выводим из города, потом записываем: так ни одна тенге не проскочит между ними
  async function retire(id, why, keep = true) {
    const entry = live.get(id);
    if (!entry) return;
    entry.kick(why);
    if (keep && !await flush(entry)) throw new Error('прошлая игра не сохранилась');
    entry.gone = true;
    clearTimeout(entry.timer);
    if (live.get(id) === entry) live.delete(id);
  }

  return {
    on: !!accounts,

    // ответ на /account/…
    async answer(req, res, path) {
      const say = (code, v, set) => res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(set !== undefined && { 'set-cookie': cookie(req, set) }) }).end(JSON.stringify(v));
      const act = path.slice(9);
      try {
        if (!accounts) return say(200, { on: false });
        if (act === 'me' && req.method === 'GET') {
          const key = session(req), a = key && await accounts.who(key);
          return say(200, { on: true, account: a ? { login: a.login, name: a.name, kept: a.kept } : null }, key && !a ? null : undefined);
        }
        if (req.method !== 'POST' || !ours(req)) return say(403, { error: 'Запрос не с нашей страницы' });
        const m = await body(req), from = ip(req);
        const done = act === 'register' ? await accounts.register(m, wallet.open(m.wallet), from)
          : act === 'login' ? await accounts.login(m, from)
          : act === 'recover' ? await accounts.recover(m, from)
          : act === 'remove' ? await accounts.remove(session(req), m.pass, from)
          : act === 'code' ? await accounts.recode(session(req), m.pass, from)
          : act === 'logout' ? (await accounts.logout(session(req)), {})
          : null;
        if (!done) return say(404, { error: 'Нет такого' });
        if (done.error) return say(200, { error: done.error });
        if (act === 'recover') await inTurn(done.id, () => retire(done.id, 'expired')).catch(() => {});
        if (act === 'remove') await inTurn(done.id, async () => {
          await retire(done.id, 'removed', false);
          await done.drop();
        });
        return say(200, { ok: true, login: done.login, code: done.code }, act === 'code' ? undefined : done.session ?? null);
      } catch (e) {
        if (e.code === 413 || e.code === 400 || e instanceof SyntaxError) return say(400, { error: 'Непонятный запрос' });
        log('аккаунты не отвечают:', e.message);
        return say(503, { error: 'Аккаунты сейчас не отвечают. Попробуйте через минуту' });
      }
    },

    // кто входит в город по этой куке: null — гость
    async owner(req) {
      if (!accounts || !ours(req)) return null;
      const key = session(req);
      return key ? accounts.who(key) : null;
    },

    // пускает хозяина: если он играет на другом устройстве, там игра сохраняется и закрывается.
    // enter(saved) ставит игрока в город и возвращает его или null, kick(why) закрывает его связь
    settle: (id, req, enter, kick) => inTurn(id, async () => {
      await retire(id, 'elsewhere');
      const fresh = await accounts.who(session(req)); // после сохранения запись новее
      if (!fresh || fresh.id !== id) return null;
      const player = enter(accounts.saved(fresh));
      if (player) live.set(id, { id, n: fresh.n, player, kick, timer: null, saving: Promise.resolve(true), gone: false });
      return player;
    }),

    // гость, чьи деньги уже в аккаунте, начинает заново
    async guest(saved) {
      if (!accounts || !saved) return saved;
      try { return await accounts.guestUsed(saved.id) ? null : saved; } catch { return saved; }
    },

    // что-то изменилось: запишем чуть позже, чтобы не писать на каждую тенге
    touch(id) {
      const entry = live.get(id);
      if (entry && !entry.timer) entry.timer = setTimeout(flush, soon, entry);
    },
    keep: (id, kept) => accounts.keep(id, cleanKept(kept)).catch((e) => log('вещи аккаунта не сохранились:', e.message)),

    // ушёл из города: записываем; если база молчит, flush сам попробует снова и потом забудет
    leave: (id, player) => inTurn(id, async () => {
      const entry = live.get(id);
      if (entry?.player !== player) return;
      entry.left = true;
      await flush(entry);
    }),
    saveAll: () => Promise.all([...live.values()].map(flush)),
  };
}

// Где лежат аккаунты. PgStore — база Postgres (адрес в DATABASE_URL), MemoryStore — для тестов и пробы без базы.
import pg from 'pg';

const SCHEMA = `
create table if not exists accounts (
  id bigint generated always as identity primary key,
  login text not null unique,
  pass text not null,
  code text not null,
  name text not null,
  guest text unique,
  player jsonb,
  kept jsonb not null default '{}',
  n bigint not null default 0,
  created timestamptz not null default now(),
  seen timestamptz not null default now()
);
create table if not exists sessions (
  key text primary key,
  account bigint not null references accounts on delete cascade,
  seen timestamptz not null default now()
);
create index if not exists sessions_account on sessions (account);`;
const DAYS = 180, DEVICES = 10; // вход помним полгода с последней игры, не больше десяти устройств
const row = (r) => (r ? { ...r, id: Number(r.id), n: Number(r.n) } : null);

export class PgStore {
  #pool;
  #ready = null;

  constructor(address, ca) {
    const url = new URL(address), near = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) || !url.hostname.includes('.');
    // сертификат сверяем всегда: своим центром из DATABASE_CA или общими
    for (const key of ['sslmode', 'sslrootcert']) url.searchParams.delete(key);
    this.#pool = new pg.Pool({
      connectionString: url.href, ssl: near ? false : { rejectUnauthorized: true, ...(ca && { ca: ca.replaceAll('\\n', '\n') }) },
      max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000, query_timeout: 6000,
    });
    this.#pool.on('error', () => {}); // оборвалась свободная связь: следующая заявка откроет новую
  }

  async #ask(text, values) {
    this.#ready ??= this.#pool.query(SCHEMA).catch((e) => {
      this.#ready = null;
      throw e;
    });
    await this.#ready;
    return (await this.#pool.query(text, values)).rows;
  }

  // null — логин или гость уже заняты
  async add({ login, pass, code, name, guest, player, kept }) {
    try {
      return row((await this.#ask('insert into accounts (login, pass, code, name, guest, player, kept) values ($1, $2, $3, $4, $5, $6, $7) returning *', [login, pass, code, name, guest, player, kept]))[0]);
    } catch (e) {
      if (e.code === '23505') return null;
      throw e;
    }
  }
  async byLogin(login) { return row((await this.#ask('select * from accounts where login = $1', [login]))[0]); }
  async bySession(key) {
    const [found] = await this.#ask(`select a.*, s.seen < now() - interval '1 day' as stale from sessions s join accounts a on a.id = s.account where s.key = $1 and s.seen > now() - interval '${DAYS} days'`, [key]);
    if (found?.stale) await this.#ask('update sessions set seen = now() where key = $1', [key]);
    return row(found);
  }
  async guestUsed(guest) { return (await this.#ask('select 1 from accounts where guest = $1', [guest])).length > 0; }
  async open(account, key) {
    await this.#ask('insert into sessions (key, account) values ($1, $2)', [key, account]);
    await this.#ask('delete from sessions where account = $1 and key not in (select key from sessions where account = $1 order by seen desc, key = $2 desc limit $3)', [account, key, DEVICES]);
  }
  async close(key) { await this.#ask('delete from sessions where key = $1', [key]); }
  async closeAll(account) { await this.#ask('delete from sessions where account = $1', [account]); }
  // новый пароль подходит, только если код ещё тот же: двумя запросами сразу один код не использовать
  async renew(id, old, { pass, code }) { return (await this.#ask('update accounts set pass = $3, code = $4 where id = $1 and code = $2 returning id', [id, old, pass, code])).length > 0; }
  // сохраняет, только если после нас никто не сохранил; возвращает номер записи или null
  async save(id, n, { player, name }) { return Number((await this.#ask('update accounts set player = $3, name = $4, n = n + 1, seen = now() where id = $1 and n = $2 returning n', [id, n, player, name]))[0]?.n ?? 0) || null; }
  async keep(id, kept) { await this.#ask('update accounts set kept = kept || $2 where id = $1', [id, kept]); }
  async drop(id) { await this.#ask('delete from accounts where id = $1', [id]); }
  async end() { await this.#pool.end(); }
}

export class MemoryStore {
  accounts = new Map();
  sessions = new Map();
  #id = 0;
  async add(a) {
    for (const b of this.accounts.values()) if (b.login === a.login || (a.guest && b.guest === a.guest)) return null;
    const made = structuredClone({ ...a, id: ++this.#id, n: 0 });
    this.accounts.set(made.id, made);
    return structuredClone(made);
  }
  async byLogin(login) { return structuredClone([...this.accounts.values()].find((a) => a.login === login) ?? null); }
  async bySession(key) { return structuredClone(this.accounts.get(this.sessions.get(key)) ?? null); }
  async guestUsed(guest) { return [...this.accounts.values()].some((a) => a.guest === guest); }
  async open(account, key) {
    this.sessions.set(key, account);
    const mine = [...this.sessions].filter(([, a]) => a === account);
    for (const [k] of mine.slice(0, -DEVICES)) this.sessions.delete(k);
  }
  async close(key) { this.sessions.delete(key); }
  async closeAll(account) { for (const [k, a] of this.sessions) if (a === account) this.sessions.delete(k); }
  async renew(id, old, next) {
    const a = this.accounts.get(id);
    return a?.code === old && !!Object.assign(a, next);
  }
  async save(id, n, { player, name }) {
    const a = this.accounts.get(id);
    if (a?.n !== n) return null;
    Object.assign(a, structuredClone({ player, name }), { n: n + 1 });
    return a.n;
  }
  async keep(id, kept) { const a = this.accounts.get(id); if (a) a.kept = { ...a.kept, ...kept }; }
  async drop(id) { this.accounts.delete(id); await this.closeAll(id); }
  async end() {}
}

export function openStore(address = process.env.DATABASE_URL, ca = process.env.DATABASE_CA) {
  if (!address) return null;
  if (address === 'memory') return new MemoryStore();
  try { return new PgStore(address, ca); } catch { // опечатка в адресе не должна ронять игру; сам адрес не печатаем, в нём пароль
    console.log('DATABASE_URL не похож на адрес Postgres: играем без аккаунтов');
    return null;
  }
}

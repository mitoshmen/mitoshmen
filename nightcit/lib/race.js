import { earn } from '../public/js/money.js';
import { createDrift } from '../public/js/drive/drift.js';
import { TOWNS } from '../public/js/drive/towns.js';
import { COURSES } from '../public/js/tau/plan.js';
import { RACES, RIVALS, SEATS, bestKey, better, createPace, createRun, createTrack, prize } from '../public/js/drive/races.js';
// Гонки на сервере: собирает участников, даёт старт, сам следит за отметками и временем, платит приз.
const ALONE = 5000, TOGETHER = 14000, LOCK = 4000; // ждём соперников; за LOCK до старта ворота закрыты
const LAG = 900, FASTEST = 95; // столько мс прощаем связи; быстрее 95 м/с не бывает
const TOP = 10;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const cleanBest = (v) => {
  const out = {};
  for (const id of [...Object.keys(TOWNS).flatMap((town) => Object.keys(RACES).map((race) => bestKey(race, town))), ...Object.keys(COURSES)]) if (Number.isInteger(v?.[id]) && v[id] > 0 && v[id] < 1e6) out[id] = v[id];
  return out;
};

export class Races {
  #next = 1;
  #list = new Map();
  #random;
  tops = Object.fromEntries(Object.keys(RACES).map((id) => [id, []])); // рекорды: { key, name, score }

  // lines — races.json; tell(id игрока, сообщение), paid(id игрока), crowd() — кто сейчас за рулём
  constructor(lines, { tell = () => {}, paid = () => {}, crowd = () => [], random = Math.random, town = 'almaty' } = {}) {
    this.tracks = Object.fromEntries(Object.entries(lines).map(([id, line]) => [id, createTrack(line)]));
    Object.assign(this, { tell, paid, crowd, town });
    this.#random = random;
  }

  #all(race, message) {
    for (const r of race.racers) if (!r.gone) this.tell(r.p.id, { t: 'race', n: race.n, id: race.id, ...message });
  }
  #lobby(race, now) {
    this.#all(race, { do: 'lobby', left: race.go - now, list: race.racers.map(({ p, slot }) => ({ id: p.id, name: p.name, slot })) });
  }

  // позвать на гонку; если такую уже собирают — встать туда же
  call(p, id, now = Date.now()) {
    if (!p?.drive || !Object.hasOwn(RACES, id)) return false;
    const open = [...this.#list.values()].find((r) => r.id === id && r.go - now > LOCK && r.racers.length < SEATS);
    if (open) return this.join(p, open.n, now);
    this.leave(p);
    const crowd = this.crowd().filter((q) => q !== p && !q.race), race = { n: this.#next++, id, go: now + LOCK + (crowd.length ? TOGETHER : ALONE), racers: [], rivals: [], locked: false };
    this.#list.set(race.n, race);
    this.#seat(race, p, now);
    for (const q of crowd) this.tell(q.id, { t: 'race', do: 'call', n: race.n, id, host: p.name, left: race.go - now - LOCK });
    return true;
  }
  join(p, n, now = Date.now()) {
    const race = this.#list.get(n);
    if (!p?.drive || !race || race.locked || race.racers.length >= SEATS) return this.tell(p?.id, { t: 'race', do: 'late' }), false;
    if (p.race === race) return true;
    this.leave(p);
    this.#seat(race, p, now);
    return true;
  }
  #seat(race, p, now) {
    const taken = race.racers.map((r) => r.slot), slot = [0, 1, 2, 3].find((i) => !taken.includes(i));
    race.racers.push({ p, slot, run: createRun(this.tracks[race.id]), drift: createDrift(), points: 0, last: null });
    p.race = race;
    this.#lobby(race, now);
  }
  leave(p) {
    const race = p?.race;
    if (!race) return;
    p.race = null;
    const r = race.racers.find((v) => v.p === p);
    if (!race.locked) {
      race.racers.splice(race.racers.indexOf(r), 1);
      if (!race.racers.length) return void this.#list.delete(race.n);
      return void this.#lobby(race, Date.now());
    }
    r.gone = true;
    if (race.racers.every((v) => v.gone)) this.#list.delete(race.n);
    else this.#all(race, { do: 'quit', who: p.id });
  }

  #lock(race, now) {
    race.locked = true;
    const taken = race.racers.map((r) => r.slot), track = this.tracks[race.id];
    const free = [0, 1, 2, 3].filter((i) => !taken.includes(i)), bots = race.racers.length > 1 ? RIVALS.slice(0, free.length).slice(-1) : RIVALS; // друзьям хватит одного бота, одному — все три
    race.rivals = bots.slice(0, free.length).map((b, i) => ({
      bot: RIVALS.indexOf(b), slot: free[i], finish: createPace(track, b, free[i]).finish,
      points: Math.round(b.points[0] + (b.points[1] - b.points[0]) * this.#random()),
    }));
    this.#all(race, { do: 'grid', left: race.go - now, list: race.racers.map(({ p, slot }) => ({ id: p.id, name: p.name, slot })), rivals: race.rivals.map(({ bot, slot, points }) => ({ bot, slot, ...(RACES[race.id].points && { points }) })) });
  }

  // раз в 100 мс
  tick(now = Date.now()) {
    for (const race of this.#list.values()) {
      if (!race.locked) {
        if (race.go - now <= LOCK) this.#lock(race, now);
        continue;
      }
      for (const r of race.racers) if (!r.gone && !r.score && r.crossed && now - r.crossed.now > 1500) this.#score(race, r, r.crossed.ms); // своё время игрок не прислал
      if (now - race.go > RACES[race.id].limit * 1000) {
        for (const r of race.racers) if (!r.gone && !r.score) this.#out(race, r, 'Время вышло');
        this.#close(race);
      }
    }
  }
  #out(race, r, why) {
    r.gone = true;
    r.p.race = null;
    this.tell(r.p.id, { t: 'race', do: 'out', n: race.n, id: race.id, why });
    if (race.racers.every((v) => v.gone || v.score)) this.#close(race);
  }
  #close(race) {
    for (const r of race.racers) if (r.p.race === race) r.p.race = null;
    this.#list.delete(race.n);
  }

  // машина переехала: was → at. Зовётся из Room.drive
  moved(p, was, at, dt, now = Date.now()) {
    const race = p.race, r = race?.racers.find((v) => v.p === p);
    if (!race?.locked || !was || r.score || r.crossed || at.f) return;
    if (now < race.go - 100) return;
    const track = this.tracks[race.id];
    if (!r.last) { // первый кадр после зелёного: стоит ли на своём месте
      const s = track.slot(r.slot);
      if (Math.hypot(was.x - s.x, was.z - s.z) > 25) return this.#out(race, r, 'Вы уехали со старта');
      r.last = now;
    }
    const way = Math.hypot(at.x - was.x, at.z - was.z);
    if (way > 160) return this.#out(race, r, 'Вы перенеслись по карте, заезд не засчитан');
    if (RACES[race.id].points && dt > 20 && dt < 1500) {
      const before = r.drift.points, slip = way > 0.05 ? wrap(at.h - Math.atan2(at.x - was.x, at.z - was.z)) : 0;
      r.drift.add(slip, way / (dt / 1000), dt / 1000);
      r.points += Math.max(0, r.drift.points - before);
    }
    const hit = r.run.move(was, at);
    if (hit?.finish === undefined) return;
    const ms = Math.round(now - race.go - dt * (1 - hit.finish));
    if (ms < (track.length / FASTEST) * 1000) return this.#out(race, r, 'Слишком быстро, заезд не засчитан');
    r.crossed = { ms, now };
    if (r.claim) this.#score(race, r, r.claim);
  }
  // время по часам игрока точнее: на нём нет задержки связи. Верим, только если оно почти сходится с нашим.
  done(p, ms, now = Date.now()) {
    const race = p?.race, r = race?.racers.find((v) => v.p === p);
    if (!race?.locked || r.score || !Number.isFinite(ms)) return;
    if (r.crossed) this.#score(race, r, ms);
    else r.claim = ms;
  }

  #score(race, r, ms) {
    const { id } = race, points = RACES[id].points, { p } = r;
    r.ms = Math.round(Math.max(r.crossed.ms - LAG, Math.min(r.crossed.ms, ms)));
    r.score = points ? Math.max(1, Math.round(r.points)) : r.ms;
    const rows = this.#rows(race), place = rows.findIndex((v) => v.id === p.id) + 1;
    r.prize = prize(id, place, r.score);
    earn(p, r.prize);
    const kept = bestKey(id, this.town), old = p.best[kept], record = old === undefined || better(id, r.score, old);
    if (record) p.best[kept] = r.score;
    this.paid(p.id); // кошелёк с новым рекордом; после этого у игрока точно есть номер кошелька
    if (record) this.remember(p);
    this.tell(p.id, { t: 'race', do: 'finish', n: race.n, id, place, score: r.score, prize: r.prize, record, first: this.tops[id][0]?.key === this.#key(p) && record });
    this.#all(race, { do: 'table', list: this.#rows(race) });
    if (race.racers.every((v) => v.gone || v.score)) this.#close(race);
  }
  // таблица заезда: гости и боты вместе, кто ещё едет — без результата, в конце
  #rows(race) {
    const { id } = race, points = RACES[id].points;
    const rows = [...race.racers.map((r) => ({ id: r.p.id, name: r.p.name, score: r.gone ? null : r.score ?? null, gone: !!r.gone })), ...race.rivals.map((b) => ({ bot: b.bot, name: RIVALS[b.bot].name, score: points ? b.points : b.finish }))];
    return rows.sort((a, b) => (a.score === null) - (b.score === null) || (a.score === null ? 0 : better(id, a.score, b.score) ? -1 : 1));
  }

  #key(p) { return p.wallet?.id ?? `гость ${p.id}`; }
  // рекорды из кошелька попадают в общую таблицу, когда игрок заходит в город
  remember(p) {
    const key = this.#key(p);
    for (const id in RACES) {
      const score = p.best?.[bestKey(id, this.town)];
      if (score === undefined) continue;
      const list = this.tops[id].filter((v) => v.key !== key);
      list.push({ key, name: p.name, score });
      this.tops[id] = list.sort((a, b) => (better(id, a.score, b.score) ? -1 : 1)).slice(0, TOP);
    }
  }
  board(p) {
    const own = this.#key(p);
    return Object.fromEntries(Object.entries(this.tops).map(([id, list]) => [id, list.slice(0, 5).map(({ key, name, score }) => ({ name, score, ...(key === own && { me: 1 }) }))]));
  }
}

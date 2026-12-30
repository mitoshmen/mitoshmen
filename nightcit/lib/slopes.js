import { earn } from '../public/js/money.js';
import { COURSES, MISS, PRIZE, createCourse, crossed, medal, settle } from '../public/js/tau/plan.js';
// Забеги на Медеу и Шымбулаке: сервер сам видит, прошёл ли игрок ворота, и не верит слишком быстрому времени
const LAG = 1200, JUMP = 90, TOP = 10; // мс на связь; метров за один шаг; строк в таблице дня
const HOUR = 3600e3, today = (now) => Math.floor((now + 5 * HOUR) / (24 * HOUR)); // день по Астане

export class Slopes {
  #run = new Map(); // игрок -> забег
  #paid = new Map(); // кошелёк и трасса -> сколько раз платили сегодня
  #day = 0;
  tops = {};

  constructor(plan) {
    const map = settle(plan);
    this.courses = Object.fromEntries(Object.keys(COURSES).map((id) => [id, createCourse(map, id)]));
    this.#fresh(0);
  }
  #fresh(day) {
    this.#day = day;
    this.#paid.clear();
    this.tops = Object.fromEntries(Object.keys(COURSES).map((id) => [id, []]));
  }
  #key = (p) => p.wallet?.id ?? `гость ${p.id}`;

  start(p, id, now = Date.now()) {
    const c = Object.hasOwn(COURSES, id) && this.courses[id];
    if (p?.at !== 'tau' || !c || Math.hypot(p.x - c.gates[0].x, p.z - c.gates[0].z) > 25) return false;
    this.#run.set(p.id, { c, i: 1, miss: 0, go: now, x: p.x, z: p.z });
    return true;
  }
  off(p) { this.#run.delete(p.id); }

  // игрок сдвинулся; зовётся после Room.move
  moved(p) {
    const run = this.#run.get(p.id);
    if (!run) return;
    if (p.at !== 'tau' || Math.hypot(p.x - run.x, p.z - run.z) > JUMP) return this.off(p);
    // за один шаг можно пройти и двое ворот; ширину берём с запасом: между шагами сервер видит прямую
    for (let hit = 1; hit && run.i < run.c.gates.length; ) {
      const g = run.c.gates[run.i];
      hit = crossed({ ...g, wide: g.wide + 4 }, run.x, run.z, p.x, p.z);
      if (hit) run.i++;
      if (hit < 0) run.miss++;
    }
    run.x = p.x;
    run.z = p.z;
  }

  // финиш: время присылает игрок, но оно не может быть меньше нашего больше чем на задержку связи
  done(p, { id, ms, miss } = {}, now = Date.now()) {
    const run = this.#run.get(p?.id);
    if (!run) return null;
    this.off(p);
    const last = run.c.gates.at(-1), passed = now - run.go;
    if (run.c.id !== id || !Number.isFinite(ms) || run.i < run.c.gates.length - 1 || Math.hypot(run.x - last.x, run.z - last.z) > 60) return null;
    const clean = Math.max(ms, passed - LAG);
    if (clean < COURSES[id].least * 1000 || clean > COURSES[id].bronze * 5000) return null;
    const lost = Math.max(run.miss, Number.isInteger(miss) ? Math.max(0, Math.min(miss, run.c.gates.length)) : 0), time = Math.round(clean + lost * MISS * 1000), won = medal(id, time / 1000);
    if (today(now) !== this.#day) this.#fresh(today(now));
    // за одну и ту же трассу второй раз за день платим меньше
    const key = this.#key(p), times = this.#paid.get(`${key} ${id}`) ?? 0, prize = Math.max(50, Math.round(PRIZE[won] / (1 + times) / 50) * 50);
    this.#paid.set(`${key} ${id}`, times + 1);
    earn(p, prize);
    const record = !(p.best[id] <= time);
    if (record) p.best[id] = time;
    const list = this.tops[id], old = list.find((v) => v.key === key);
    if (!old || old.score > time) {
      if (old) list.splice(list.indexOf(old), 1);
      list.push({ key, name: p.name, score: time });
      list.sort((a, b) => a.score - b.score).splice(TOP);
    }
    return { id, ms: time, medal: won, prize, record, place: list.findIndex((v) => v.key === key) + 1 || null };
  }

  board(now = Date.now()) {
    if (today(now) !== this.#day) this.#fresh(today(now));
    return Object.fromEntries(Object.entries(this.tops).map(([id, list]) => [id, list.slice(0, 5).map(({ name, score }) => ({ name, score }))]));
  }
}

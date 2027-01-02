// Работа за тенге: сколько платят за поездку и доставку. Один расчёт и на экране, и на сервере (он и платит).
export const KINDS = {
  taxi: { title: 'Такси', base: 700, km: 800 },
  food: { title: 'Доставка', base: 900, km: 750 },
  tour: { title: 'Тур в горы', base: 3_000, km: 1_300 },
  cargo: { title: 'Переезд', base: 3_200, km: 950 },
  vip: { title: 'Трансфер', base: 2_600, km: 1_500 },
  medic: { title: 'Скорая помощь', base: 2_800, km: 1_200 },
};
export const NEAR = 60, CLOSEST = 250, FARTHEST = 9000; // метров: точка выполнена; самый короткий и самый длинный заказ
const FASTEST = 45; // м/с по прямой: быстрее довезти нельзя
const ten = (v) => Math.round(v / 10) * 10;
// extra — надбавка: класс машины у таксиста, сытость
export const fare = (kind, metres, extra = 1) => ten((KINDS[kind].base + (KINDS[kind].km * metres) / 1000) * extra);
export const afoot = (kind) => kind === 'food' || kind === 'cargo'; // берут и отдают пешком, у двери
export const rides = (kind) => !afoot(kind); // везём людей, а не вещи
export const BOXES = 3; // коробок в переезде: каждую несут до багажника
export const TOUGH = 0.6; // в горы — только на внедорожнике (physics.js, offOf)
// сколько секунд еда остаётся горячей: 9 м/с по прямой и запас на парковку
export const hot = (metres, kind) => Math.round({ cargo: 240, medic: 95 }[kind] ?? 75) + Math.round(metres / 9);
// чаевые: за спокойную езду, у доставки — за скорость, у скорой — премия, если успели
export const tips = (kind, sum, { stars = 0, left = 0 } = {}) => (kind === 'medic' ? (left > 0 && stars > 1 ? ten(sum * Math.min(0.5, 0.2 + left / 250)) : 0) : rides(kind) ? ten(sum * [0, 0, 0, 0.05, 0.2, 0.4][stars]) : left > 0 ? ten(sum * Math.min(0.45, 0.15 + left / 300)) : 0);
export const pay = (kind, metres, how, extra = 1) => {
  const sum = fare(kind, metres, extra), less = kind === 'medic' ? (how.left > -60 && how.stars > 1 ? 1 : 0.6) : rides(kind) ? (how.stars <= 1 ? 0.6 : 1) : how.left > -60 ? 1 : 0.6; // довезли с криками или совсем холодным — платят меньше
  return { sum: ten(sum * less), tips: tips(kind, sum, how) };
};

// ---------- сервер: заказ одного игрока; where — где он сейчас ----------
const spot = (p) => (Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) <= 9000) ? p : null);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function createShift() {
  let job = null;
  return {
    get job() { return job; },
    take({ kind, from, to } = {}, now) {
      const a = spot(from), b = spot(to), way = a && b ? far(a, b) : 0;
      if (!Object.hasOwn(KINDS, kind) || way < CLOSEST || way > FARTHEST) return false;
      job = { kind, from: a, to: b, way, picked: 0 };
      return true;
    },
    pick(where, now) {
      if (!job || job.picked || !where || far(where, job.from) > NEAR) return false;
      job.picked = now;
      return true;
    },
    done(where, { stars } = {}, now, extra = 1) {
      if (!job?.picked || !where || far(where, job.to) > NEAR) return null;
      const { kind, way, picked } = job, took = (now - picked) / 1000;
      if (took < way / FASTEST) return null;
      job = null;
      return pay(kind, way, { stars: Number.isInteger(stars) ? Math.max(1, Math.min(5, stars)) : 1, left: hot(way, kind) - took }, extra);
    },
    // перенеслись по карте: заказ сгорает
    moved(from, to, ms) {
      if (job?.picked && ms < 4000 && far(from, to) > 90 * Math.max(1, ms / 1000) + 40) job = null;
    },
    drop() { job = null; },
  };
}

// ---------- езда глазами пассажира: пять звёзд, каждая грубость отнимает ----------
export function createComfort() {
  const c = { score: 5, calm: 0 };
  let told = 0;
  return {
    get stars() { return Math.max(1, Math.min(5, Math.round(c.score))); },
    // accel — м/с², slip — занос, over — на сколько км/ч быстрее знака, hit — удар 0…1. Возвращает, что скажет пассажир
    feel(dt, { accel = 0, slip = 0, speed = 0, over = 0, hit = 0 }) {
      let say = null;
      const bad = (cost, word) => {
        c.score = Math.max(1, c.score - cost);
        c.calm = 0;
        say ??= word;
      };
      if (hit > 0.15) bad(0.5 + hit, 'crash');
      if (accel < -8.5 && speed > 3) bad(dt * 0.9, 'brake');
      if (Math.abs(slip) > 0.3 && speed > 6) bad(dt * 0.45, 'fast');
      if (over > 35) bad(dt * 0.12, 'fast');
      c.calm += dt;
      if (c.calm > 25 && speed > 5) {
        c.score = Math.min(5, c.score + 0.35);
        c.calm = 5;
        if (!told++) say ??= 'good';
      }
      return say;
    },
  };
}

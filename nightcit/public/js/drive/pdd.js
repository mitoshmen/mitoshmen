// Езда по правилам: баллы аккуратного водителя. Сотня — ездит как на экзамене; за каждые два чистых километра платят. Без графики.
export const CLEAN = 2000; // метров без нарушений до премии
const COST = { speed: 6, red: 20, wrong: 12, dark: 5, wink: 2, crash: 15 };
export const RULES = { speed: 'превышение', red: 'красный свет', wrong: 'встречная полоса', dark: 'без фар в темноте', wink: 'поворот без поворотника', crash: 'авария' };
export const praise = (streak) => Math.min(800, 250 + 50 * streak); // столько же считает сервер

// едем ли по встречной: s — отрезок улицы, me — машина
export function wrongWay(s, me) {
  if (!s || s.level > 3 || s.len < 34 || Math.abs(me.speed) < 5) return false;
  const along = (me.x - s.ax) * s.ux + (me.z - s.az) * s.uz, same = Math.sin(me.course) * s.ux + Math.cos(me.course) * s.uz;
  if (along < 15 || along > s.len - 15 || Math.abs(same) < 0.92) return false; // у перекрёстка и в повороте не придираемся
  if (s.road.one) return same < 0 && s.road.one !== 'free';
  const left = ((me.x - s.ax) * s.uz - (me.z - s.az) * s.ux) * Math.sign(same); // левее осевой — больше нуля
  return left > 1.3 && left < s.width / 2;
}

export function createPdd(points = 100) {
  let clean = 0, streak = 0, last = {}, busy = { speed: 0, wrong: 0, dark: 0 };
  const events = [];
  function miss(why, t) {
    if (t < (last[why] ?? -1)) return;
    last[why] = t + 12;
    points = Math.max(0, points - COST[why]);
    clean = streak = 0;
    events.push({ type: 'miss', why, points });
  }
  return {
    get points() { return points; },
    get clean() { return clean; },
    miss,
    // раз в кадр: over — на сколько км/ч быстрее знака, wrong — по встречной, dark — ночь без фар
    update(dt, t, { speed, over = 0, wrong = false, dark = false }) {
      const now = { speed: over > 12, wrong, dark: dark && speed > 4 }, most = { speed: 1.5, wrong: 2.2, dark: 7 };
      for (const why of Object.keys(busy)) {
        busy[why] = now[why] ? busy[why] + dt : 0;
        if (busy[why] > most[why]) miss(why, t);
      }
      clean += Math.abs(speed) * dt;
      if (clean >= CLEAN) {
        clean = 0;
        points = Math.min(100, points + 8);
        events.push({ type: 'clean', tenge: praise(streak++) });
      }
      return events.splice(0);
    },
  };
}

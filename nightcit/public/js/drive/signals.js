// Светофоры Алматы: где стоят, кому какой свет. Без графики; время общее, поэтому у всех игроков горит одно и то же.
export const CYCLE = 50; // секунд на полный круг
const GREEN = [21, 19], YELLOW = 3;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createSignals(city, list = city.data.signals ?? []) {
  const junctions = [], grid = new Map(), cell = (v) => Math.floor(v / 100);
  for (const [x, z, size] of list) {
    const j = { id: junctions.length, x, z, r: size + 2, approaches: [], shift: (x * 7 + z * 13) % CYCLE };
    j.shift = (j.shift + CYCLE) % CYCLE;
    for (const [, t] of city.around(x, z))
      for (const s of t.roads) {
        if (s.level > 2 || s.road.link || s.h0 + s.h1 < -4) continue; // тоннель проходит под светофором
        for (const back of s.road.one ? [false] : [false, true]) {
          const hit = back ? enter(j, s.bx, s.bz, s.ax, s.az) : enter(j, s.ax, s.az, s.bx, s.bz);
          if (hit) j.approaches.push({ ...hit, end: back ? 0 : 1, road: s.road, width: s.road.width, level: s.level, id: j.approaches.length });
        }
      }
    if (!j.approaches.length) continue;
    // стоп-линия — перед настоящим переходом, если он тут есть; иначе на границе перекрёстка
    for (const a of j.approaches) {
      const sin = Math.sin(a.h), cos = Math.cos(a.h);
      let first = null;
      for (const [, t] of city.around(a.x, a.z)) for (const v of t.zebras) {
        const dx = v.x - a.x, dz = v.z - a.z, along = dx * sin + dz * cos;
        if (along > -16 && along < j.r * 0.8 && Math.abs(dx * cos - dz * sin) < a.width / 2 + 1 && Math.abs(v.ux * sin + v.uz * cos) > 0.8 && (first === null || along < first)) first = along;
      }
      a.crossed = first !== null;
      a.back = first === null ? 0 : -(first - 3.4); // на сколько метров раньше границы стоит линия
      a.x -= sin * a.back;
      a.z -= cos * a.back;
      a.moves = city.joints.moves(a.road, a.end);
    }
    // две очереди: главная улица и та, что её пересекает
    const main = j.approaches.reduce((a, b) => (b.level < a.level ? b : a)).h;
    for (const a of j.approaches) a.group = Math.abs(Math.sin(a.h - main)) < 0.707 ? 0 : 1;
    // трамвай пересекает поперечную улицу: перед ним она получает красный
    const rail = city.transit?.off(x, z, 30), cross = rail && rail.far < j.r && 1 - (Math.abs(Math.sin(main - city.transit.on(rail.s).h)) < 0.707 ? 0 : 1);
    if (rail && rail.far < j.r && j.approaches.some((a) => a.group === cross)) j.tram = { s: rail.s, group: cross, times: city.transit.passes(rail.s) };
    j.walkers = !j.approaches.some((a) => a.group === 1); // поперечной улицы нет — это переход для пешеходов
    junctions.push(j);
    const k = `${cell(x)},${cell(z)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(j);
  }

  // где отрезок пути въезжает в круг перекрёстка
  function enter(j, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (!len) return null;
    const ux = dx / len, uz = dz / len, fx = ax - j.x, fz = az - j.z;
    const mid = fx * ux + fz * uz, d = mid * mid - (fx * fx + fz * fz) + j.r * j.r;
    if (d <= 0) return null;
    const s = -mid - Math.sqrt(d);
    if (s < 0 || s >= len) return null;
    // дорога, которая лишь задевает край, светофора не касается
    if (Math.abs(fx * uz - fz * ux) > j.r * 0.8) return null;
    return { x: ax + ux * s, z: az + uz * s, h: Math.atan2(ux, uz), s };
  }

  function near(x, z, radius = 100) {
    const out = [], n = Math.ceil(radius / 100);
    for (let i = cell(x) - n; i <= cell(x) + n; i++) for (let k = cell(z) - n; k <= cell(z) + n; k++)
      for (const j of grid.get(`${i},${k}`) ?? []) if (Math.hypot(j.x - x, j.z - z) < radius + j.r) out.push(j);
    return out;
  }

  // 'green' | 'yellow' | 'red' | 'ready' (красный с жёлтым: сейчас поедем)
  function state(j, group, time) {
    const now = plain(j, group, time), hold = j.tram?.group === group ? city.transit.held(j.tram.times, time) : null;
    if (!hold || now === 'red') return now;
    return hold === 'red' || now === 'ready' ? 'red' : 'yellow';
  }
  function plain(j, group, time) {
    const t = (((time + j.shift) % CYCLE) + CYCLE) % CYCLE;
    const start = group ? GREEN[0] + YELLOW + 2 : 0, on = GREEN[group];
    const k = (t - start + CYCLE) % CYCLE;
    if (k < on) return 'green';
    if (k < on + YELLOW) return 'yellow';
    return k > CYCLE - 1.6 ? 'ready' : 'red';
  }

  // места остановки вдоль маршрута бота: [{ s, j, group }]
  function along(pts, at) {
    const stops = [];
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const mx = (pts[i] + pts[i + 2]) / 2, mz = (pts[i + 1] + pts[i + 3]) / 2, half = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]) / 2;
      for (const j of near(mx, mz, half)) {
        const hit = enter(j, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
        if (!hit) continue;
        const best = j.approaches.reduce((a, b) => (Math.abs(wrap(b.h - hit.h)) < Math.abs(wrap(a.h - hit.h)) ? b : a));
        if (Math.abs(wrap(best.h - hit.h)) < 0.6) stops.push({ s: Math.max(0, at[i / 2] + hit.s - best.back), j, group: best.group });
      }
    }
    return stops.sort((a, b) => a.s - b.s);
  }

  // проехала ли машина стоп-линию на красный между двумя кадрами
  function ran(before, now, heading, time) {
    for (const j of near(now.x, now.z, 20)) for (const a of j.approaches) {
      if (Math.abs(wrap(a.h - heading)) > 0.7) continue;
      const sin = Math.sin(a.h), cos = Math.cos(a.h), past = (p) => (p.x - a.x) * sin + (p.z - a.z) * cos, side = (now.x - a.x) * cos - (now.z - a.z) * sin;
      if (past(before) < 0 && past(now) >= 0 && Math.abs(side) < a.width / 2 + 3 && state(j, a.group, time) === 'red') return j;
    }
    return null;
  }

  return { junctions, near, state, along, ran };
}

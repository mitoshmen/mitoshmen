// Полиция: что считается нарушением, кто его видел, погоня, поиск, перекрытие улицы и остановка. Без графики, проверяется в Node.
import { createCar, patrolOf, shift, slide, step } from './physics.js';

export const DEEDS = { heist: 'Ограбление банка', wrong: 'Езда по встречной', dark: 'Езда без фар в темноте', speed: 'Превышение скорости', drift: 'Дрифт в городе', red: 'Проезд на красный', crash: 'Авария', ram: 'Таран патруля', wanted: 'Машина в розыске', flee: 'Неподчинение патрулю' };
export const STARS = 5;
const UNITS = [0, 1, 2, 2, 3, 3], SEE = 95; // машин в погоне по звёздам; как далеко видит патруль, м
const GRACE = 14, WANTED = 150; // сколько секунд можно остановиться «по-хорошему»; сколько помнят номер
const GRIP = 8.5, STOP = 6.5; // с каким боковым ускорением патруль проходит поворот и как тормозит перед ним, м/с²
const WRECK = 26; // сколько ударов (м/с в сумме) машина патруля выдержит
const CORNERS = [[0.8, 2.44], [0, 2.44], [-0.8, 2.44], [0.8, 0], [-0.8, 0], [0.8, -2.44], [-0.8, -2.44]];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createPolice(city, random = Math.random) {
  const events = [], units = [], trail = [], deeds = new Map();
  let mode = 'calm', stars = 0, since = 0, heat = 0, timer = 0, blind = 0, hold = 0, base = 0, marked = -1, called = 0, nextId = 1, looked = 0, spawned = 0, blocks = 0, busy = { speed: 0, drift: 0 }, cool = {}, last = -1, peace = 0;

  const clear = (ax, az, bx, bz) => { // нет ли дома между нами
    const d = Math.hypot(bx - ax, bz - az), n = Math.floor(d / 7);
    for (let i = 1; i < n; i++) if (city.blocked(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  };
  const sees = (o, me, reach = SEE) => {
    const dx = me.x - o.x, dz = me.z - o.z, d = Math.hypot(dx, dz);
    if (d > reach || Math.abs((o.y ?? 0) - me.y) > 3.5) return false;
    const h = o.heading ?? o.h, ahead = dx * Math.sin(h) + dz * Math.cos(h);
    return (ahead > 0 || d < reach * 0.55) && clear(o.x, o.z, me.x, me.z); // назад патруль смотрит в зеркала: видит ближе
  };
  const add = (why, over = 0) => {
    const d = deeds.get(why) ?? { n: 0, over: 0 };
    d.n++;
    d.over = Math.max(d.over, Math.round(over));
    deeds.set(why, d);
  };
  const rise = (by) => {
    heat = Math.min(STARS, heat + by);
    if (Math.floor(heat) > stars) events.push({ type: 'stars', n: (stars = Math.floor(heat)) });
  };
  const join = (x, z, heading, y = 0, speed = 0) => {
    const id = `p${nextId++}`, u = Object.assign(createCar(patrolOf(id), x, z, heading), { id, y, speed, at: -1, seen: false, stuck: 0, reverse: 0, far: Math.hypot(x, z), climb: 0, hurt: 0, out: 0, lost: 0 });
    u.at = closest(u);
    units.push(u);
    return u;
  };
  const closest = (u) => {
    let best = trail.length - 1, d = Infinity;
    for (let i = trail.length - 1; i >= 0; i--) {
      const q = Math.hypot(trail[i].x - u.x, trail[i].z - u.z);
      if (q < d - 0.5) [best, d] = [i, q];
    }
    return base + best;
  };
  // подкрепление выезжает на след игрока далеко позади, где его не видно
  function behind(me, gap) {
    let way = 0;
    for (let i = trail.length - 1; i > 0; i--) {
      way += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].z - trail[i - 1].z);
      if (way > gap && Math.hypot(trail[i].x - me.x, trail[i].z - me.z) > 60) return { ...trail[i - 1], heading: Math.atan2(trail[i].x - trail[i - 1].x, trail[i].z - trail[i - 1].z) };
    }
    const spot = city.place(null, me.x - Math.sin(me.heading) * gap, me.z - Math.cos(me.heading) * gap);
    return spot && Math.hypot(spot.x - me.x, spot.z - me.z) > 45 ? { y: city.decks.at(spot.x, spot.z, 0, spot.heading), ...spot } : null;
  }

  function begin(why, time, me, bot, over) {
    if (mode !== 'calm' || time < peace) return;
    deeds.clear();
    add(why, over);
    [mode, since, blind, hold, heat, stars] = ['chase', time, 0, 0, 1, 1];
    cool = { [why]: time + 9 };
    marked = -1;
    if (bot) join(bot.x, bot.z, bot.h, bot.y, bot.v);
    else {
      const spot = behind(me, 130);
      if (spot) join(spot.x, spot.z, spot.heading, spot.y, Math.min(20, Math.abs(me.speed)));
    }
    spawned = time;
    events.push({ type: 'start', why, bot: bot?.id ?? null });
  }
  // нарушение случилось: seen — кто-то из патруля был рядом (или погоня уже идёт)
  function deed(why, time, me, { patrols = [], over = 0 } = {}) {
    if (time < (cool[why] ?? 0)) return;
    if (mode === 'chase') {
      cool[why] = time + 9;
      add(why, over);
      rise({ ram: 1, crash: 0.4, red: 0.25, wrong: 0.2 }[why] ?? 0.12); // в погоне и так едут быстро: за саму скорость звёзды почти не растут
    } else if (mode === 'calm') {
      const bot = patrols.find((b) => sees(b, me));
      if (bot) begin(why, time, me, bot, over);
    }
  }

  function look(time, me, limit, patrols) {
    const gap = time - looked;
    if (gap < 0.25) return;
    looked = time;
    const kmh = Math.abs(me.speed) * 3.6, over = limit ? kmh - limit : 0, slide = Math.abs(me.slip) > 0.36 + (me.ice ?? 0) * 0.45 && /* на льду сносит и невольно */ Math.abs(me.speed) > 7;
    busy.speed = over > 15 ? busy.speed + gap : 0;
    busy.drift = slide ? busy.drift + gap : Math.max(0, busy.drift - gap * 0.5);
    if (busy.speed > 0.7) deed('speed', time, me, { patrols, over });
    if (busy.drift > 0.7) deed('drift', time, me, { patrols });
    if (mode === 'calm' && time < marked) {
      const bot = patrols.find((b) => sees(b, me, 60));
      if (bot) begin('wanted', time, me, bot, 0);
    }
    if (mode === 'chase' || mode === 'search') for (const u of units) {
      u.seen = !u.block && sees(u, me, mode === 'search' ? 75 : 150);
      if (u.seen) u.at = base + trail.length - 1;
    }
  }

  // с какой скоростью можно идти по следу дальше: перед поворотом тормозит заранее, как живой водитель
  function plan(i, u, reach) {
    let most = Infinity, way = Math.hypot(trail[i].x - u.x, trail[i].z - u.z);
    for (let k = Math.max(1, i); k + 1 < trail.length && way < reach; k++) {
      const a = trail[k - 1], b = trail[k], c = trail[k + 1], l = Math.hypot(c.x - b.x, c.z - b.z) || 1, bend = Math.abs(wrap(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)));
      if (bend > 0.05) most = Math.min(most, Math.sqrt((GRIP * Math.max(6, l)) / bend + 2 * STOP * way));
      way += l;
    }
    return most;
  }

  // Места в погоне: первый держится сзади и требует остановиться, второй (с двух звёзд) идёт рядом, третий (с трёх) обгоняет и тормозит впереди
  function post(u, me, pace) {
    const sin = Math.sin(me.heading), cos = Math.cos(me.heading), dx = u.x - me.x, dz = u.z - me.z, ahead = dx * sin + dz * cos, side = dx * cos - dz * sin; // side > 0 — слева
    let role = u.role;
    if (role && (pace < 6 || Math.abs(me.slip ?? 0) > 0.3)) role = 0;
    const way = side >= 0 ? 1 : -1, spot = (f, l) => ({ x: me.x + sin * f + cos * l, z: me.z + cos * f - sin * l });
    if (role) for (const w of [way, -way]) {
      const open = [0, 8, 16].every((f) => { const p = spot(f, w * 3.3); return !city.blocked(p.x, p.z) && city.roadAt(p.x, p.z).gap < 0.4; });
      if (!open) continue;
      if (role === 2 && ahead > 7.5) return { ...spot(26, 0), cap: Math.max(0, pace - 2.4 + (11 - ahead) * 0.35) }; // встал впереди и прижимает ход
      const f = role === 2 ? 14 : 0.5;
      return { ...spot(Math.max(f, ahead) + 9 + pace * 0.35, w * 3.3), cap: pace + clamp((f - ahead) * 0.45, -5, 9) };
    }
    const lead = Math.min(1, u.far / 45) * 0.8, gap = stars > 2 ? 11 : 15;
    return { x: me.x + Math.sin(me.course) * me.speed * lead, z: me.z + Math.cos(me.course) * me.speed * lead, cap: pace + clamp((u.far - gap) * 0.32, -7, 14) };
  }

  function drive(u, dt, time, me, bots) {
    const dx = me.x - u.x, dz = me.z - u.z, pace = Math.abs(me.speed);
    u.far = Math.hypot(dx, dz);
    if (u.block) return;
    let goal = null, cap = 0;
    if (u.out || mode === 'stopped' || mode === 'leave') cap = 0;
    else if (mode === 'chase' && u.seen && u.far < 60) {
      goal = post(u, me, pace);
      cap = goal.cap;
      if (pace < 6) cap = Math.min(cap + 3, Math.sqrt(9 * Math.max(0, u.far - 7.6))); // к стоящей машине подъезжает и встаёт позади, не вплотную
      if (!u.role && Math.abs(pace - u.speed) < 25) cap = Math.min(cap, Math.sqrt(pace * pace + 2 * 7 * Math.max(0, u.far - 7))); // догоняет, но успевает затормозить
    } else {
      // по следу: игрок здесь проехал, значит, проедет и патруль
      const end = trail.length - 1, stop = mode === 'search' ? Math.min(end, u.last - base) : end;
      let i = clamp(u.at - base, 0, end);
      while (i < stop && Math.hypot(trail[i].x - u.x, trail[i].z - u.z) < 8 + Math.abs(u.speed) * 0.45) i++;
      u.at = base + i;
      goal = trail[i];
      cap = Math.min(plan(i, u, 20 + (u.speed * u.speed) / (2 * STOP)), Math.max(pace, goal?.v ?? 0, 14) + 7 + Math.min(12, u.far * 0.05));
      if (mode === 'search') cap = i >= stop && Math.hypot(goal.x - u.x, goal.z - u.z) < 10 ? 0 : Math.min(cap, 16);
    }
    const input = { gas: 0, brake: 0, steer: 0, fine: true };
    if (goal && !u.out) {
      let err = wrap(Math.atan2(goal.x - u.x, goal.z - u.z) - u.heading);
      // чужую машину впереди объезжаем с той стороны, где свободнее
      for (const b of bots) {
        const bx = b.x - u.x, bz = b.z - u.z, f = bx * Math.sin(u.heading) + bz * Math.cos(u.heading), s = bx * Math.cos(u.heading) - bz * Math.sin(u.heading);
        if (f > 1 && f < 10 + Math.abs(u.speed) * 0.9 && Math.abs(s) < 2.4) {
          err += (s > 0 ? -1 : 1) * Math.min(0.24, 3.4 / f);
          if (f < 9) cap = Math.min(cap, (b.v ?? 0) + 5);
          break;
        }
      }
      const want = Math.max(0, cap) * (1 - Math.min(0.8, Math.abs(err) * (u.speed > 14 ? 1.1 : 0.7)));
      u.stuck = Math.abs(u.speed) < 0.9 && want > 3 ? u.stuck + dt : 0;
      if (u.stuck > 1.2) [u.reverse, u.stuck] = [1.3, 0];
      u.reverse = Math.max(0, u.reverse - dt);
      if (u.reverse) Object.assign(input, { gas: 1, steer: clamp(err * 2, -1, 1) });
      else {
        input.steer = clamp(-err * 2.2, -1, 1);
        // газ и тормоз плавные: ровно столько, сколько не хватает до нужной скорости
        const need = want - u.speed;
        if (need > 0) input.gas = Math.min(1, 0.25 + need * 0.3);
        else if (need < -1.2) input.brake = Math.min(u.far < 11 ? 0.8 : 0.55, -need * 0.08);
      }
    } else input.brake = u.speed > 0.3 ? 0.6 : 0;
    shift(u, u.reverse && !u.out ? 'R' : 'D');
    if (!input.gas && !u.reverse && Math.abs(u.speed) <= 0.35) [input.brake, u.speed] = [0, 0];
    for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 30) step(u, input, Math.min(left, 1 / 30), { weak: u.far > 90 ? 1.25 : 1, offroad: !u.block && Math.abs(u.y) < 0.4 && city.roadAt(u.x, u.z).gap > 2.5 && !city.paved(u.x, u.z) }); // и патрульный седан в поле вязнет
    if (u.y > -2) {
      const hit = slide(u, CORNERS, city.push);
      if (hit > 4) u.hurt += hit;
      if (u.hurt > WRECK && !u.out) {
        u.out = time;
        events.push({ type: 'out', id: u.id });
      }
    }
    const lift = (x, z) => Math.max(city.decks.at(x, z, u.y, u.heading), u.y > -1 ? city.ground?.(x, z) ?? 0 : -99), ground = lift(u.x, u.z), nose = lift(u.x + Math.sin(u.heading) * 2, u.z + Math.cos(u.heading) * 2);
    u.y += (ground - u.y) * Math.min(1, dt * 12);
    u.climb += (Math.atan2(nose - ground, 2) - u.climb) * Math.min(1, dt * 8);
    // не едет сквозь игрока и сквозь своих
    for (const o of [me, ...units]) {
      if (o === u) continue;
      // место машины — овал: вдоль кузова пять метров, поперёк два
      const ox = u.x - o.x, oz = u.z - o.z, d = Math.hypot(ox, oz), sin = Math.sin(o.heading), cos = Math.cos(o.heading);
      if (d > 5.2 || d < 0.01) continue;
      const room = d / Math.hypot((ox * sin + oz * cos) / 5.1, (ox * cos - oz * sin) / 2.15);
      if (d >= room) continue;
      const nx = u.x + (ox / d) * (room - d) * 0.5, nz = u.z + (oz / d) * (room - d) * 0.5;
      if (!city.blocked(nx, nz)) [u.x, u.z] = [nx, nz];
      const front = ox * Math.sin(u.heading) + oz * Math.cos(u.heading) < 0; // чужая машина впереди, а не сбоку сзади
      if (front && u.speed > Math.abs(o.speed) + 0.6) u.speed = Math.max(0, Math.max(Math.abs(o.speed) + 0.6, u.speed - 26 * dt));
    }
    u.lost = !u.seen && (u.far > 260 || (u.far > 60 && Math.abs(u.speed) < 1.5)) && mode === 'chase' ? u.lost + dt : 0; // отстал или застрял: эта машина из погони выбывает
  }

  // две машины поперёк улицы впереди, сбоку остаётся проезд
  function roadblock(time, me) {
    if (time < blocks || stars < 4 || Math.abs(me.speed) < 9) return;
    blocks = time + 6;
    const x = me.x + Math.sin(me.course) * 210, z = me.z + Math.cos(me.course) * 210, { segment: s, gap } = city.roadAt(x, z);
    if (!s || gap > 3 || s.level > 2 || s.width < 9 || Math.abs(city.decks.along(s.road, x, z)) > 0.5 || Math.abs(Math.cos(Math.atan2(s.ux, s.uz) - me.course)) < 0.8) return;
    blocks = time + 28;
    const d = clamp((x - s.ax) * s.ux + (z - s.az) * s.uz, 0, s.len), free = random() < 0.5 ? 1 : -1, n = s.width > 15 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const o = free * (s.width / 2 - 2.8 - i * 5.4);
      Object.assign(join(s.ax + s.ux * d - s.uz * o, s.az + s.uz * d + s.ux * o, Math.atan2(s.ux, s.uz) + Math.PI / 2 + (i ? 0.25 : -0.2)), { block: true, born: time });
    }
    events.push({ type: 'block' });
  }

  function finish(next, time) {
    mode = next;
    timer = time;
    hold = 0;
    for (const u of units) u.last = base + trail.length - 1;
  }

  return {
    // ограбили банк: патрули уже ждут у выхода, три звезды сразу
    raid(time, me) {
      if (mode !== 'calm') this.reset();
      peace = 0;
      begin('heist', time, me, null, 0);
      rise(2);
    },
    // limit — разрешённая скорость здесь, patrols — патрульные машины в потоке, bots — остальные машины, most — сколько преследователей потянет телефон
    update(dt, time, me, { limit = 0, patrols = [], bots = [], most = 3, on = true } = {}) {
      events.length = 0;
      const tip = trail.at(-1), pace = Math.abs(me.speed);
      if (tip && Math.hypot(tip.x - me.x, tip.z - me.z) > 60) this.reset(); // игрока перенесли в другое место
      if (!trail.length || Math.hypot(trail.at(-1).x - me.x, trail.at(-1).z - me.z) > 4) trail.push({ x: me.x, z: me.z, y: me.y, v: pace });
      if (trail.length > 240) {
        trail.shift();
        base++;
      }
      if (!on) {
        if (mode !== 'calm') this.reset();
        return events;
      }
      if (last < 0 || time < last) last = time;
      last = time;
      if (called && time > called && mode === 'calm') {
        called = 0;
        begin('speed', time, me, null, this.over);
      }
      look(time, me, limit, patrols);
      if (mode === 'chase') {
        if (time - since > GRACE && pace > 8 && !deeds.has('flee')) {
          add('flee');
          rise(1);
        }
        if (heat < 2.99) rise(dt / 60); // чем дольше бежим, тем больше машин; дальше трёх звёзд — только за новые нарушения
        const chasing = units.filter((u) => !u.block && !u.out && u.lost < 5), many = Math.min(most, UNITS[stars]);
        chasing.sort((a, b) => a.far - b.far + ((a.role ?? 3) - (b.role ?? 3)) * 6); // местами без нужды не меняются
        chasing.forEach((u, i) => (u.role = Math.min(i, stars > 2 ? 2 : stars > 1 ? 1 : 0)));
        if (chasing.length < many && time - spawned > (chasing.length ? 11 : 7)) { // рация — и только потом подъезжает подмога
          spawned = time;
          const spot = behind(me, 150 + random() * 50);
          if (spot) {
            join(spot.x, spot.z, spot.heading, spot.y, clamp(pace, 12, 28));
            events.push({ type: 'join' });
          }
        }
        if (most > 2) roadblock(time, me);
        blind = units.some((u) => u.seen) ? 0 : blind + dt;
        if (blind > 4.5 && time - since > 6) {
          finish('search', time + 9 + stars * 4);
          events.push({ type: 'lost' });
        }
        // остановился, патруль рядом — приехали
        const caught = pace < 1.3 && units.some((u) => u.far < 11 && !u.out && Math.abs((u.y ?? 0) - (me.y ?? 0)) < 5);
        hold = caught ? hold + dt : Math.max(0, hold - dt * 2);
        if (hold > 1.7) {
          finish('stopped', time);
          events.push({ type: 'caught', stars, early: !deeds.has('flee') && !deeds.has('ram'), deeds: [...deeds].map(([why, d]) => ({ why, ...d })) });
        }
      } else if (mode === 'search') {
        if (units.some((u) => u.seen)) {
          [mode, blind] = ['chase', 0];
          events.push({ type: 'found' });
        } else if (time > timer) {
          marked = time + WANTED;
          [stars, heat] = [0, 0];
          finish('leave', time);
          events.push({ type: 'escaped' });
        }
      } else if (mode === 'leave' && time > timer + 1.5) {
        [mode, stars, heat] = ['calm', 0, 0];
        peace = time + 6;
      }
      for (const u of units) drive(u, dt, time, me, bots);
      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i];
        if (u.lost > 5 || (u.out && (u.far > 160 || time - u.out > 40)) || u.block ? u.lost > 5 || u.out || u.far > 260 || (time - u.born > 4 && u.far > 70 && (u.x - me.x) * Math.sin(me.course) + (u.z - me.z) * Math.cos(me.course) < 0) : mode === 'calm' && (u.far > 45 || time > peace)) units.splice(i, 1);
      }
      return events;
    },
    deed,
    // камера сняла очень большое превышение и передала номер патрулю
    report(over, time) {
      if (mode !== 'calm' || called || time < peace) return false;
      this.over = over;
      called = time + 5;
      return true;
    },
    pass(time, me) { // камера узнала машину в розыске
      if (mode !== 'calm' || time > marked) return false;
      begin('wanted', time, me, null, 0);
      return true;
    },
    // протокол выписан: патруль отпускает
    release(time) {
      if (mode !== 'stopped') return;
      deeds.clear();
      [stars, heat, marked] = [0, 0, -1];
      finish('leave', time);
      peace = time + 14;
    },
    forget() { marked = -1; }, // сменили номер — в розыске уже другая машина
    reset() {
      trail.length = units.length = 0;
      base = stars = heat = blind = hold = called = 0;
      mode = 'calm';
      deeds.clear();
    },
    over: 0,
    get units() { return units; },
    get stars() { return stars; },
    get mode() { return mode; },
    get wanted() { return last < marked; },
    left: (time) => Math.max(0, Math.ceil(timer - time)), // сколько ещё прятаться
  };
}

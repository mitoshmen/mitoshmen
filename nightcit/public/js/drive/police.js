// Полиция: что считается нарушением, кто его видел, погоня, поиск, перекрытие улицы и остановка. Без графики, проверяется в Node.
import { createCar, slide, step } from './physics.js';

export const DEEDS = { speed: 'Превышение скорости', drift: 'Дрифт в городе', red: 'Проезд на красный', crash: 'Авария', ram: 'Таран патруля', wanted: 'Машина в розыске', flee: 'Неподчинение патрулю' };
export const STARS = 5;
const UNITS = [0, 1, 2, 2, 3, 3], TOP = [0, 135, 160, 185, 210, 240], SEE = 95; // машин в погоне и их скорость, км/ч, по звёздам; как далеко видит патруль, м
const GRACE = 14, WANTED = 150; // сколько секунд можно остановиться «по-хорошему»; сколько помнят номер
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
    const u = Object.assign(createCar('kuzet', x, z, heading), { id: `p${nextId++}`, y, speed, at: -1, seen: false, stuck: 0, reverse: 0, far: Math.hypot(x, z), climb: 0 });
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
      rise({ ram: 1, crash: 0.5 }[why] ?? 0.34);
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

  function drive(u, dt, time, me, bots) {
    const dx = me.x - u.x, dz = me.z - u.z, pace = Math.abs(me.speed);
    u.far = Math.hypot(dx, dz);
    if (u.block) return;
    let goal = null, cap = 0;
    if (mode === 'stopped' || mode === 'leave') cap = 0;
    else if (mode === 'chase' && u.seen && u.far < 60) {
      const lead = Math.min(1, u.far / 45) * 0.8;
      goal = { x: me.x + Math.sin(me.course) * me.speed * lead, z: me.z + Math.cos(me.course) * me.speed * lead };
      cap = u.far > 24 ? pace + 5 + u.far * 0.22 : stars > 2 ? pace + 4 : pace + (u.far - 15) * 0.6; // сначала держится сзади и требует остановиться, с трёх звёзд прижимает
      if (pace < 6) cap = Math.min(cap, Math.sqrt(9 * Math.max(0, u.far - 7.6))); // к стоящей машине подъезжает и встаёт позади, не вплотную
    } else {
      // по следу: игрок здесь проехал, значит, проедет и патруль
      const end = trail.length - 1, stop = mode === 'search' ? Math.min(end, u.last - base) : end;
      let i = clamp(u.at - base, 0, end);
      while (i < stop && Math.hypot(trail[i].x - u.x, trail[i].z - u.z) < 8 + Math.abs(u.speed) * 0.45) i++;
      u.at = base + i;
      goal = trail[i];
      cap = Math.max(9, (goal?.v ?? 0) * 1.25 + 5);
      if (mode === 'search') cap = i >= stop && Math.hypot(goal.x - u.x, goal.z - u.z) < 10 ? 0 : Math.min(cap, 16);
    }
    cap = clamp(cap, 0, TOP[Math.max(1, stars)] / 3.6);
    const input = { gas: 0, brake: 0, steer: 0, fine: true };
    if (goal) {
      let err = wrap(Math.atan2(goal.x - u.x, goal.z - u.z) - u.heading);
      // чужую машину впереди объезжаем слева
      for (const b of bots) {
        const bx = b.x - u.x, bz = b.z - u.z, f = bx * Math.sin(u.heading) + bz * Math.cos(u.heading), s = bx * Math.cos(u.heading) - bz * Math.sin(u.heading);
        if (f > 1 && f < 8 + Math.abs(u.speed) * 0.7 && Math.abs(s) < 2.3) {
          err += s > 0 ? -0.22 : 0.22;
          break;
        }
      }
      const want = cap * (1 - Math.min(0.8, Math.abs(err) * 1.1)) + (cap > 3 ? 3 : 0);
      u.stuck = Math.abs(u.speed) < 0.9 && want > 3 ? u.stuck + dt : 0;
      if (u.stuck > 1.2) [u.reverse, u.stuck] = [1.3, 0];
      u.reverse = Math.max(0, u.reverse - dt);
      if (u.reverse) Object.assign(input, { brake: 1, steer: clamp(err * 2, -1, 1) });
      else {
        input.steer = clamp(-err * 2.2, -1, 1);
        if (u.speed < want) input.gas = 1;
        else input.brake = u.speed - want > 2.5 ? 0.8 : 0;
      }
    } else input.brake = u.speed > 0.3 ? 0.7 : 0;
    if (!input.gas && !u.reverse && u.speed <= 0.35) [input.brake, u.speed] = [0, 0];
    for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 30) step(u, input, Math.min(left, 1 / 30));
    if (input.gas && u.far > 70) u.speed += 5 * dt; // отстал — догоняет
    if (u.y > -2) slide(u, CORNERS, city.push);
    const ground = city.decks.at(u.x, u.z, u.y, u.heading), nose = city.decks.at(u.x + Math.sin(u.heading) * 2, u.z + Math.cos(u.heading) * 2, u.y, u.heading);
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
      if (front && u.speed > Math.abs(o.speed) + 0.6) u.speed = Math.max(0, Math.abs(o.speed) + 0.6);
    }
    // заблудился или застрял вдали — возвращается на след
    u.lost = u.far > 190 && !u.seen || u.far > 60 && Math.abs(u.speed) < 1.5 && mode === 'chase' ? (u.lost ?? 0) + dt : 0;
    if (u.lost > 4 && mode === 'chase') {
      const spot = behind(me, 120);
      if (spot) {
        Object.assign(u, { x: spot.x, z: spot.z, y: spot.y, heading: spot.heading, course: spot.heading, slip: 0, speed: 14, lost: 0 });
        u.at = closest(u);
      }
    }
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
        if (heat < 3.99) rise(dt / 34); // чем дольше бежим, тем больше машин
        const chasing = units.filter((u) => !u.block), many = Math.min(most, UNITS[stars]);
        if (chasing.length < many && time - spawned > 4) {
          spawned = time;
          const spot = behind(me, 120 + random() * 50);
          if (spot) {
            join(spot.x, spot.z, spot.heading, spot.y, Math.max(12, pace));
            events.push({ type: 'join' });
          }
        }
        if (most > 2) roadblock(time, me);
        blind = units.some((u) => u.seen) ? 0 : blind + dt;
        if (blind > 3 && time - since > 5) {
          finish('search', time + 9 + stars * 4);
          events.push({ type: 'lost' });
        }
        // остановился, патруль рядом — приехали
        const caught = pace < 1.3 && units.some((u) => u.far < 11);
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
        if (u.block ? u.far > 260 || (time - u.born > 4 && u.far > 70 && (u.x - me.x) * Math.sin(me.course) + (u.z - me.z) * Math.cos(me.course) < 0) : mode === 'calm' && (u.far > 45 || time > peace)) units.splice(i, 1);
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

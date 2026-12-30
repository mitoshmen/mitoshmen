// Медеу и Шымбулак без графики: рельеф, канатки, трассы, физика лыж. Работает и в Node.
// Данные собирает tools/build_tau.py: рельеф — Terrain Tiles, канатки, трассы и дома — OpenStreetMap. Метры от 43.138, 77.08: x — восток, z — юг, y — от льда Медеу.
export const HALF = 3200, STEP = 10, N = 641, SEA = 1691; // лёд лежит на высоте 1691 м
export const RINK = { x: -1707, z: -2166, turn: 0.719, half: 53, r: 35.4 }; // лёд: прямые по 106 м
export const GATE = { id: 'tau', title: 'Медеу и Шымбулак', about: 'каток, канатка, лыжи', x: 7431, z: 4815, r: 60 };
export const WALK = 0, SKI = 1, BOARD = 2, SKATE = 3, LIFT = 4;
export const LIMIT = { x: 3170, z: 3170, low: -250, high: 1900 }; // за краем подробных гор ходить нельзя
export const PISTE = 4, ROAD = 8, ROCK = 16;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- рельеф ----------
export function createRelief(buffer) {
  const raw = new Uint8Array(buffer), size = N * N, H = new Float32Array(size), row = new Int32Array(size), cells = raw.subarray(size * 2, size * 3);
  for (let j = 0, k = 0; j < N; j++) { // вторые разности по пять сантиметров
    let run = 0;
    for (let i = 0; i < N; i++, k++) {
      run += ((raw[k] | (raw[k + size] << 8)) << 16) >> 16;
      row[k] = run + (j ? row[k - N] : 0);
      H[k] = row[k] / 20 - 300;
    }
  }
  const at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  // гладкая поверхность (Катмулл — Ром) и её уклон: без изломов лыжи не трясёт
  const g = { y: 0, dx: 0, dz: 0 };
  const w = (t, o) => { const a = t * t, b = a * t; o[0] = (-b + 2 * a - t) / 2; o[1] = (3 * b - 5 * a + 2) / 2; o[2] = (-3 * b + 4 * a + t) / 2; o[3] = (b - a) / 2; };
  const d = (t, o) => { const a = t * t; o[0] = (-3 * a + 4 * t - 1) / 2; o[1] = (9 * a - 10 * t) / 2; o[2] = (-9 * a + 8 * t + 1) / 2; o[3] = (3 * a - 2 * t) / 2; };
  const wx = [0, 0, 0, 0], wz = [0, 0, 0, 0], ex = [0, 0, 0, 0], ez = [0, 0, 0, 0];
  function ground(x, z) {
    const u = (x + HALF) / STEP, v = (z + HALF) / STEP, i = Math.floor(u), j = Math.floor(v);
    w(u - i, wx); w(v - j, wz); d(u - i, ex); d(v - j, ez);
    let y = 0, dx = 0, dz = 0;
    for (let b = 0; b < 4; b++) {
      let line = 0, slope = 0;
      for (let a = 0; a < 4; a++) {
        const h = at(i + a - 1, j + b - 1);
        line += h * wx[a];
        slope += h * ex[a];
      }
      y += line * wz[b];
      dx += slope * wz[b];
      dz += line * ez[b];
    }
    g.y = y;
    g.dx = dx / STEP;
    g.dz = dz / STEP;
    for (const k of ramps) { // трамплины: подъём по параболе, за краем обрыв
      const a = (x - k.x) * k.fx + (z - k.z) * k.fz, b = (x - k.x) * k.fz - (z - k.z) * k.fx;
      if (a < 0 || a > RAMP.long || Math.abs(b) > RAMP.wide / 2) continue;
      const t = a / RAMP.long, rise = (2 * RAMP.high * t) / RAMP.long;
      g.y += RAMP.high * t * t;
      g.dx += rise * k.fx;
      g.dz += rise * k.fz;
    }
    return g;
  }
  const cell = (x, z) => cells[clamp(Math.round((z + HALF) / STEP), 0, N - 1) * N + clamp(Math.round((x + HALF) / STEP), 0, N - 1)];
  const ramps = [];
  return { H, cells, ramps, ground, cell, height: (x, z) => ground(x, z).y, trees: (i, j) => treesIn(cells, i, j) };
}

export const RAMP = { long: 9, wide: 6, high: 1.7 };
// трамплины стоят по краям широких трасс: [трасса, метры от начала, в сторону]
const JUMPS = [['asiada', 330, 15], ['asiada', 780, -16], ['field', 420, -13], ['field', 820, 13], ['pipe', 300, 0], ['pipe', 520, 0], ['professor', 250, 13]];
export const rampsOf = (plan) => JUMPS.map(([id, s, off]) => {
  const p = runLine(plan, [id]).on(s, off);
  return { ...p, fx: Math.sin(p.h), fz: Math.cos(p.h) };
});

// ели стоят всегда на одних местах: их считает и картинка, и столкновения
const dice = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
export function treesIn(cells, i, j) {
  if (i < 0 || j < 0 || i >= N || j >= N) return [];
  const n = cells[j * N + i] & 3, out = [];
  for (let k = 0; k < n; k++) out.push({ x: i * STEP - HALF + (dice(i, j, k) - 0.5) * 9.4, z: j * STEP - HALF + (dice(i, j, k + 9) - 0.5) * 9.4, k: 0.62 + dice(i, j, k + 17) * 0.75 });
  return out;
}

// ---------- лёд ----------
export function onRink(x, z, grow = 0) {
  const { along, across } = rinkLocal(x, z), a = Math.max(0, Math.abs(along) - RINK.half);
  return Math.hypot(a, across) < RINK.r + grow;
}
// трибуны и главное здание: пешком сквозь них не пройти, на лёд ведёт вход
export function inStadium(x, z) {
  const { along, across } = rinkLocal(x, z);
  return Math.hypot(Math.max(0, Math.abs(along) - RINK.half), across) < RINK.r + 21 || (along < 0 && along > -109 && Math.abs(across) < 31);
}
export function rinkLocal(x, z) {
  const s = Math.sin(RINK.turn), c = Math.cos(RINK.turn), dx = x - RINK.x, dz = z - RINK.z;
  return { along: dx * s + dz * c, across: dx * c - dz * s };
}
export const fromRink = (across, along) => {
  const s = Math.sin(RINK.turn), c = Math.cos(RINK.turn);
  return [RINK.x + across * c + along * s, RINK.z - across * s + along * c];
};
// дорожка катка: круг ровно 400 м, s — метры от старта, r — радиус поворота
export function lane(s, r = 29.93) {
  const straight = RINK.half * 2, bend = Math.PI * r, long = 2 * (straight + bend);
  s = ((s % long) + long) % long;
  let p;
  if (s < straight) p = [r, -RINK.half + s];
  else if (s < straight + bend) p = [r * Math.cos((s - straight) / r), RINK.half + r * Math.sin((s - straight) / r)];
  else if (s < 2 * straight + bend) p = [-r, RINK.half - (s - straight - bend)];
  else p = [-r * Math.cos((s - 2 * straight - bend) / r), -RINK.half - r * Math.sin((s - 2 * straight - bend) / r)];
  return fromRink(...p);
}

// ---------- линии ----------
export function createLine(pts) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const long = at.at(-1);
  const find = (s) => {
    let i = 1;
    while (i < pts.length - 1 && at[i] < s) i++;
    return i;
  };
  return {
    long, at,
    // точка на s метрах, off — в сторону (вправо по ходу)
    on(s, off = 0) {
      const i = find(clamp(s, 0, long)), a = pts[i - 1], b = pts[i], span = at[i] - at[i - 1] || 1, t = (clamp(s, 0, long) - at[i - 1]) / span, dx = (b[0] - a[0]) / span, dz = (b[1] - a[1]) / span;
      return { x: a[0] + (b[0] - a[0]) * t - dz * off, z: a[1] + (b[1] - a[1]) * t + dx * off, h: Math.atan2(dx, dz) };
    },
    near(x, z) {
      let best = Infinity, s = 0;
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < best) [best, s] = [d, at[i - 1] + t * (at[i] - at[i - 1])];
      }
      return { d: best, s };
    },
  };
}
const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]);

// канат: опоры [x, z, земля, высота]; между ними провисает
export function createCable(posts) {
  const line = createLine(posts);
  return {
    ...line, posts,
    rope(s, off = 0) {
      s = clamp(s, 0, line.long);
      let i = 1;
      while (i < posts.length - 1 && line.at[i] < s) i++;
      const a = posts[i - 1], b = posts[i], span = line.at[i] - line.at[i - 1], t = (s - line.at[i - 1]) / span, p = line.on(s, off);
      return { ...p, y: (a[2] + a[3]) * (1 - t) + (b[2] + b[3]) * t - span * 0.018 * 4 * t * (1 - t) };
    },
  };
}
export const LIFTS = {
  gondola: { low: 'Медеу', high: 'Шымбулак', speed: 42, gap: 130, chairs: false },
  combi1: { low: 'Шымбулак', high: 'Средняя станция', speed: 24, gap: 60, chairs: true },
  combi2: { low: 'Средняя станция', high: 'Перевал Талғар', speed: 24, gap: 60, chairs: true },
};

// ---------- забеги на время: gold, silver, bronze — секунды; least — быстрее не бывает ----------
export const COURSES = {
  lap: { title: 'Круг по Медеу, 400 м', text: '⏱ Круг на время', gear: SKATE, gold: 42, silver: 49, bronze: 62, least: 30, every: 40, wide: 13 },
  stairs: { title: 'Лестница здоровья', text: '⏱ Наверх на время', gear: WALK, gold: 104, silver: 118, bronze: 150, least: 50, every: 60, wide: 14 },
  slalom: { title: 'Слалом «Профессор»', text: '⏱ Слалом', gear: SKI, runs: ['professor'], every: 34, swing: 6, wide: 8, gold: 55, silver: 65, bronze: 82, least: 24 },
  giant: { title: 'Гигант «Азиада»', text: '⏱ Гигантский слалом', gear: SKI, runs: ['asiada'], every: 62, swing: 11, wide: 12, gold: 84, silver: 100, bronze: 130, least: 38 },
  downhill: { title: 'Спуск с перевала', text: '⏱ Скоростной спуск', gear: SKI, runs: ['talgar', 'asiada', 'professor'], every: 130, swing: 7, wide: 20, gold: 170, silver: 210, bronze: 300, least: 95 },
};
export const MISS = 3; // секунды за пропущенные ворота
export const PRIZE = { gold: 3_000, silver: 1_800, bronze: 1_000, none: 300 };
export const medal = (id, time) => { const c = COURSES[id]; return time <= c.gold ? 'gold' : time <= c.silver ? 'silver' : time <= c.bronze ? 'bronze' : 'none'; };

export function runLine(plan, ids) {
  const pts = [];
  for (const id of ids) for (const p of pairs(plan.runs.find((r) => r.id === id).pts)) if (!pts.length || Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]) > 6) pts.push(p);
  return createLine(pts);
}
// ворота: [{ x, z, h, wide, red }], первые — старт, последние — финиш
export function createCourse(plan, id) {
  const c = COURSES[id];
  const line = c.runs ? runLine(plan, c.runs) : id === 'lap' ? createLine(Array.from({ length: 201 }, (_, i) => lane(i * 2))) : createLine(plan.stairs);
  const start = id === 'downhill' ? 75 : c.runs ? 14 : 0, end = line.long - (id === 'slalom' || id === 'downhill' ? 40 : c.runs ? 20 : 0), n = Math.round((end - start) / c.every), gates = [];
  for (let i = 0; i <= n; i++) {
    const s = start + ((end - start) * i) / n, edge = i === 0 || i === n;
    gates.push({ ...line.on(s, edge ? 0 : (i % 2 ? 1 : -1) * (c.swing ?? 0)), s, wide: edge ? 10 : c.wide, red: i % 2 === 0 });
  }
  return { id, line, gates, ...c };
}
// прошёл ли через ворота за шаг: 1 — прошёл, −1 — мимо, 0 — ещё не поравнялся
export function crossed(gate, ax, az, bx, bz) {
  const fx = Math.sin(gate.h), fz = Math.cos(gate.h), a = (ax - gate.x) * fx + (az - gate.z) * fz, b = (bx - gate.x) * fx + (bz - gate.z) * fz;
  if (a >= 0 || b < 0) return 0;
  const t = a / (a - b), side = (ax + (bx - ax) * t - gate.x) * fz - (az + (bz - az) * t - gate.z) * fx;
  return Math.abs(side) <= gate.wide / 2 + 0.6 ? 1 : -1;
}

// ---------- лыжи, доска ----------
export const rider = (x, z, h = 0) => ({ x, z, h, y: 0, vx: 0, vz: 0, vy: 0, lean: 0, tuck: 0, slide: 0, high: 0, flew: 0, down: 0, speed: 0 });
// input: turn −1…1 (плюс — вправо), tuck 0…1 — сесть в стойку или оттолкнуться, brake 0…1, jump. Возвращает события: 'land', 'jump'
export function glide(r, input, relief, dt, gear = SKI) {
  let event = null;
  if (r.down > 0) { // упал: доезжает, потом встаёт
    r.down -= dt;
    input = { turn: 0, tuck: 0, brake: 1 };
  }
  const board = gear === BOARD, here = relief.ground(r.x, r.z), sx = here.dx, sz = here.dz, air = r.high > 0.12;
  const v = Math.hypot(r.vx, r.vz), kind = relief.cell(r.x, r.z), groomed = kind & (PISTE | ROAD);
  // право по ходу — это −cos h, +sin h: вправо значит уменьшать h
  const turn = clamp(input.turn, -1, 1);
  r.lean += (turn * Math.min(1, v / 9) - r.lean) * Math.min(1, dt * 6);
  r.h -= turn * dt * (air ? 1.1 : (2.5 + input.brake * 0.9) / (1 + v * 0.055));
  r.tuck += (input.tuck - r.tuck) * Math.min(1, dt * 5);
  if (!air) {
    const k = 9.81 / (1 + sx * sx + sz * sz);
    r.vx -= sx * k * dt;
    r.vz -= sz * k * dt;
    const fx = Math.sin(r.h), fz = Math.cos(r.h);
    let along = r.vx * fx + r.vz * fz, side = r.vx * fz - r.vz * fx;
    // кант держит: боковая скорость уходит, а часть её становится ходом вперёд
    const keep = Math.exp(-dt * (groomed ? 5.5 : 4) * (board ? 0.85 : 1) * (1 - input.brake * 0.55)), left = side * keep;
    r.slide = Math.abs(side);
    along = Math.sign(along || 1) * Math.sqrt(along * along + (side * side - left * left) * (along > 1 ? 0.72 : 0));
    side = left;
    const hold = (groomed ? 0.035 : 0.12) * 9.81 + input.brake * 6.2 + v * v * (0.0056 - r.tuck * 0.0027) + (kind & ROCK ? 5 : 0), was = Math.hypot(along, side), now = Math.max(0, was - hold * dt);
    if (was > 0.001) {
      along *= now / was;
      side *= now / was;
    }
    if (input.tuck > 0.1 && along < 4.5) along += input.tuck * dt * 4.4; // отталкиваемся палками
    r.vx = fx * along + fz * side;
    r.vz = fz * along - fx * side;
    if (along < -1.5) r.h += Math.sign(side || 1) * dt * 2; // поехал задом — разворачивает по склону
    if (input.jump && !r.down) {
      r.vy = Math.max(0, r.vx * sx + r.vz * sz) + (board ? 4.4 : 3.8);
      r.y += 0.14;
      event = 'jump';
    }
  } else r.vx *= 1 - dt * 0.02, r.vz *= 1 - dt * 0.02;
  r.x = clamp(r.x + r.vx * dt, -LIMIT.x, LIMIT.x);
  r.z = clamp(r.z + r.vz * dt, -LIMIT.z, LIMIT.z);
  const to = relief.ground(r.x, r.z), climb = r.vx * to.dx + r.vz * to.dz;
  r.vy -= 9.81 * dt;
  const fly = r.y + r.vy * dt;
  // ноги гасят мелкие бугры: отрываемся, только если склон уходит из-под лыж всерьёз
  if (fly > to.y + 0.12 && (air || event || r.vy - climb > 1.1)) {
    r.y = fly;
    r.flew += dt;
  } else {
    if (air && r.flew > 0.25) {
      event = 'land';
      r.hit = climb - r.vy;
    }
    r.y = to.y;
    r.vy = climb;
    r.flew = event === 'land' ? r.flew : 0;
  }
  r.high = r.y - to.y;
  r.speed = Math.hypot(r.vx, r.vz, air ? r.vy : climb);
  return event;
}

// нижняя площадь Шымбулака: на месте большого дома у станций стоит прокат с кафе
export const LODGE = { x: 34, z: 1146, turn: 1.95 };
export function settle(plan) {
  plan.houses = plan.houses.filter(([x, z, , w]) => Math.hypot(x - LODGE.x, z - LODGE.z) > 26 + w / 2);
  plan.stands = [...plan.houses, [LODGE.x, LODGE.z, 0, 22, 11, LODGE.turn + Math.PI / 2, 0]];
  return plan;
}

// дома: прямоугольники под углом. Клетки по 40 м, чтобы не перебирать все
export function createWalls(plan) {
  const grid = new Map(), key = (x, z) => `${Math.floor(x / 40)},${Math.floor(z / 40)}`;
  for (const h of plan.stands ?? plan.houses) {
    const [x, z, , w, d] = h, r = Math.hypot(w, d) / 2 + 2;
    for (let a = Math.floor((x - r) / 40); a <= Math.floor((x + r) / 40); a++) for (let b = Math.floor((z - r) / 40); b <= Math.floor((z + r) / 40); b++) {
      const k = `${a},${b}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(h);
    }
  }
  return (x, z, gap = 0.4) => (grid.get(key(x, z)) ?? []).some(([hx, hz, , w, d, turn]) => {
    const s = Math.sin(turn), c = Math.cos(turn), dx = x - hx, dz = z - hz;
    return Math.abs(dx * s + dz * c) < w / 2 + gap && Math.abs(dx * c - dz * s) < d / 2 + gap;
  });
}
export const treeHit = (relief, x, z, gap = 0.55) => {
  const i = Math.round((x + HALF) / STEP), j = Math.round((z + HALF) / STEP);
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const t of relief.trees(a, b)) if (Math.hypot(t.x - x, t.z - z) < gap) return t;
  return null;
};

// ---------- места: где предлагать, что делать и куда ставить ----------
export function spotsOf(plan) {
  const s = plan.stations, out = [], to = (id, from) => { // точка на перроне: на 4 м вбок от каната, лицом к кабинам
    const [x, z] = s[`${id}_${from}`], posts = plan.lifts[id], a = from === 'low' ? posts[0] : posts.at(-1), b = from === 'low' ? posts[1] : posts.at(-2), h = Math.atan2(b[0] - a[0], b[1] - a[1]);
    return { x: x + Math.sin(h) * 4 - Math.cos(h) * 5.2, z: z + Math.cos(h) * 4 + Math.sin(h) * 5.2, h };
  };
  const door = fromRink(0, -137), ice = fromRink(18, -58);
  out.push({ id: 'home', title: 'Медеу, автобус в город', text: '🚌 В город', x: -1745, z: -2352, r: 7, h: 2.6 });
  out.push({ id: 'ice', title: 'Каток Медеу', text: '⛸ На лёд', x: door[0], z: door[1], r: 9, h: RINK.turn });
  out.push({ id: 'rink', x: ice[0], z: ice[1], r: 0, h: RINK.turn });
  const foot = plan.stairs[0], top = plan.stairs.at(-1);
  out.push({ id: 'stairs', title: 'Плотина: 842 ступени', text: COURSES.stairs.text, x: foot[0], z: foot[1] - 4, r: 8, h: 0, course: 'stairs' });
  out.push({ id: 'dam', title: 'Плотина, вид на Медеу', x: top[0] + 8, z: top[1] + 6, r: 0, h: Math.PI });
  for (const [id, lift] of Object.entries(LIFTS)) for (const end of ['low', 'high']) {
    const p = to(id, end), up = end === 'low';
    out.push({ id: `${id}_${end}`, title: `${up ? '↑' : '↓'} ${up ? lift.low : lift.high} → ${up ? lift.high : lift.low}`, text: `🚡 ${up ? lift.high : lift.low}`, lift: id, up, ...p, r: 9 });
  }
  const start = (course, title) => { const c = createCourse(plan, course), g = c.gates[0]; out.push({ id: course, title, text: c.text, course, x: g.x - Math.sin(g.h) * 5, z: g.z - Math.cos(g.h) * 5, r: 12, h: g.h }); };
  start('slalom', COURSES.slalom.title);
  start('giant', COURSES.giant.title);
  start('downhill', COURSES.downhill.title);
  return out;
}

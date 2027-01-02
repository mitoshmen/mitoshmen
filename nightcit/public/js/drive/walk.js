// Пешком по Алматы: выйти из машины, идти, бежать, обойти дома, столбы и машины, вернуться за руль.
// Здесь только движение и камера; что нажато и что показать, решает index.js
import { localOf, spotOf } from './venues.js';

export const WALK = 2.6, RUN = 6.2, RADIUS = 0.32, REACH = 3.4; // шаг и бег, м/с; плечи; с какого расстояния садятся
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const at = (car) => ({ x: car.x, z: car.z, h: car.heading ?? car.h });
// точка рядом с машиной: a — влево, b — вперёд
// посадка через дверь водителя: где берутся за ручку, где стоят у проёма и насколько сиденье выше, чем в обычной легковой
export const SEAT = 0.68;
export const atDoor = (fit) => ({ handle: [fit.x + 0.48, -0.42], stand: [fit.eye[0] + SEAT, fit.eye[2] - 0.1], lift: fit.eye[1] - 1.16 });
const OPEN = 0.5, STEP = 0.45, SIT = 1.25, SHUT = 0.42, UNLOCK = 0.4, RISE = 1.1;
const ease = (k) => k * k * (3 - 2 * k), part = (t, from, long) => Math.max(0, Math.min(1, (t - from) / long));
export const beside = (car, a, b) => spotOf(at(car), a, b);
export const inside = (car, x, z) => localOf(at(car), x, z);

// вытолкнуть круг из прямоугольника машины
export function offCar(p, car, { half, nose, tail }, r = RADIUS) {
  const [a, b] = inside(car, p.x, p.z), ca = Math.max(-half, Math.min(half, a)), cb = Math.max(tail, Math.min(nose, b)), da = a - ca, db = b - cb, d = Math.hypot(da, db);
  if (d >= r) return false;
  let na = a, nb = b;
  if (d > 1e-4) [na, nb] = [ca + (da / d) * r, cb + (db / d) * r];
  else { // центр уже внутри: выходим через ближайший борт
    const out = [[half - a, half + r, b], [a + half, -half - r, b], [nose - b, a, nose + r], [b - tail, a, tail - r]].sort((p, q) => p[0] - q[0])[0];
    [, na, nb] = out;
  }
  const to = beside(car, na, nb);
  [p.x, p.z] = [to.x, to.z];
  return true;
}
// вытолкнуть круг из круга: столб, дерево
export function offPost(p, { x, z, r }) {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), need = r + RADIUS;
  if (d >= need) return false;
  const k = d > 1e-4 ? need / d : 0;
  [p.x, p.z] = k ? [x + dx * k, z + dz * k] : [x + need, z];
  return true;
}

// шаг человека. want — { x, z } желаемая скорость в мире, world — { push(x, z, y), posts, cars, floor(x, z, y) }
export function pace(p, want, dt, world) {
  const k = Math.min(1, dt * 9);
  p.vx += (want.x - p.vx) * k;
  p.vz += (want.z - p.vz) * k;
  const from = { x: p.x, z: p.z }, y = p.y;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  for (let pass = 0; pass < 2; pass++) {
    for (const [ox, oz] of [[0, 0], [RADIUS, 0], [-RADIUS, 0], [0, RADIUS], [0, -RADIUS]]) {
      const out = world.push(p.x + ox, p.z + oz, y);
      if (out && out.depth > 0) {
        p.x += out.x * (out.depth + 0.01);
        p.z += out.z * (out.depth + 0.01);
      }
    }
    for (const o of world.posts) offPost(p, o);
    for (const c of world.cars) if (Math.abs((c.y ?? 0) - y) < 2) offCar(p, c, c.box);
  }
  // стена не пускает дальше шага: в углу не выкидывает через весь дом
  const dx = p.x - from.x, dz = p.z - from.z, far = Math.hypot(dx, dz), most = Math.max(RUN * dt * 2.5, 0.35);
  if (far > most) [p.x, p.z] = [from.x + (dx / far) * most, from.z + (dz / far) * most];
  if (world.sea?.(p.x, p.z)) [p.x, p.z] = [from.x, from.z]; // в море не заходим
  const vx = (p.x - from.x) / dt, vz = (p.z - from.z) / dt;
  p.speed = Math.min(Math.hypot(vx, vz), Math.hypot(p.vx, p.vz));
  if (Math.hypot(p.vx, p.vz) > 0.3 && Math.hypot(want.x, want.z) > 0.1) p.heading += wrap(Math.atan2(p.vx, p.vz) - p.heading) * Math.min(1, dt * 11);
  p.course = p.heading;
  p.y += (world.floor(p.x, p.z, p.y) - p.y) * Math.min(1, dt * 12);
  return p;
}

// куда можно выйти: дверь водителя, пассажира, за багажником; free(x, z) — свободно ли там
export function doors(car, fit) {
  const side = fit.x + 0.95;
  return [[side, 0.15], [-side, 0.15], [side, -1.2], [0, fit.tail - 0.8], [0, fit.nose + 0.8]].map(([a, b]) => ({ a, b, ...beside(car, a, b) }));
}
// путь к двери: door 1 — водителя, −1 — пассажира; если стоим с другой стороны, обходим машину спереди или сзади
export function wayIn(car, fit, x, z, door = 1, along = 0.15) {
  const [a, b] = inside(car, x, z), own = a * door, side = fit.x + 0.85, out = [];
  if (own < fit.x) {
    const end = Math.abs(b - fit.nose) < Math.abs(b - fit.tail) ? fit.nose + 0.75 : fit.tail - 0.75;
    if (own < -fit.x + 0.1 && b < fit.nose && b > fit.tail) out.push([-side * door, end]);
    out.push([side * door, end]);
  }
  out.push([side * door, along]);
  return out;
}
export const nearCar = (car, fit, x, z) => {
  const [a, b] = inside(car, x, z);
  return Math.hypot(Math.max(0, Math.abs(a) - fit.x), Math.max(0, b - fit.nose, fit.tail - b));
};

export function createWalk() {
  const body = { x: 0, y: 0, z: 0, heading: 0, course: 0, speed: 0, slip: 0, steer: 0, vx: 0, vz: 0, foot: true };
  let mode = 'off', t0 = 0, path = [], gate = null, look = 0, pitch = 0.12, free = 0, steps = 0, reach = 3.2, stage = 0, scene = null;
  return {
    body,
    get on() { return mode !== 'off'; },
    get mode() { return mode; }, // off — за рулём, out — выходит, foot — гуляет, in — садится
    get busy() { return mode === 'out' || mode === 'in'; },
    get yaw() { return look; },
    get pitch() { return pitch; },
    // верхом: камера сама заходит за спину, если её не трогают
    follow(b, dt, now, rate) { if (now > free && Math.abs(b.speed) > 0.8 || b.air && now > free) look = wrap(look + wrap(b.heading - look) * Math.min(1, dt * rate)); },
    get door() { return !!gate?.open; }, // дверь водителя должна быть открыта
    // выйти из машины через дверь spot
    leave(car, spot, y, fit) {
      mode = 'out';
      t0 = 0;
      look = car.heading;
      pitch = 0.12;
      reach = 5.5;
      if (fit?.eye && spot.a > 0 && spot.b > 0) { // через дверь водителя: сидит → встаёт у проёма
        const { stand, lift } = atDoor(fit);
        scene = beside(car, 3.3, -2.3);
        scene.to = beside(car, 0.7, 0.1);
        stage = 0.55;
        gate = { open: true, lift };
        Object.assign(body, { ...beside(car, ...stand), y, vx: 0, vz: 0, speed: 0, heading: car.heading, course: car.heading, act: { name: 'getin', k: 1 }, lift });
        return;
      }
      const seat = beside(car, 0.37 * Math.sign(spot.a || 1), 0);
      Object.assign(body, { from: seat, to: spot, x: seat.x, z: seat.z, y, vx: 0, vz: 0, speed: 0, heading: Math.atan2(spot.x - seat.x, spot.z - seat.z) });
    },
    // поставить на улицу без выхода: из заведения или после перезахода
    stand(x, z, heading, y = 0) {
      mode = 'foot';
      Object.assign(body, { x, z, y, heading, course: heading, vx: 0, vz: 0, speed: 0 });
      look = heading;
    },
    spin(d) { look = wrap(look + d); }, // трамвай повернул — взгляд вместе с ним
    enter(car, fit) {
      if (mode !== 'foot') return false;
      mode = 'in';
      t0 = 0;
      gate = fit.eye ? { ...atDoor(fit), open: false, at: 0 } : null;
      path = wayIn(car, fit, body.x, body.z, 1, gate ? gate.handle[1] : undefined);
      return true;
    },
    stop() { mode = 'off'; gate = body.act = null; body.lift = 0; },
    cancel() { if (mode === 'in' && path.length) mode = 'foot'; },
    // осмотр пальцем или мышью
    turn(dx, dy, now) {
      look = wrap(look - dx);
      pitch = Math.max(-0.5, Math.min(1.05, pitch + dy));
      free = now + 1.6;
    },
    // input — { x: вправо, y: вперёд, run }; возвращает 'out' | 'in', когда дверь закрылась
    update(dt, now, input, car, fit, world) {
      t0 += dt;
      if (mode === 'out' && gate) {
        const k = part(t0, UNLOCK, RISE);
        body.act = { name: 'getin', k: 1 - ease(k) };
        body.lift = gate.lift * (1 - ease(part(k, 0.25, 0.5)));
        if (k < 1) return null;
        mode = 'foot';
        gate = body.act = null; // дверь закроется сама
        body.lift = 0;
        return 'out';
      }
      if (mode === 'foot' && body.act) body.act = null;
      if (mode === 'out') {
        const k = Math.min(1, t0 / 0.75), s = k * k * (3 - 2 * k);
        body.x = body.from.x + (body.to.x - body.from.x) * s;
        body.z = body.from.z + (body.to.z - body.from.z) * s;
        body.speed = k < 1 ? 1.3 : 0;
        if (k < 1) return null;
        mode = 'foot';
        return 'out';
      }
      if (mode === 'in') {
        if (path.length && (input.x || input.y)) return this.cancel(), null; // передумал
        if (!path.length && gate) { // ручка → дверь открылась → шаг к проёму → сел → дверь закрылась
          const spot = beside(car, ...gate.handle), stand = beside(car, ...gate.stand), step = ease(part(t0, OPEN, STEP)), k = part(t0, OPEN + STEP, SIT), facing = car.heading - Math.PI / 2;
          gate.open = t0 > 0.22 && k < 1;
          body.x = gate.from.x + (spot.x - gate.from.x) * ease(part(t0, 0, 0.2)) + (stand.x - spot.x) * step;
          body.z = gate.from.z + (spot.z - gate.from.z) * ease(part(t0, 0, 0.2)) + (stand.z - spot.z) * step;
          body.heading += wrap(facing + wrap(car.heading - facing) * step - body.heading) * Math.min(1, dt * 16);
          body.speed = step > 0 && step < 1 ? 1.1 : 0;
          body.act = t0 < OPEN ? { name: 'handle', k: t0 / OPEN } : k > 0 ? { name: 'getin', k: ease(k) } : null;
          body.lift = gate.lift * ease(part(k, 0.2, 0.5));
          if (t0 < OPEN + STEP + SIT + SHUT) return null;
          this.stop();
          return 'in';
        }
        if (path.length) {
          const [a, b] = path[0], to = beside(car, a, b), dx = to.x - body.x, dz = to.z - body.z, d = Math.hypot(dx, dz);
          if (d < 0.35 || t0 > 5) {
            path.shift();
            if (!path.length) {
              t0 = 0;
              if (gate) gate.from = { x: body.x, z: body.z }, scene = Object.assign(beside(car, 3.3, -2.3), { to: beside(car, 0.7, 0.1) });
              else Object.assign(body, { x: to.x, z: to.z, vx: 0, vz: 0, from: to, to: beside(car, 0.37, 0) });
            }
            return null;
          }
          pace(body, { x: (dx / d) * 3.2, z: (dz / d) * 3.2 }, dt, world);
          return null;
        }
        const k = Math.min(1, t0 / 0.7);
        body.x = body.from.x + (body.to.x - body.from.x) * k;
        body.z = body.from.z + (body.to.z - body.from.z) * k;
        body.heading += wrap(Math.atan2(body.to.x - body.from.x, body.to.z - body.from.z) - body.heading) * Math.min(1, dt * 10);
        body.speed = 1.2;
        if (k < 1) return null;
        mode = 'off';
        return 'in';
      }
      const much = Math.min(1, Math.hypot(input.x, input.y)), fast = (input.run ? RUN : WALK) * much, a = look + Math.atan2(-input.x, input.y);
      pace(body, { x: Math.sin(a) * fast, z: Math.cos(a) * fast }, dt, world);
      // камера сама заходит за спину, если её не трогают и идём не на неё
      if (now > free && body.speed > 0.8 && input.y > -0.4) look = wrap(look + Math.max(-1.5, Math.min(1.5, wrap(body.heading - look))) * Math.min(1, dt * 1.3));
      return null;
    },
    // след и шаг: true, когда нога опустилась; далее — какая
    footfall(dt) {
      if (body.speed < 0.6) return 0;
      const before = Math.floor(steps);
      steps += (dt * body.speed) / (body.speed > 3.6 ? 1.55 : 0.88);
      return Math.floor(steps) === before ? 0 : Math.floor(steps) % 2 ? 1 : -1;
    },
    // камера: first — из глаз, иначе из-за плеча; blocked(x, z) — там дом
    view(camera, target, dt, { first, tall, blocked, up = 0, far: back = 0 }) {
      const sin = Math.sin(look), cos = Math.cos(look), rise = Math.sin(pitch), flat = Math.cos(pitch);
      if (first && mode === 'foot') {
        camera.position.set(body.x + sin * 0.12, body.y + 1.62, body.z + cos * 0.12);
        camera.lookAt(target.set(camera.position.x + sin * flat * 10, camera.position.y - rise * 10, camera.position.z + cos * flat * 10));
        return 72;
      }
      if (back) { // едем в трамвае: смотрим на него снаружи, выше крыши
        const lift = Math.max(0.24, pitch + 0.2), away = back * (tall ? 1.35 : 1);
        camera.position.set(body.x - sin * Math.cos(lift) * away, body.y + 1.4 + Math.sin(lift) * away, body.z - cos * Math.cos(lift) * away);
        camera.lookAt(target.set(body.x, body.y + 1.9 + up, body.z));
        return tall ? 66 : 56;
      }
      const want = (tall ? 3.9 : 3.3), shoulder = tall ? 0 : -0.45; // лёжа герой чуть левее середины
      let far = want;
      while (far > 0.9 && blocked(body.x - sin * far, body.z - cos * far)) far -= 0.3;
      reach += (far - reach) * Math.min(1, dt * (far < reach ? 14 : 3.5));
      const x = body.x + cos * shoulder, z = body.z - sin * shoulder;
      camera.position.set(x - sin * flat * reach, body.y + Math.max(0.35, 1.55 + rise * reach), z - cos * flat * reach);
      target.set(x + sin * 2.5 * flat, body.y + 1.42 - rise * 1.2 + up * 1.6, z + cos * 2.5 * flat);
      // садится или выходит: камера отъезжает вбок, чтобы было видно дверь
      stage += ((gate && scene && !path.length && !blocked(scene.x, scene.z) ? 1 : 0) - stage) * Math.min(1, dt * 4);
      if (scene && stage > 0.01) {
        camera.position.x += (scene.x - camera.position.x) * stage;
        camera.position.y += (body.y + 1.75 - camera.position.y) * stage;
        camera.position.z += (scene.z - camera.position.z) * stage;
        target.x += (scene.to.x - target.x) * stage;
        target.y += (body.y + 0.85 - target.y) * stage;
        target.z += (scene.to.z - target.z) * stage;
      }
      camera.lookAt(target);
      return tall ? 66 : 56;
    },
  };
}

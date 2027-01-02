// Лошадь, мотоцикл и вертолёт: цена, прокат и ход. Без картинки: считает и экран, и сервер, проверяется в Node.
import { offCar } from './drive/walk.js';
import { LIMIT, tg } from './money.js';

// rent — одна поездка, пока не слезли; top — м/с; r — с какого расстояния упирается в стены; far, high — где камера
export const MOUNTS = {
  horse: { title: 'Жүйрік', about: 'Гнедой скакун под казахским седлом. Идёт по снегу, степи и горам', price: 350_000, rent: 2_000, top: 13, r: 0.55, half: 0.9, far: 5.4, high: 2.5 },
  moto: { title: 'Мотоцикл', about: 'Сотня за четыре секунды, в пробке проходит между рядами', price: 480_000, rent: 3_000, top: 50, r: 0.42, half: 0.8, far: 4.9, high: 1.6 },
  heli: { title: 'Вертолёт', about: 'Весь город с высоты. Садится на улицу, двор и на крышу', price: 9_000_000, rent: 25_000, top: 58, r: 1.5, half: 1.4, far: 15, high: 3.2 },
};
export const RIDES = Object.keys(MOUNTS);
export const ownsMount = (mask, kind) => !!(mask >> RIDES.indexOf(kind) & 1);
export const CEILING = 420, CLIMB = 11;

/** Купить насовсем или взять на одну поездку. p = { coins, rides — маска купленного, hire — что взято в прокат } */
export function getMount(p, { kind, rent } = {}) {
  if (!Object.hasOwn(MOUNTS, kind)) return { error: 'Такого транспорта нет' };
  const m = MOUNTS[kind], price = rent ? m.rent : m.price;
  if (ownsMount(p.rides, kind)) return rent ? { price: 0 } : { error: 'Уже ваш' };
  if (p.coins < price) return { error: `Не хватает ${tg(price - p.coins)}` };
  p.coins = Math.min(LIMIT, p.coins - price);
  if (rent) p.hire = kind;
  else p.rides |= 1 << RIDES.indexOf(kind);
  return { price };
}
export const mayRide = (p, kind) => Object.hasOwn(MOUNTS, kind) && (p.hire === kind || ownsMount(p.rides, kind));

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), near = (v, to, most) => v + Math.max(-most, Math.min(most, to - v));
export const saddleUp = (b) => Object.assign(b, { lean: 0, nod: 0, rise: 0, turn: 0, air: false });

/** Шаг езды. b = { x, y, z, heading, speed, lean, nod, rise, turn }; input = { x — вправо, y — вперёд, run, up, down }; look — куда смотрит камера.
 *  world: push, posts, cars, floor, sea; rough(x, z) — не асфальт; roof(x, z) — высота дома под вертолётом. Возвращает силу удара, м/с. */
export function rideStep(b, kind, input, look, dt, world) {
  const m = MOUNTS[kind], much = Math.min(1, Math.hypot(input.x, input.y)), from = { x: b.x, z: b.z }, fly = kind === 'heli';
  let turn = 0;
  if (kind === 'horse') { // идёт туда, куда ведут повод: на скаку поворачивает шире
    const gap = much > 0.1 ? wrap(look + Math.atan2(-input.x, input.y) - b.heading) : 0, want = much > 0.1 ? (input.run ? m.top : 4.2) * much * (Math.abs(gap) > 1.9 ? 0.25 : 1 - Math.abs(gap) * 0.22) : 0;
    b.speed = near(b.speed, want, dt * (want > b.speed ? 5.5 : 7.5));
    turn = Math.max(-1, Math.min(1, gap * 2.2)) * (2.6 - Math.min(1.4, b.speed * 0.11));
  } else if (kind === 'moto') {
    const top = world.rough?.(b.x, b.z) ? 15 : m.top, v = b.speed;
    const pull = input.y > 0.05 ? (v < 0 ? 12 : 9.5 * input.y * Math.max(0, 1 - (v / top) ** 2)) : input.y < -0.05 ? (v > 0.3 ? 13 * input.y : v > -2.2 ? 2.5 * input.y : 0) : 0;
    b.speed += pull * dt;
    if (!pull || v > top) b.speed = near(b.speed, v > top ? top : 0, dt * (v > top ? 9 : 1.6 + Math.abs(v) * 0.05));
    turn = -input.x * Math.sign(b.speed || 1) * Math.min(2.3, Math.abs(b.speed) * 0.55, 10.5 / Math.max(1, Math.abs(b.speed))); // наклон не глубже сорока семи градусов
  } else {
    const lift = input.up ? CLIMB : input.down ? -8 : 0;
    b.rise = near(b.rise, lift, dt * (lift ? 9 : 12));
    if (b.rise > 0.5) b.air = true;
    b.speed = near(b.speed, b.air ? m.top * (input.y > 0 ? input.y : input.y * 0.3) : 0, dt * (b.air ? 9 : 20));
    turn = b.air ? -input.x * (1.25 - Math.min(0.5, Math.abs(b.speed) * 0.01)) : 0;
  }
  b.turn = near(b.turn, turn, dt * (kind === 'horse' ? 12 : 6.5));
  b.heading = wrap(b.heading + b.turn * dt);
  b.course = b.heading;
  const k = Math.min(1, dt * 7), lean = kind === 'horse' ? 0.06 * b.turn * Math.min(1, b.speed / 8) : fly ? b.turn * 0.3 : Math.atan(b.speed * b.turn / 9.8);
  b.lean += (lean - b.lean) * k; // влево больше нуля
  b.nod += ((fly ? (b.air ? 0.2 * b.speed / m.top + 0.1 * input.y : 0) : 0) - b.nod) * Math.min(1, dt * 2.5);
  const sin = Math.sin(b.heading), cos = Math.cos(b.heading);
  b.x += sin * b.speed * dt;
  b.z += cos * b.speed * dt;
  let hit = 0;
  const top = fly && b.air ? world.roof(b.x, b.z) : 0, below = fly && b.air && b.y > top + 0.4; // над крышами стен нет
  if (fly && b.air && !below && top > 2 && b.y < top - 1.2) { // в фасад: дальше не пускает
    hit = Math.abs(b.speed);
    [b.x, b.z] = [from.x, from.z];
    b.speed *= -0.25;
  } else if (!fly || !b.air || b.y < 9) {
    for (let pass = 0; pass < 2; pass++) for (const along of fly ? [0] : [m.half, 0, -m.half]) {
      const p = { x: b.x + sin * along, z: b.z + cos * along }, was = { ...p };
      if (!fly || !top) for (const [ox, oz] of [[0, 0], [m.r, 0], [-m.r, 0], [0, m.r], [0, -m.r]]) {
        const out = world.push(p.x + ox, p.z + oz, b.y);
        if (out && out.depth > 0) p.x += out.x * (out.depth + 0.01), p.z += out.z * (out.depth + 0.01);
      }
      for (const o of world.posts) {
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), need = o.r + m.r;
        if (d < need && d > 1e-4) p.x = o.x + dx / d * need, p.z = o.z + dz / d * need;
      }
      for (const c of world.cars) if (Math.abs((c.y ?? 0) - b.y) < 2) offCar(p, c, c.box, m.r);
      const dx = p.x - was.x, dz = p.z - was.z, d = Math.hypot(dx, dz);
      if (d < 1e-4) continue;
      const into = Math.max(0, -(dx * sin + dz * cos) / d * Math.sign(b.speed || 1)); // лоб в лоб останавливает, вскользь почти нет
      hit = Math.max(hit, into * Math.abs(b.speed));
      b.speed *= 1 - 0.9 * into;
      const most = Math.min(1, 0.6 / d);
      b.x += dx * most;
      b.z += dz * most;
    }
  }
  if (!fly && world.sea?.(b.x, b.z)) [b.x, b.z, b.speed] = [from.x, from.z, 0];
  const floor = Math.max(world.floor(b.x, b.z, b.y), fly && b.y > world.roof(b.x, b.z) - 1.2 ? world.roof(b.x, b.z) : -99, fly && world.sea?.(b.x, b.z) ? 2 : -99);
  if (fly && b.air) {
    b.y = Math.min(CEILING, b.y + b.rise * dt);
    if (b.y <= floor) {
      hit = Math.max(hit, -b.rise - 6);
      Object.assign(b, { y: floor, rise: 0, air: Math.abs(b.speed) > 3 });
    }
  } else b.y += (floor - b.y) * Math.min(1, dt * 12);
  return hit;
}

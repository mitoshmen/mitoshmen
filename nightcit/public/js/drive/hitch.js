// Трос: как машина едет на буксире. Без графики, проверяется в Node.
export const ROPE = 4.2, FAST = 13.5; // длина троса; буксир едет до 49 км/ч
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Прицеп на тросе: car = { x, z, heading }, hook — откуда тянут, nose — от середины до носа. Возвращает, на сколько метров проехал */
export function haul(car, hook, nose, rope = ROPE) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading), fx = car.x + sin * nose, fz = car.z + cos * nose, dx = hook.x - fx, dz = hook.z - fz, far = Math.hypot(dx, dz);
  if (far <= rope) return 0;
  const go = far - rope, nx = fx + (dx / far) * go, nz = fz + (dz / far) * go; // куда встал нос
  const rx = car.x - sin * 1.35, rz = car.z - cos * 1.35, want = Math.atan2(nx - rx, nz - rz); // задняя ось катится следом
  const most = 0.004 + go * 0.55; // задом наперёд машину не дёргает, её разворачивает по дуге
  car.heading += Math.max(-most, Math.min(most, wrap(want - car.heading)));
  const was = [car.x, car.z];
  car.x = nx - Math.sin(car.heading) * nose;
  car.z = nz - Math.cos(car.heading) * nose;
  return Math.hypot(car.x - was[0], car.z - was[1]) * (go > 0 ? 1 : 0);
}
/** Точка пути в s метрах от начала, со сдвигом на свою полосу */
export function pointAt(route, s) {
  let i = 0, j = route.at.length - 1;
  while (j - i > 1) { const m = (i + j) >> 1; if (route.at[m] <= s) i = m; else j = m; }
  const dx = route.x[j] - route.x[i], dz = route.z[j] - route.z[i], len = Math.hypot(dx, dz) || 1, k = Math.min(1, Math.max(0, (s - route.at[i]) / len)), side = route.side[i];
  return { x: route.x[i] + dx * k - (dz / len) * side, z: route.z[i] + dz * k + (dx / len) * side, h: Math.atan2(dx, dz) };
}

// Колея и снег на машине. Без графики, проверяется в Node.
// Там, где уже проехали, снег примят: второй раз машина идёт легче, поэтому враскачку можно выбраться
const CELL = 0.5, MOST = 6000;
export function createRuts() {
  const pressed = new Set(), key = (x, z) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
  return {
    press(x, z) {
      const k = key(x, z);
      if (pressed.has(k)) return;
      pressed.add(k);
      if (pressed.size > MOST) pressed.delete(pressed.values().next().value); // самую старую колею замело
    },
    has: (x, z) => pressed.has(key(x, z)),
    // глубина под колёсами: natural — какой там сугроб, wheels — [{ x, z }]
    under(natural, wheels) { return natural * (1 - 0.75 * wheels.filter((w) => pressed.has(key(w.x, w.z))).length / wheels.length); },
    clear: () => pressed.clear(),
  };
}

// снег на кузове: top — на крыше и капоте, low — набитый снизу, 0…1. Живёт, пока машина стоит и ездит, в запись не идёт
const step = (v, to, dt) => v + (to - v) * Math.min(1, Math.max(0, dt));
export function frostOver(coat, dt, { falling = 0, frost = false, speed = 0, deep = 0, wild = false, white = false, covered = false }) {
  const v = Math.abs(speed);
  if (!frost) { // оттепель и лето: всё тает
    coat.top = step(coat.top, 0, dt / 20);
    coat.low = step(coat.low, 0, dt / 15);
    return coat;
  }
  if (falling && !covered) coat.top = step(coat.top, 1, dt * falling / 260);
  if (v > 14) coat.top = step(coat.top, 0.12, dt * (v - 14) / 900); // встречный ветер сдувает
  if (wild && v > 1.5) {
    coat.low = step(coat.low, 0.45 + 0.55 * deep, dt * Math.min(1, v / 8) / 4);
    coat.top = step(coat.top, Math.max(coat.top, 0.35 + 0.3 * deep), dt * Math.min(1, v / 12) / 12); // снежная пыль садится на багажник
  } else if (white && v > 6) coat.low = step(coat.low, Math.max(coat.low, 0.4), dt / 60);
  else if (v > 10) coat.low = step(coat.low, 0.1, dt / 80);
  return coat;
}

// Толкать машину: человек упёрся в бампер. want — куда он идёт (x, z), возвращает 1 — толкает вперёд, −1 — назад, 0 — не толкает
export function shove(car, fit, man, want) {
  const sin = Math.sin(car.heading), cos = Math.cos(car.heading), dx = man.x - car.x, dz = man.z - car.z, along = dx * sin + dz * cos, side = dx * cos - dz * sin, go = Math.hypot(want.x, want.z);
  if (go < 0.4 || Math.abs(side) > fit.x + 0.1) return 0;
  const way = (want.x * sin + want.z * cos) / go;
  if (along < 0 && fit.tail - along < 0.62 && way > 0.75) return 1;
  if (along > 0 && along - fit.nose < 0.62 && way < -0.75) return -1;
  return 0;
}
// как едет машина, которую толкают: застрявшую сперва раскачивают
export function pushed(car, way, dt, { weight = 1, deep = 0 } = {}) {
  car.dug = Math.max(0, (car.dug ?? 0) - dt * 0.28);
  const most = way * (car.dug > 0.05 ? 0.12 : 1.15 - 0.45 * deep) / weight;
  car.speed += (most - car.speed) * Math.min(1, dt * 2.2);
  return car.speed * dt;
}

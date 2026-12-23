// Физика бильярда, общая для сервера и экрана. Стол 2 × 1.
export const R = 0.028, POCKET = 0.065;
export const POCKETS = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]];
const DT = 1 / 240, FRICTION = 0.55, BOUNCE = 0.86;

// Пирамида каждый раз новая: восьмёрка в середине, в нижних углах разные группы, между шарами случайные щели
export function rack(random = Math.random) {
  const pick = (list) => list.splice(Math.floor(random() * list.length), 1)[0];
  const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
  const corners = [pick(solids), pick(stripes)];
  if (random() < 0.5) corners.reverse();
  const rest = [...solids, ...stripes];
  const balls = [{ n: 0, x: 0.5, y: 0.5, in: false }];
  const gap = () => (random() - 0.5) * R * 0.03;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++) {
      const n = row === 2 && i === 1 ? 8 : row === 4 && i === 0 ? corners[0] : row === 4 && i === 4 ? corners[1] : pick(rest);
      balls.push({ n, x: 1.45 + row * R * 1.775 + gap(), y: 0.5 + (i - row / 2) * R * 2.055 + gap(), in: false });
    }
  return balls;
}

// положения по номерам шаров; забитый — null
export const positions = (balls) => balls.reduce((out, b) => ((out[b.n] = b.in ? null : [b.x, b.y]), out), []);

// Возвращает новое положение шаров, забитые по порядку и кадры для показа
// spin: 1 — накат (биток идёт следом), -1 — оттяжка (возвращается), 0 — стоп
export function simulate(start, angle, power, spin = 0) {
  const balls = start.map((b) => ({ ...b, vx: 0, vy: 0 }));
  const cue = balls.find((b) => b.n === 0);
  const v = 0.3 + Math.max(0, Math.min(1, power)) * 2.7;
  cue.vx = Math.cos(angle) * v;
  cue.vy = Math.sin(angle) * v;
  const potted = [], frames = [];
  let first = null; // первый шар, которого коснулся биток
  for (let step = 0; step < 240 * 14; step++) {
    let moving = false;
    for (const b of balls) {
      if (b.in) continue;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < 0.005) {
        b.vx = b.vy = 0;
        continue;
      }
      moving = true;
      const slow = Math.max(0, speed - FRICTION * DT) / speed;
      b.vx *= slow;
      b.vy *= slow;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      if (POCKETS.some(([px, py]) => Math.hypot(b.x - px, b.y - py) < POCKET)) {
        b.in = true;
        b.vx = b.vy = 0;
        potted.push(b.n);
        continue;
      }
      if (b.x < R || b.x > 2 - R) {
        b.x = Math.max(R, Math.min(2 - R, b.x));
        b.vx *= -BOUNCE;
      }
      if (b.y < R || b.y > 1 - R) {
        b.y = Math.max(R, Math.min(1 - R, b.y));
        b.vy *= -BOUNCE;
      }
    }
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.in) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.in) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
        if (dist >= R * 2 || dist === 0) continue;
        const contact = a.n === 0 && first === null;
        if (contact) first = b.n;
        const nx = dx / dist, ny = dy / dist, push = (R * 2 - dist) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const along = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (along <= 0) continue;
        a.vx -= along * nx;
        a.vy -= along * ny;
        b.vx += along * nx;
        b.vy += along * ny;
        if (contact && spin) {
          const k = Math.sign(spin) * 0.42 * along;
          a.vx += Math.cos(angle) * k;
          a.vy += Math.sin(angle) * k;
        }
      }
    }
    if (step % 4 === 0) frames.push(positions(balls));
    if (!moving) break;
  }
  // расталкивание могло вытолкнуть шар за борт
  return { balls: balls.map((b) => ({ n: b.n, x: Math.max(0, Math.min(2, b.x)), y: Math.max(0, Math.min(1, b.y)), in: b.in })), potted, first, frames };
}

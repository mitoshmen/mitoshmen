// Асық ату: сақа летит в строй асыков внутри круга. Поле 1 × 1.4, общий расчёт для сервера и экрана.
export const W = 1, H = 1.4, R = 0.032, SAKA = 0.042;
export const CIRCLE = { x: 0.5, y: 0.45, r: 0.3 };
export const START = { x: 0.5, y: 1.28 };

export const inCircle = (p) => Math.hypot(p.x - CIRCLE.x, p.y - CIRCLE.y) <= CIRCLE.r;

export function setup(random = Math.random) {
  // строй из девяти асыков с небольшим разбросом
  return Array.from({ length: 9 }, (_, i) => ({ x: CIRCLE.x + (i - 4) * R * 2.05 + (random() - 0.5) * 0.008, y: CIRCLE.y + (random() - 0.5) * 0.05 }));
}

// angle — направление, power 0..1; возвращает кадры [сақа, асык0, ...] и какие выбиты
export function simulate(asyks, angle, power) {
  const speed = 0.7 + power * 2.3;
  const bodies = [{ x: START.x, y: START.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: SAKA, m: 2 },
    ...asyks.map((a) => (a ? { x: a.x, y: a.y, vx: 0, vy: 0, r: R, m: 1 } : null))];
  const frames = [];
  const dt = 1 / 240;
  for (let step = 0; step < 240 * 6; step++) {
    let moving = false;
    for (const b of bodies) {
      if (!b) continue;
      const v = Math.hypot(b.vx, b.vy);
      if (v < 0.02) { b.vx = b.vy = 0; continue; }
      moving = true;
      const k = Math.max(0, v - 1.35 * dt) / v; // трение о землю
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < b.r || b.x > W - b.r) { b.vx *= -0.6; b.x = Math.max(b.r, Math.min(W - b.r, b.x)); }
      if (b.y < b.r || b.y > H - b.r) { b.vy *= -0.6; b.y = Math.max(b.r, Math.min(H - b.r, b.y)); }
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (!a || !b) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), gap = a.r + b.r - d;
        if (gap <= 0 || !d) continue;
        const nx = dx / d, ny = dy / d;
        a.x -= (nx * gap) / 2; a.y -= (ny * gap) / 2;
        b.x += (nx * gap) / 2; b.y += (ny * gap) / 2;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const impulse = (1.85 * rel) / (1 / a.m + 1 / b.m);
        a.vx -= (impulse * nx) / a.m; a.vy -= (impulse * ny) / a.m;
        b.vx += (impulse * nx) / b.m; b.vy += (impulse * ny) / b.m;
      }
    if (step % 4 === 0 || !moving) frames.push(bodies.map((b) => b && [b.x, b.y]));
    if (!moving) break;
  }
  const after = bodies.slice(1).map((b) => (b && inCircle(b) ? { x: b.x, y: b.y } : null));
  const out = asyks.map((a, i) => (a && !after[i] ? i : null)).filter((i) => i !== null);
  return { frames, after, out };
}

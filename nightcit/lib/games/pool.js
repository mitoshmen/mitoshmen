// Восьмёрка: 1–7 сплошные, 9–15 полосатые, восьмой шар забивают последним. Можно играть и одному.
import { POCKETS, R, rack, simulate } from '../../public/js/games/pool-physics.js';

export const min = 1, max = 2;
const groupOf = (n) => (n >= 1 && n <= 7 ? 'solid' : n >= 9 ? 'stripe' : null);

export function init(players) {
  return { balls: rack(), groups: [null, null], players, turn: 0, shot: null, foul: false, winner: null };
}

const cleared = (s, group) => group !== null && s.balls.every((b) => b.in || groupOf(b.n) !== group);

export function act(s, seat, { angle, power, spin = 0 }) {
  if (s.winner !== null || seat !== s.turn || !Number.isFinite(angle) || !Number.isFinite(power) || ![-1, 0, 1].includes(spin)) return false;
  const from = s.balls.map((b) => ({ ...b }));
  const own = s.groups[seat];
  const mayPotEight = cleared(s, own);
  const { balls, potted } = simulate(from, angle, power, spin);
  s.balls = balls;
  s.shot = { id: (s.shot?.id ?? 0) + 1, from, angle, power, spin };
  s.foul = potted.includes(0);
  if (s.foul) Object.assign(balls[0], { in: false, x: 0.5, y: freeSpot(balls) });
  const other = s.players > 1 ? 1 - seat : seat;
  if (potted.includes(8)) {
    s.winner = mayPotEight && !s.foul ? seat : s.players > 1 ? other : -1;
    return true;
  }
  const scored = potted.filter((n) => n !== 0);
  if (!own && scored.length && !s.foul && s.players > 1) {
    s.groups[seat] = groupOf(scored[0]);
    s.groups[other] = s.groups[seat] === 'solid' ? 'stripe' : 'solid';
  }
  const keep = !s.foul && scored.some((n) => !s.groups[seat] || groupOf(n) === s.groups[seat]);
  if (!keep) s.turn = other;
  return true;
}

function freeSpot(balls) {
  for (let i = 0; i < 40; i++) {
    const y = 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * R;
    if (balls.every((b, k) => k === 0 || b.in || Math.hypot(b.x - 0.5, b.y - y) > R * 2)) return y;
  }
  return 0.5;
}

export const view = (s) => s;

// Бот целит «шаром-призраком»: в точку, где биток должен коснуться шара, чтобы тот пошёл в лузу
export function bot(s, seat) {
  const cue = s.balls[0];
  const own = s.groups[seat];
  let targets = s.balls.filter((b) => !b.in && b.n !== 0 && b.n !== 8 && (!own || groupOf(b.n) === own));
  if (!targets.length) targets = s.balls.filter((b) => !b.in && b.n === 8);
  let best = null;
  for (const b of targets)
    for (const [px, py] of POCKETS) {
      const d = Math.hypot(px - b.x, py - b.y);
      const gx = b.x - ((px - b.x) / d) * R * 2, gy = b.y - ((py - b.y) / d) * R * 2;
      const reach = Math.hypot(gx - cue.x, gy - cue.y);
      const cut = ((gx - cue.x) * (px - b.x) + (gy - cue.y) * (py - b.y)) / (reach * d || 1); // 1 — прямой удар
      const value = cut - d * 0.2 - reach * 0.1;
      if (!best || value > best.value) best = { value, angle: Math.atan2(gy - cue.y, gx - cue.x), dist: d + reach };
    }
  return { angle: best.angle + (Math.random() - 0.5) * 0.04, power: Math.min(1, 0.25 + best.dist * 0.25) };
}

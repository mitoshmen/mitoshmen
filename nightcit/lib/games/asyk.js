// Асық ату: выбивайте асыки из круга. Выбил — бросаешь ещё раз.
import { setup, simulate } from '../../public/js/games/asyk-physics.js';

export const min = 2, max = 4;

export function init(n) {
  return { asyks: setup(), scores: Array(n).fill(0), turn: 0, shot: null, shots: 0, winner: null };
}

export function act(s, seat, { angle, power }) {
  if (s.winner !== null || seat !== s.turn || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
  const p = Math.max(0, Math.min(1, power));
  const from = s.asyks;
  const { after, out } = simulate(from, angle, p);
  s.shot = { id: ++s.shots, from, angle, power: p, by: seat, out: out.length };
  s.asyks = after;
  s.scores[seat] += out.length;
  if (after.every((a) => !a) || s.shots >= 40) {
    const top = Math.max(...s.scores);
    s.winner = s.scores.filter((x) => x === top).length > 1 ? -1 : s.scores.indexOf(top);
  } else if (!out.length) s.turn = (seat + 1) % s.scores.length;
  return true;
}

export const view = (s) => s;

export function bot(s) {
  const left = s.asyks.filter(Boolean);
  const target = left[Math.floor(Math.random() * left.length)];
  return { angle: Math.atan2(target.y - 1.28, target.x - 0.5) + (Math.random() - 0.5) * 0.07, power: 0.45 + Math.random() * 0.4 };
}

// Тоғызқұмалақ: по 9 лунок и 9 камней в каждой. Побеждает набравший больше 81.
export const min = 2, max = 2;

export function init() {
  return { holes: [Array(9).fill(9), Array(9).fill(9)], kazan: [0, 0], tuz: [null, null], turn: 0, last: null, winner: null };
}

export function act(s, seat, { hole }) {
  if (s.winner !== null || seat !== s.turn || !Number.isInteger(hole) || !(s.holes[seat][hole] > 0)) return false;
  let count = s.holes[seat][hole];
  let pos = seat * 9 + hole; // 0..17 по кругу
  s.holes[seat][hole] = 0;
  // из нескольких камней первый остаётся в своей лунке, один камень уходит в следующую
  if (count > 1) pos -= 1;
  let side = 0, i = 0, caught = false;
  for (let k = 0; k < count; k++) {
    pos = (pos + 1) % 18;
    side = Math.floor(pos / 9);
    i = pos % 9;
    const owner = 1 - side; // чужой тұздық лежит на этой стороне
    caught = s.tuz[owner] === i;
    if (caught) s.kazan[owner]++;
    else s.holes[side][i]++;
  }
  const other = 1 - seat;
  if (side === other && !caught) {
    const n = s.holes[other][i];
    const free = s.tuz[seat] === null && i !== 8 && s.tuz[other] !== i;
    if (n % 2 === 0) {
      s.kazan[seat] += n;
      s.holes[other][i] = 0;
    } else if (n === 3 && free) {
      s.tuz[seat] = i;
      s.kazan[seat] += 3;
      s.holes[other][i] = 0;
    }
  }
  s.last = { side, i };
  s.turn = other;
  // ходить нечем: камни соперника уходят в его казан
  if (s.holes[other].every((n) => !n)) {
    s.kazan[seat] += s.holes[seat].reduce((a, b) => a + b, 0);
    s.holes[seat].fill(0);
  }
  const [a, b] = s.kazan;
  if (a > 81 || b > 81) s.winner = a > b ? 0 : 1;
  else if (a + b === 162) s.winner = -1; // ничья
  return true;
}

export const view = (s) => s;

export function bot(s, seat) {
  let best = null, score = -Infinity;
  for (let hole = 0; hole < 9; hole++) {
    const copy = structuredClone(s);
    if (!act(copy, seat, { hole })) continue;
    const value = copy.kazan[seat] - copy.kazan[1 - seat] + Math.random();
    if (value > score) [best, score] = [hole, value];
  }
  return { hole: best };
}

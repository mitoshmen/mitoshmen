// Домино: кладём кость к любому концу; нет подходящей — берём из базара.
export const min = 2, max = 4;

export function init(n) {
  const set = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push([a, b]);
  for (let i = set.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [set[i], set[j]] = [set[j], set[i]];
  }
  const hands = Array.from({ length: n }, () => set.splice(0, 7));
  // начинает старший дубль
  let turn = 0, high = -1;
  hands.forEach((h, i) => h.forEach(([a, b]) => a === b && a > high && ([high, turn] = [a, i])));
  return { hands, boneyard: set, line: [], turn, passes: 0, winner: null };
}

const ends = (s) => (s.line.length ? [s.line[0][0], s.line.at(-1)[1]] : null);
export const sides = (s, [a, b]) => {
  const e = ends(s);
  if (!e) return ['right'];
  return ['left', 'right'].filter((_, i) => a === e[i] || b === e[i]);
};
const pips = (hand) => hand.reduce((sum, [a, b]) => sum + a + b, 0);

export function act(s, seat, a) {
  if (s.winner !== null || seat !== s.turn) return false;
  const hand = s.hands[seat];
  const stuck = !hand.some((t) => sides(s, t).length);
  if (a.draw) {
    if (!stuck || !s.boneyard.length) return false;
    hand.push(s.boneyard.pop());
    return true;
  }
  if (a.pass) {
    if (!stuck || s.boneyard.length) return false;
    s.turn = (seat + 1) % s.hands.length;
    if (++s.passes >= s.hands.length) {
      // «рыба»: выигрывает меньшая сумма очков на руках
      const sums = s.hands.map(pips), low = Math.min(...sums);
      s.winner = sums.filter((x) => x === low).length > 1 ? -1 : sums.indexOf(low);
    }
    return true;
  }
  const tile = Number.isInteger(a.play) ? hand[a.play] : null;
  if (!tile) return false;
  const can = sides(s, tile);
  const side = can.includes(a.side) ? a.side : can[0];
  if (!side) return false;
  const e = ends(s);
  let [x, y] = tile;
  if (e && (side === 'left' ? y !== e[0] : x !== e[1])) [x, y] = [y, x];
  if (side === 'left') s.line.unshift([x, y]);
  else s.line.push([x, y]);
  hand.splice(a.play, 1);
  s.passes = 0;
  if (!hand.length) s.winner = seat;
  else s.turn = (seat + 1) % s.hands.length;
  return true;
}

export const view = (s, seat) => ({
  hand: s.hands[seat] ?? [], counts: s.hands.map((h) => h.length),
  line: s.line, boneyard: s.boneyard.length, turn: s.turn, winner: s.winner,
});

export function bot(s, seat) {
  const hand = s.hands[seat];
  const best = hand.map((t, i) => [t, i]).filter(([t]) => sides(s, t).length).sort((a, b) => b[0][0] + b[0][1] - a[0][0] - a[0][1])[0];
  if (best) return { play: best[1] };
  return s.boneyard.length ? { draw: true } : { pass: true };
}

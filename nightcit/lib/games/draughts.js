// Русские шашки. Клетка = ряд*8 + столбец, ряд 0 внизу у первого игрока. 'w','W' — белые, 'b','B' — чёрные.
export const min = 2, max = 2;
const DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const owner = (p) => (p ? (p.toLowerCase() === 'w' ? 0 : 1) : null);
const king = (p) => p === 'W' || p === 'B';

export function init() {
  const board = Array(64).fill('');
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) if ((r + c) % 2 === 0) board[r * 8 + c] = r < 3 ? 'w' : r > 4 ? 'b' : '';
  return { board, turn: 0, chain: null, taken: [], quiet: 0, last: null, winner: null };
}

// взятия шашки с клетки from; уже побитые (taken) снимаются только после всего хода
function captures(s, from) {
  const p = s.board[from], me = owner(p), out = [];
  const r = from >> 3, c = from % 8;
  for (const [dr, dc] of DIRS) {
    let k = 1;
    if (king(p)) while (on(r + dr * k, c + dc * k) && !s.board[(r + dr * k) * 8 + c + dc * k]) k++;
    const er = r + dr * k, ec = c + dc * k, enemy = er * 8 + ec;
    if (!on(er, ec) || owner(s.board[enemy]) !== 1 - me || s.taken.includes(enemy)) continue;
    for (let n = 1; on(er + dr * n, ec + dc * n) && !s.board[(er + dr * n) * 8 + ec + dc * n]; n++) {
      out.push({ from, to: (er + dr * n) * 8 + ec + dc * n, cap: enemy });
      if (!king(p)) break;
    }
  }
  return out;
}

function quietMoves(s, from) {
  const p = s.board[from], out = [];
  const r = from >> 3, c = from % 8, forward = owner(p) === 0 ? 1 : -1;
  for (const [dr, dc] of DIRS) {
    if (!king(p) && dr !== forward) continue;
    for (let k = 1; on(r + dr * k, c + dc * k) && !s.board[(r + dr * k) * 8 + c + dc * k]; k++) {
      out.push({ from, to: (r + dr * k) * 8 + c + dc * k });
      if (!king(p)) break;
    }
  }
  return out;
}

export function moves(s) {
  if (s.chain !== null) return captures(s, s.chain);
  const mine = s.board.map((p, i) => (owner(p) === s.turn ? i : null)).filter((i) => i !== null);
  const hits = mine.flatMap((i) => captures(s, i));
  return hits.length ? hits : mine.flatMap((i) => quietMoves(s, i)); // бить обязательно
}

export function act(s, seat, { from, to }) {
  if (s.winner !== null || seat !== s.turn) return false;
  const move = moves(s).find((m) => m.from === from && m.to === to);
  if (!move) return false;
  let p = s.board[from];
  const wasKing = king(p);
  s.board[from] = '';
  if (p === 'w' && to >> 3 === 7) p = 'W';
  if (p === 'b' && to >> 3 === 0) p = 'B';
  s.board[to] = p;
  s.last = { from, to };
  if (move.cap !== undefined) {
    s.taken.push(move.cap);
    if (captures(s, to).length) {
      s.chain = to;
      return true;
    }
    for (const i of s.taken) s.board[i] = '';
    s.taken = [];
  }
  s.chain = null;
  s.quiet = move.cap === undefined && wasKing ? s.quiet + 1 : 0;
  s.turn = 1 - seat;
  if (!moves(s).length) s.winner = seat;
  else if (s.quiet >= 30) s.winner = -1;
  return true;
}

export const view = (s) => ({ ...s, moves: s.winner === null ? moves(s) : [] });

export function bot(s, seat) {
  const value = (b) => b.board.reduce((sum, p, i) => sum + (p && !b.taken.includes(i) ? (owner(p) === seat ? 1 : -1) * (king(p) ? 3 : 1) : 0), 0);
  let best = null, score = -Infinity;
  for (const m of moves(s)) {
    const copy = structuredClone(s);
    act(copy, seat, m);
    let v = value(copy) + Math.random() * 0.5;
    if (copy.turn !== seat && copy.winner === null && moves(copy).some((x) => x.cap !== undefined)) v -= 1; // не подставляться
    if (copy.winner === seat) v += 100;
    if (v > score) [best, score] = [m, v];
  }
  return { from: best.from, to: best.to };
}

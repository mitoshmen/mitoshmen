// Шахматы по полным правилам. Клетка = ряд*8 + столбец, ряд 0 — сторона белых. Белые — заглавные буквы.
export const min = 2, max = 2;
const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const owner = (p) => (p ? (p === p.toUpperCase() ? 0 : 1) : null);
const LINES = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
LINES.q = [...LINES.b, ...LINES.r];
const KNIGHT = [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];

export function init() {
  const back = 'rnbqkbnr';
  const board = [...back.toUpperCase(), ...'PPPPPPPP', ...Array(32).fill(''), ...'pppppppp', ...back];
  return { board, turn: 0, castle: ['KQ', 'kq'], ep: null, half: 0, plies: 0, last: null, check: false, winner: null, reason: '' };
}

function attacked(board, sq, by) {
  const r = sq >> 3, c = sq % 8;
  const is = (rr, cc, kinds) => on(rr, cc) && owner(board[rr * 8 + cc]) === by && kinds.includes(board[rr * 8 + cc].toLowerCase());
  const pawnRow = r + (by === 0 ? -1 : 1);
  if (is(pawnRow, c - 1, 'p') || is(pawnRow, c + 1, 'p')) return true;
  if (KNIGHT.some(([dr, dc]) => is(r + dr, c + dc, 'n'))) return true;
  if (LINES.q.some(([dr, dc]) => is(r + dr, c + dc, 'k'))) return true;
  for (const [kinds, dirs] of [['bq', LINES.b], ['rq', LINES.r]])
    for (const [dr, dc] of dirs) {
      let k = 1;
      while (on(r + dr * k, c + dc * k) && !board[(r + dr * k) * 8 + c + dc * k]) k++;
      if (is(r + dr * k, c + dc * k, kinds)) return true;
    }
  return false;
}

function pseudo(s) {
  const out = [], me = s.turn;
  s.board.forEach((p, from) => {
    if (owner(p) !== me) return;
    const r = from >> 3, c = from % 8, kind = p.toLowerCase();
    const add = (rr, cc, extra) => {
      if (!on(rr, cc) || owner(s.board[rr * 8 + cc]) === me) return false;
      out.push({ from, to: rr * 8 + cc, ...extra });
      return !s.board[rr * 8 + cc];
    };
    if (kind === 'p') {
      const d = me === 0 ? 1 : -1;
      if (!s.board[(r + d) * 8 + c]) {
        add(r + d, c);
        if (r === (me === 0 ? 1 : 6) && !s.board[(r + 2 * d) * 8 + c]) add(r + 2 * d, c, { double: true });
      }
      for (const dc of [-1, 1]) {
        if (!on(r + d, c + dc)) continue;
        const to = (r + d) * 8 + c + dc;
        if (owner(s.board[to]) === 1 - me) add(r + d, c + dc);
        else if (to === s.ep) add(r + d, c + dc, { enPassant: true });
      }
    } else if (kind === 'n') KNIGHT.forEach(([dr, dc]) => add(r + dr, c + dc));
    else if (kind === 'k') {
      LINES.q.forEach(([dr, dc]) => add(r + dr, c + dc));
      const home = me === 0 ? 4 : 60;
      if (from !== home || attacked(s.board, home, 1 - me)) return;
      const rights = s.castle[me].toUpperCase(), rook = me === 0 ? 'R' : 'r';
      const clear = (...cells) => cells.every((i) => !s.board[i]);
      if (rights.includes('K') && s.board[home + 3] === rook && clear(home + 1, home + 2) && !attacked(s.board, home + 1, 1 - me)) out.push({ from, to: home + 2, castle: [home + 3, home + 1] });
      if (rights.includes('Q') && s.board[home - 4] === rook && clear(home - 1, home - 2, home - 3) && !attacked(s.board, home - 1, 1 - me)) out.push({ from, to: home - 2, castle: [home - 4, home - 1] });
    } else {
      for (const [dr, dc] of LINES[kind]) for (let k = 1; add(r + dr * k, c + dc * k); k++);
    }
  });
  return out;
}

function apply(s, m, promote = 'q') {
  const p = s.board[m.from], me = s.turn, captured = s.board[m.to] || (m.enPassant ? 'p' : '');
  s.board[m.from] = '';
  const last = p.toLowerCase() === 'p' && (m.to >> 3 === 7 || m.to >> 3 === 0);
  s.board[m.to] = last ? (me === 0 ? promote.toUpperCase() : promote) : p;
  if (m.enPassant) s.board[m.to + (me === 0 ? -8 : 8)] = '';
  if (m.castle) {
    s.board[m.castle[1]] = s.board[m.castle[0]];
    s.board[m.castle[0]] = '';
  }
  // права на рокировку пропадают после хода короля или ладьи и взятия ладьи
  if (p.toLowerCase() === 'k') s.castle[me] = '';
  for (const [sq, side, mark] of [[0, 0, 'Q'], [7, 0, 'K'], [56, 1, 'q'], [63, 1, 'k']])
    if (m.from === sq || m.to === sq) s.castle[side] = s.castle[side].replace(mark, '');
  s.ep = m.double ? (m.from + m.to) / 2 : null;
  s.half = captured || p.toLowerCase() === 'p' ? 0 : s.half + 1;
  s.plies++;
  s.turn = 1 - me;
}

const kingSquare = (s, side) => s.board.indexOf(side === 0 ? 'K' : 'k');

export function moves(s) {
  return pseudo(s).filter((m) => {
    const copy = { ...s, board: [...s.board], castle: [...s.castle] };
    apply(copy, m);
    return !attacked(copy.board, kingSquare(copy, s.turn), copy.turn);
  });
}

export function act(s, seat, a) {
  if (s.winner !== null || seat !== s.turn) return false;
  const move = moves(s).find((m) => m.from === a.from && m.to === a.to);
  if (!move || (a.promote !== undefined && !['q', 'r', 'b', 'n'].includes(a.promote))) return false;
  apply(s, move, a.promote);
  s.last = { from: a.from, to: a.to };
  s.check = attacked(s.board, kingSquare(s, s.turn), seat);
  const rest = s.board.filter(Boolean).map((p) => p.toLowerCase()).filter((p) => p !== 'k');
  if (!moves(s).length) [s.winner, s.reason] = s.check ? [seat, 'Мат'] : [-1, 'Пат'];
  else if (!rest.length || (rest.length === 1 && 'bn'.includes(rest[0]))) [s.winner, s.reason] = [-1, 'Мало фигур для мата'];
  else if (s.half >= 100) [s.winner, s.reason] = [-1, 'Правило 50 ходов'];
  else if (s.plies >= 500) [s.winner, s.reason] = [-1, 'Слишком долгая партия'];
  return true;
}

export const view = (s) => ({ ...s, moves: s.winner === null ? moves(s).map(({ from, to }) => ({ from, to })) : [] });

const VALUE = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };
export function bot(s, seat) {
  const material = (b) => b.reduce((sum, p) => sum + (p ? (owner(p) === seat ? 1 : -1) * VALUE[p.toLowerCase()] : 0), 0);
  let best = null, score = -Infinity;
  for (const m of moves(s)) {
    const copy = { ...s, board: [...s.board], castle: [...s.castle] };
    apply(copy, m);
    // соперник ответит самым выгодным взятием
    const replies = moves(copy);
    let v = material(copy.board) + Math.random() * 0.3;
    if (!replies.length) v = attacked(copy.board, kingSquare(copy, copy.turn), seat) ? 1000 : -50;
    else {
      v -= Math.max(0, ...replies.map((r) => (copy.board[r.to] ? VALUE[copy.board[r.to].toLowerCase()] - (attacked(copy.board, r.to, seat) ? VALUE[copy.board[r.from].toLowerCase()] : 0) : 0)));
      if (attacked(copy.board, kingSquare(copy, copy.turn), seat)) v += 0.4;
    }
    const r = m.to >> 3, c = m.to % 8;
    v += (3.5 - Math.abs(c - 3.5)) * 0.03 + (3.5 - Math.abs(r - 3.5)) * 0.03; // к центру
    if (v > score) [best, score] = [m, v];
  }
  return { from: best.from, to: best.to };
}

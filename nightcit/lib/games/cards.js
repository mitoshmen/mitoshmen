// «Бір!»: сбрось все карты первым. Цвета r/y/g/b, особые: пропуск, разворот, +2, смена цвета, +4.
export const min = 2, max = 4;
const COLORS = ['r', 'y', 'g', 'b'];

function deck() {
  const all = [];
  for (const c of COLORS)
    for (const v of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2'])
      for (let i = 0; i < (v === '0' ? 1 : 2); i++) all.push({ c, v });
  for (let i = 0; i < 4; i++) all.push({ c: 'w', v: 'wild' }, { c: 'w', v: '+4' });
  return all;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function take(s, seat, n) {
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) s.deck = shuffle(s.pile.splice(0));
    if (s.deck.length) s.hands[seat].push(s.deck.pop());
  }
}

export function init(n) {
  const d = shuffle(deck());
  const hands = Array.from({ length: n }, () => d.splice(0, 7));
  const first = d.findIndex((card) => /^\d$/.test(card.v));
  const [top] = d.splice(first, 1);
  return { hands, deck: d, pile: [], top, color: top.c, turn: 0, dir: 1, drawn: false, winner: null };
}

export const playable = (s, card) => card.c === 'w' || card.c === s.color || card.v === s.top.v;

const next = (s, from, steps = 1) => (((from + s.dir * steps) % s.hands.length) + s.hands.length) % s.hands.length;
function pass(s, steps = 1) {
  s.turn = next(s, s.turn, steps);
  s.drawn = false;
}

export function act(s, seat, a) {
  if (s.winner !== null || seat !== s.turn) return false;
  if (a.draw) {
    if (s.drawn) return false;
    take(s, seat, 1);
    s.drawn = true;
    const card = s.hands[seat].at(-1);
    if (!card || !playable(s, card)) pass(s);
    return true;
  }
  if (a.pass) {
    if (!s.drawn) return false;
    pass(s);
    return true;
  }
  const hand = s.hands[seat];
  const card = Number.isInteger(a.play) ? hand[a.play] : null;
  if (!card || !playable(s, card) || (card.c === 'w' && !COLORS.includes(a.color))) return false;
  hand.splice(a.play, 1);
  s.pile.push(s.top);
  s.top = card;
  s.color = card.c === 'w' ? a.color : card.c;
  if (card.v === 'rev') s.dir *= -1;
  const penalty = card.v === '+2' ? 2 : card.v === '+4' ? 4 : 0;
  if (penalty) take(s, next(s, s.turn), penalty);
  if (!hand.length) s.winner = seat;
  else pass(s, penalty || card.v === 'skip' || (card.v === 'rev' && s.hands.length === 2) ? 2 : 1);
  return true;
}

export function view(s, seat) {
  return {
    hand: s.hands[seat] ?? [],
    counts: s.hands.map((h) => h.length),
    top: s.top, color: s.color, turn: s.turn, dir: s.dir, drawn: s.drawn, winner: s.winner,
  };
}

export function bot(s, seat) {
  const hand = s.hands[seat];
  // сначала цветные карты, смену цвета бережём
  let i = hand.findIndex((c) => c.c !== 'w' && playable(s, c));
  if (i < 0) i = hand.findIndex((c) => playable(s, c));
  if (i < 0) return s.drawn ? { pass: true } : { draw: true };
  const count = (color) => hand.filter((c) => c.c === color).length;
  return { play: i, color: [...COLORS].sort((a, b) => count(b) - count(a))[0] };
}

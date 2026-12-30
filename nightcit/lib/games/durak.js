// Подкидной дурак, 36 карт. s.turn — тот, от кого сейчас ждут действия.
export const min = 2, max = 4;
export const SUITS = ['♠', '♣', '♦', '♥'];
export const RANKS = ['6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function init(n) {
  const deck = shuffle(SUITS.flatMap((_, s) => RANKS.map((_, r) => ({ s, r }))));
  const hands = Array.from({ length: n }, () => deck.splice(0, 6));
  const bottom = deck[0] ?? hands[n - 1].at(-1); // козырь лежит под колодой
  const trump = bottom.s;
  // первым ходит обладатель младшего козыря
  let attacker = 0, low = Infinity;
  hands.forEach((h, i) => h.forEach((c) => c.s === trump && c.r < low && ([low, attacker] = [c.r, i])));
  const s = { hands, deck, trump, bottom, pairs: [], attacker, defender: 0, turn: attacker, taking: false, passed: [], discarded: 0, winner: null, loser: null };
  s.defender = after(s, attacker);
  return s;
}

// следующий по кругу, у кого ещё есть карты
function after(s, from) {
  for (let k = 1; k <= s.hands.length; k++) {
    const i = (from + k) % s.hands.length;
    if (s.hands[i].length || s.deck.length) return i;
  }
  return from;
}

export const beats = (s, a, d) => (d.s === a.s ? d.r > a.r : d.s === s.trump && a.s !== s.trump);
const ranksOnTable = (s) => new Set(s.pairs.flatMap((p) => [p.a.r, p.d?.r]).filter((r) => r !== undefined));
const open = (s) => s.pairs.filter((p) => !p.d).length;
const canThrow = (s) => s.pairs.length === 0 || (s.pairs.length < 6 && open(s) < s.hands[s.defender].length);
export const throwable = (s, card) => canThrow(s) && (!s.pairs.length || ranksOnTable(s).has(card.r));

// кто может подкидывать: сначала заходивший, потом остальные по кругу
function nextThrower(s) {
  for (let k = 0; k < s.hands.length; k++) {
    const i = (s.attacker + k) % s.hands.length;
    if (i !== s.defender && !s.passed.includes(i) && s.hands[i].some((c) => throwable(s, c))) return i;
  }
  return null;
}

function finishRound(s, took) {
  const cards = s.pairs.flatMap((p) => [p.a, p.d].filter(Boolean));
  if (took) s.hands[s.defender].push(...cards);
  else s.discarded += cards.length;
  s.pairs = [];
  // добор по кругу от заходившего, отбивавшийся берёт последним
  const order = s.hands.map((_, k) => (s.attacker + k) % s.hands.length).filter((i) => i !== s.defender);
  for (const i of [...order, s.defender]) while (s.hands[i].length < 6 && s.deck.length) s.hands[i].push(s.deck.pop());
  s.taking = false;
  s.passed = [];
  const left = s.hands.map((h, i) => (h.length ? i : null)).filter((i) => i !== null);
  if (!s.deck.length && left.length <= 1) {
    s.loser = left[0] ?? null;
    // победитель для экрана: не дурак; при пустых руках у всех — ничья
    s.winner = s.loser === null ? -1 : (s.loser + 1) % s.hands.length;
    return;
  }
  s.attacker = took ? after(s, s.defender) : s.hands[s.defender].length ? s.defender : after(s, s.defender);
  s.defender = after(s, s.attacker);
  s.turn = s.attacker;
}

function proceed(s) {
  const t = nextThrower(s);
  if (t !== null) s.turn = t;
  else finishRound(s, s.taking);
}

export function act(s, seat, a) {
  if (s.winner !== null || seat !== s.turn) return false;
  const hand = s.hands[seat];
  if (a.take) {
    if (seat !== s.defender || !open(s)) return false;
    s.taking = true;
    s.passed = [];
    proceed(s);
    return true;
  }
  if (a.done) {
    if (seat === s.defender || !s.pairs.length) return false;
    s.passed.push(seat);
    proceed(s);
    return true;
  }
  const card = Number.isInteger(a.play) ? hand[a.play] : null;
  if (!card) return false;
  if (seat === s.defender) {
    const pair = s.pairs.find((p) => !p.d && beats(s, p.a, card));
    if (s.taking || !pair) return false;
    pair.d = card;
    hand.splice(a.play, 1);
    if (open(s)) return true;
    s.passed = [];
    if (!hand.length) finishRound(s, false);
    else proceed(s);
    return true;
  }
  if (!throwable(s, card)) return false;
  s.pairs.push({ a: card });
  hand.splice(a.play, 1);
  s.passed = [];
  // защитнику дают ответить; если он уже берёт — можно докидывать дальше
  if (s.taking) proceed(s);
  else s.turn = s.defender;
  return true;
}

export function view(s, seat) {
  return {
    hand: s.hands[seat] ?? [],
    counts: s.hands.map((h) => h.length),
    pairs: s.pairs, trump: s.trump, bottom: s.bottom, deck: s.deck.length,
    attacker: s.attacker, defender: s.defender, turn: s.turn, taking: s.taking, winner: s.winner, loser: s.loser,
  };
}

export function bot(s, seat) {
  const hand = s.hands[seat];
  const cost = (c) => c.r + (c.s === s.trump ? 20 : 0);
  const pick = (fits) => {
    const list = hand.map((c, i) => [c, i]).filter(([c]) => fits(c)).sort((a, b) => cost(a[0]) - cost(b[0]));
    // без колоды всегда одинаковый выбор может гонять одни и те же карты по кругу без конца
    return !s.deck.length && Math.random() < 0.1 ? list[Math.floor(Math.random() * list.length)] : list[0];
  };
  if (seat === s.defender) {
    const target = s.pairs.find((p) => !p.d);
    const found = pick((c) => beats(s, target.a, c));
    return found ? { play: found[1] } : { take: true };
  }
  // козыри и крупные карты не подкидывает, пока есть колода
  const found = pick((c) => throwable(s, c) && (!s.pairs.length || !s.deck.length || cost(c) < 6));
  return found ? { play: found[1] } : { done: true };
}

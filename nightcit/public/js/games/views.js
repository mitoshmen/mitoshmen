// Экраны дурака, шахмат, шашек, домино и асыка. Правила проверяет сервер, здесь только показ и ввод.
import { CIRCLE, H, R, SAKA, START, W, inCircle, setup, simulate } from './asyk-physics.js';

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
const button = (text, onclick, cls) => Object.assign(el('button', cls, text), { type: 'button', onclick });
const image = (name, alt) => Object.assign(el('img'), { src: `img/games/${name}.png`, alt, draggable: false });
const row = (...kids) => {
  const r = el('div', 'row');
  r.append(...kids);
  return r;
};
const chips = (m, s, info) => row(...m.seats.map((p, i) => el('span', i === s.turn ? 'chip on' : 'chip', `${i === m.seat ? 'Вы' : p.name} · ${info(i)}`)));

// ---------- дурак ----------
const SUIT = ['♠', '♣', '♦', '♥'], RANK = ['6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
function playing(c, onclick) {
  const b = button('', onclick, c.s > 1 ? 'pc red' : 'pc');
  b.append(el('b', '', RANK[c.r]), el('i', '', SUIT[c.s]), el('u', '', SUIT[c.s]));
  b.ariaLabel = `${RANK[c.r]} ${SUIT[c.s]}`;
  return b;
}

function durakView({ m, s, mine, act }) {
  const role = (i) => (i === s.defender ? '🛡' : i === s.attacker ? '⚔' : '');
  const stock = el('div', 'stock');
  if (s.deck > 1) stock.append(el('span', 'back'));
  if (s.deck > 0) {
    const t = playing(s.bottom);
    t.disabled = true;
    t.classList.add('trump');
    stock.append(t);
  }
  stock.append(el('p', '', `Козырь ${SUIT[s.trump]} · в колоде ${s.deck}`));
  const cloth = el('div', 'felt');
  for (const p of s.pairs) {
    const pair = el('div', 'pair');
    pair.append(playing(p.a));
    if (p.d) pair.append(playing(p.d));
    cloth.append(pair);
  }
  if (!s.pairs.length) cloth.append(el('p', '', mine ? 'Ваш заход: выберите карту' : 'Ждём заход'));
  const defending = mine && m.seat === s.defender;
  const ranks = new Set(s.pairs.flatMap((p) => [p.a.r, p.d?.r]));
  const open = s.pairs.find((p) => !p.d);
  const fits = (c) => {
    if (!mine) return false;
    if (!defending) return !s.pairs.length || ranks.has(c.r);
    return !!open && (c.s === open.a.s ? c.r > open.a.r : c.s === s.trump);
  };
  const hand = el('div', 'hand');
  s.hand
    .map((c, i) => [c, i])
    .sort(([a], [b]) => (a.s === s.trump) - (b.s === s.trump) || a.s - b.s || a.r - b.r)
    .forEach(([c, i]) => {
      const b = playing(c, () => act({ play: i }));
      b.disabled = !fits(c);
      hand.append(b);
    });
  const controls = row();
  if (defending) controls.append(button('Беру', () => act({ take: true }), 'main'));
  else if (mine && s.pairs.length) controls.append(button(s.taking ? 'Пусть берёт' : 'Бито', () => act({ done: true }), 'main'));
  const note = s.taking ? el('p', 'seats', `${m.seats[s.defender].name} берёт — можно подкинуть`) : defending ? el('p', 'seats', 'Отбивайтесь старшей той же масти или козырем') : null;
  return [chips(m, s, (i) => `${s.counts[i]} 🂠 ${role(i)}`), stock, cloth, note, controls, hand].filter(Boolean);
}

// ---------- доска для шахмат и шашек ----------
const CHESS_NAMES = { p: 'пешка', r: 'ладья', n: 'конь', b: 'слон', q: 'ферзь', k: 'король' };
let selected = null, promote = 'q';

function board({ m, s, mine, act, render }, piece, extra) {
  const flip = m.seat === 1;
  if (!mine) selected = null;
  if (s.chain != null) selected = s.chain;
  const grid = el('div', 'board');
  const targets = new Set(s.moves.filter((x) => x.from === selected).map((x) => x.to));
  for (let row_ = 0; row_ < 8; row_++)
    for (let col = 0; col < 8; col++) {
      const r = flip ? row_ : 7 - row_, c = flip ? 7 - col : col, i = r * 8 + c;
      const cell = button('', () => {
        if (!mine) return;
        if (targets.has(i)) {
          act({ from: selected, to: i, ...extra?.(selected, i) });
          selected = null;
        } else selected = s.moves.some((x) => x.from === i) ? i : null;
        render();
      }, (r + c) % 2 ? 'sq light' : 'sq');
      if (s.last && (s.last.from === i || s.last.to === i)) cell.classList.add('last');
      if (i === selected) cell.classList.add('picked');
      if (targets.has(i)) cell.classList.add('target');
      const p = piece(s.board[i]);
      if (p) cell.append(image(p.sprite, p.name));
      cell.ariaLabel = `${'abcdefgh'[c]}${r + 1} ${p?.name ?? ''}`;
      grid.append(cell);
    }
  return grid;
}

function chessView(ctx) {
  const { m, s, mine, render } = ctx;
  const piece = (p) => p && { sprite: `cm_${p === p.toUpperCase() ? 'w' : 'b'}${p.toLowerCase()}`, name: CHESS_NAMES[p.toLowerCase()] };
  const needs = (from, to) => (s.board[from]?.toLowerCase() === 'p' && (to >> 3 === 0 || to >> 3 === 7) ? { promote } : {});
  const info = el('p', 'seats', `${m.seat === 1 ? 'Вы играете чёрными' : m.seat === 0 ? 'Вы играете белыми' : 'Вы смотрите'}${s.check ? ' · ШАХ!' : ''}`);
  const out = [info, board(ctx, piece, needs)];
  const nearPromotion = mine && s.moves.some((x) => needs(x.from, x.to).promote);
  if (nearPromotion) out.push(row(el('span', '', 'Пешка станет:'), ...['q', 'r', 'b', 'n'].map((k) => {
    const b = button(CHESS_NAMES[k], () => {
      promote = k;
      render();
    });
    b.ariaChecked = String(promote === k);
    return b;
  })));
  return out;
}

function draughtsView(ctx) {
  const { m, s, mine } = ctx;
  const piece = (p) => p && { sprite: `dr_${p.toLowerCase()}${p === p.toUpperCase() ? 'king' : 'man'}`, name: p === p.toUpperCase() ? 'дамка' : 'шашка' };
  const left = (color) => s.board.filter((p) => p.toLowerCase() === color).length;
  const must = mine && s.moves.some((x) => x.cap !== undefined);
  return [el('p', 'seats', `Белые ${left('w')} : ${left('b')} Чёрные · вы ${m.seat === 1 ? 'чёрные' : m.seat === 0 ? 'белые' : 'зритель'}${must ? ' · нужно бить!' : ''}`), board(ctx, piece)];
}

// ---------- домино ----------
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function half(n) {
  const h = el('span', 'half');
  for (let i = 0; i < 9; i++) h.append(el('i', PIPS[n].includes(i) ? 'dot' : ''));
  return h;
}
function tile([a, b], cls, onclick) {
  const t = button('', onclick, `bone-tile ${cls}`);
  t.append(half(a), half(b));
  t.ariaLabel = `${a}:${b}`;
  return t;
}

function dominoView({ m, s, mine, act, render }) {
  const line = el('div', 'felt line');
  for (const t of s.line) {
    const node = tile(t, t[0] === t[1] ? 'stand' : 'flat');
    node.disabled = true;
    line.append(node);
  }
  if (!s.line.length) line.append(el('p', '', 'Первый ход за старшим дублем'));
  const ends = s.line.length ? [s.line[0][0], s.line.at(-1)[1]] : null;
  const sidesOf = ([a, b]) => (ends ? ['left', 'right'].filter((_, i) => a === ends[i] || b === ends[i]) : ['right']);
  const hand = el('div', 'hand');
  const out = [chips(m, s, (i) => `${s.counts[i]} кост.`), line];
  s.hand.forEach((t, i) => {
    const can = mine ? sidesOf(t) : [];
    const node = tile(t, 'stand', () => {
      if (can.length < 2 || ends[0] === ends[1]) return act({ play: i, side: can[0] });
      selected = i;
      render();
    });
    node.disabled = !can.length;
    hand.append(node);
  });
  if (mine && selected !== null && s.hand[selected])
    out.push(row(el('span', '', `Кость ${s.hand[selected].join(':')} —`), ...[['left', '⬅ слева'], ['right', 'справа ➡']].map(([side, text]) =>
      button(text, () => {
        act({ play: selected, side });
        selected = null;
      }, 'main'))));
  out.push(hand);
  if (mine && s.hand.every((t) => !sidesOf(t).length))
    out.push(row(s.boneyard ? button(`Взять из базара (${s.boneyard})`, () => act({ draw: true }), 'main') : button('Пропустить', () => act({ pass: true }), 'main')));
  return out;
}

// ---------- асық ату ----------
const S = 300; // пикселей на единицу поля
const canvas = Object.assign(el('canvas', 'asyk'), { width: W * S, height: H * S });
const sprites = ['asyk', 'saka'].map((n) => Object.assign(new Image(), { src: `img/games/${n}.png` }));
let shownShot = 0, frames = null, frame = 0, rest = setup(() => 0.5), angle = -Math.PI / 2, power = 0.6, canAim = false;

function draw() {
  const g = canvas.getContext('2d');
  g.fillStyle = '#9a7248';
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 500; i++) { // утоптанная земля
    g.fillStyle = i % 2 ? '#8a6440' : '#ac8458';
    g.fillRect((i * 97.7) % canvas.width, (i * 53.3) % canvas.height, 3, 3);
  }
  g.strokeStyle = '#fff6e0';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(CIRCLE.x * S, CIRCLE.y * S, CIRCLE.r * S, 0, 7);
  g.stroke();
  g.beginPath();
  g.moveTo(20, (START.y + 0.06) * S);
  g.lineTo(canvas.width - 20, (START.y + 0.06) * S);
  g.stroke();
  const now = frames ? frames[Math.min(frames.length - 1, Math.floor(frame))] : [[START.x, START.y], ...rest.map((a) => a && [a.x, a.y])];
  now.forEach((p, i) => {
    if (!p) return;
    const size = (i ? R : SAKA) * S * 3.6;
    g.globalAlpha = i && !frames && !inCircle({ x: p[0], y: p[1] }) ? 0.3 : 1;
    g.drawImage(sprites[i ? 0 : 1], p[0] * S - size / 2, p[1] * S - size / 2, size, size);
  });
  g.globalAlpha = 1;
  if (!canAim || frames) return;
  g.setLineDash([8, 8]);
  g.strokeStyle = '#ffffffcc';
  g.beginPath();
  g.moveTo(START.x * S, START.y * S);
  g.lineTo((START.x + Math.cos(angle) * (0.2 + power * 0.5)) * S, (START.y + Math.sin(angle) * (0.2 + power * 0.5)) * S);
  g.stroke();
  g.setLineDash([]);
}
sprites.forEach((s) => (s.onload = draw));

const point = (e) => {
  if (!canAim) return;
  const box = canvas.getBoundingClientRect();
  angle = Math.atan2(((e.clientY - box.top) / box.height) * H - START.y, ((e.clientX - box.left) / box.width) * W - START.x);
  draw();
};
canvas.addEventListener('pointerdown', point);
canvas.addEventListener('pointermove', (e) => e.buttons && point(e));

// новый бросок разыгрывается у всех
export function asykState(state) {
  if (!state?.shot) {
    rest = state?.asyks ?? setup(() => 0.5);
    frames = null;
    shownShot = 0;
    return draw();
  }
  if (state.shot.id === shownShot) return;
  shownShot = state.shot.id;
  const { from, angle: a, power: p } = state.shot;
  frames = simulate(from, a, p).frames;
  frame = 0;
  rest = state.asyks;
  angle = -Math.PI / 2;
}

export function asykTick(dt) {
  if (!frames) return false;
  frame += dt * 60;
  const done = frame >= frames.length;
  if (done) frames = null;
  draw();
  return done;
}

function asykView({ m, s, mine, act }) {
  canAim = mine;
  const slider = Object.assign(el('input'), { type: 'range', min: 0.05, max: 1, step: 0.01, value: power, ariaLabel: 'Сила броска' });
  slider.oninput = () => {
    power = Number(slider.value);
    draw();
  };
  const hit = button('Бросить', () => {
    hit.disabled = true;
    act({ angle, power });
  }, 'main');
  hit.disabled = !!frames;
  draw();
  const info = s.shot ? `Последний бросок: выбито ${s.shot.out}` : 'Коснитесь поля, чтобы прицелиться';
  return [chips(m, s, (i) => `${s.scores[i]} асық`), canvas, el('p', 'seats', info), ...(mine ? [row(slider, hit)] : [])];
}

export const VIEWS = { durak: durakView, chess: chessView, draughts: draughtsView, domino: dominoView, asyk: asykView };
export const resetSelection = () => (selected = null);

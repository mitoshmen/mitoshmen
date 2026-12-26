import { BACK, birSVG } from './cardart.js';
// Экран игры за столом: «Бір!», бильярд, тоғызқұмалақ. Правила проверяет сервер.
import { R, positions, rack, simulate } from './pool-physics.js';
import { SPOTS } from './spots.js';
import { VIEWS, asykState, asykTick, resetSelection } from './views.js';

const $ = (id) => document.getElementById(id);
const COLOR = { r: '#c62839', y: '#e0a80d', g: '#1d8a4f', b: '#2257c4', w: '#23232e' };
const NAMES = { r: 'красный', y: 'жёлтый', g: 'зелёный', b: 'синий' };
const FACE = { skip: '⊘', rev: '⇄', wild: '✦', '+2': '+2', '+4': '+4' };
const BALLS = ['#f4f0e4', '#f2c012', '#1f5fd0', '#d0242c', '#6a2a9c', '#ef7018', '#168a4a', '#8a1c22', '#15151a'];
const HINT = { pool: 'Восьмёрка: забейте свою группу, потом чёрный шар.', cards: 'Сбросьте все карты первым. Подходит тот же цвет или знак.', togyz: 'Берите камни из своей лунки. Чётное число у соперника — ваш улов. Нужно больше 81.',
  durak: 'Подкидной, 36 карт. Кто остался с картами — тот и дурак.', chess: 'Полные правила: рокировка, взятие на проходе, мат и пат.',
  draughts: 'Русские шашки: бить обязательно, дамка ходит по всей диагонали.', domino: 'Кладите кость к подходящему концу. Нет хода — берите из базара.',
  asyk: 'Выбейте асыки из круга своей сақой. Выбили — бросаете ещё раз.' };

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
const button = (text, onclick, cls) => Object.assign(el('button', cls, text), { type: 'button', onclick });

const STRIKE = 0.22;

export function createGames({ send, table3d }) {
  let key = null;      // за каким столом открыт экран
  const last = {};     // последний вид каждого стола
  let balls = rack(), frames = null, frame = 0, shownShot = 0;
  let angle = 0, power = 0.6, spin = 0, strike = 0, wild = null;

  const panel = $('game');
  const act = (action) => send({ t: 'table', key, cmd: 'act', action });

  function open(k) {
    key = k;
    wild = null;
    resetSelection();
    panel.hidden = false;
    // бильярд виден прямо на столе, поэтому экран не закрываем, а кнопки разводим по краям
    panel.classList.toggle('table-view', k === 'pool');
    document.body.classList.toggle('at-pool', k === 'pool');
    $('game-title').textContent = SPOTS[k].title;
    $('game-hint').textContent = HINT[k];
    send({ t: 'table', key: k, cmd: 'join' });
    send({ t: 'table', key: k, cmd: 'look' });
    render();
  }

  function close() {
    if (!key) return;
    send({ t: 'table', cmd: 'leave' });
    key = null;
    panel.hidden = true;
    document.body.classList.remove('at-pool');
    table3d.aim(null);
  }

  function update(m) {
    last[m.key] = m;
    if (m.key === 'pool') shoot(m.state);
    if (m.key === 'asyk') asykState(m.state);
    if (m.key === key) render();
  }

  // новый удар показываем всем: и игрокам, и тем, кто просто стоит рядом
  function shoot(state) {
    if (!state?.shot) {
      balls = state?.balls ?? rack();
      frames = null;
      shownShot = 0;
      return table3d.balls(positions(balls));
    }
    if (state.shot.id === shownShot) return;
    shownShot = state.shot.id;
    const { from, angle: a, power: p, spin: k } = state.shot;
    frames = simulate(from, a, p, k).frames;
    frame = 0;
    angle = a;
    power = p;
    strike = STRIKE;
    balls = state.balls;
  }

  const current = () => (frames ? frames[Math.min(frames.length - 1, Math.floor(frame))] : positions(balls));

  function tick(dt) {
    if (asykTick(dt) && key === 'asyk') render(); // сақа остановилась
    if (strike) strike = Math.max(0, strike - dt);
    else if (frames) {
      frame += dt * 60;
      table3d.balls(current());
      if (frame >= frames.length) {
        frames = null;
        table3d.balls(current());
        if (key === 'pool') render();
      }
    }
    if (key === 'pool') showCue();
  }

  function render() {
    const m = last[key];
    const body = $('game-body');
    if (!m) return body.replaceChildren(el('p', '', 'Подключаемся…'));
    const seated = m.seat >= 0;
    const s = m.state;
    const over = s && s.winner !== null;
    const status = el('p', 'status');
    status.role = 'status';
    const parts = [status];

    if (!s || over) {
      if (over) status.textContent = s.winner === -1 ? 'Ничья!' : s.winner === m.seat ? '🏆 Вы победили!' : `Победил(а): ${m.seats[s.winner]?.name ?? 'соперник'}`;
      else status.textContent = !seated ? (m.seats.length >= m.max ? 'Мест нет, идёт набор' : 'Сядьте за стол') : m.seats.length < m.min ? 'Ждём соперника или добавьте бота' : 'Можно начинать';
      if (over && key === 'chess') parts.push(el('p', 'seats', s.reason));
      if (over && key === 'durak' && s.loser !== null) status.textContent = s.loser === m.seat ? '🤡 Вы остались дураком' : `Дурак: ${m.seats[s.loser]?.name}`;
      if (over && VIEWS[key]) parts.push(...VIEWS[key]({ m, s, mine: false, act, render }));
      parts.push(el('p', 'seats', m.seats.length ? `За столом: ${m.seats.map((p) => p.name).join(', ')}` : 'За столом пока никого'));
      const row = el('div', 'row');
      if (!seated && m.seats.length < m.max) row.append(button('Сесть за стол', () => send({ t: 'table', key, cmd: 'join' })));
      if (seated && m.seats.length < m.max) row.append(button('+ Бот', () => send({ t: 'table', key, cmd: 'bot' })));
      if (seated && m.seats.length >= m.min) row.append(button(over ? 'Ещё раз' : 'Начать', () => send({ t: 'table', key, cmd: 'start' }), 'main'));
      parts.push(row);
    } else {
      const mine = seated && s.turn === m.seat;
      status.textContent = mine ? 'Ваш ход' : `Ходит: ${m.seats[s.turn]?.name}`;
      if (!seated) status.textContent += ' · вы смотрите';
      const own = { cards: cardsView, pool: poolView, togyz: togyzView }[key];
      parts.push(...(own ? own(m, s, mine) : VIEWS[key]({ m, s, mine, act, render })));
    }
    const top = panel.scrollTop;
    body.replaceChildren(...parts);
    panel.scrollTop = top;
  }

  // ---------- Бір! ----------
  function card(c, onclick) {
    const b = button('', onclick, 'card');
    b.innerHTML = birSVG(c);
    b.ariaLabel = `${FACE[c.v] ?? c.v} ${NAMES[c.c] ?? 'любой цвет'}`;
    return b;
  }

  function cardsView(m, s, mine) {
    const others = el('div', 'row');
    m.seats.forEach((p, i) => i !== m.seat && others.append(el('span', i === s.turn ? 'chip on' : 'chip', `${p.name} · ${s.counts[i]} 🂠`)));
    const table = el('div', 'table-center');
    const color = el('span', 'chip', `Цвет: ${NAMES[s.color]}`);
    color.style.background = COLOR[s.color];
    const stack = el('span', 'stack');
    stack.innerHTML = BACK;
    table.append(stack, card(s.top), color);
    if (mine && !s.drawn) table.append(button('Взять карту', () => act({ draw: true })));
    if (mine && s.drawn) table.append(button('Пропустить', () => act({ pass: true })));
    const hand = el('div', 'hand');
    s.hand.forEach((c, i) => {
      const fits = mine && (c.c === 'w' || c.c === s.color || c.v === s.top.v);
      const b = card(c, () => {
        if (c.c !== 'w') return act({ play: i });
        wild = i;
        render();
      });
      b.disabled = !fits;
      hand.append(b);
    });
    const out = [others, table, hand];
    if (mine && wild !== null) {
      const pick = el('div', 'row');
      pick.append(el('span', '', 'Какой цвет?'));
      for (const c of ['r', 'y', 'g', 'b']) {
        const b = button(NAMES[c], () => {
          act({ play: wild, color: c });
          wild = null;
        });
        b.style.background = COLOR[c];
        pick.append(b);
      }
      out.splice(2, 0, pick);
    }
    if (s.hand.length === 1) out.unshift(el('p', 'bir', 'Бір!'));
    return out;
  }

  // ---------- тоғызқұмалақ ----------
  function togyzView(m, s, mine) {
    const me = m.seat < 0 ? 0 : m.seat, foe = 1 - me;
    const row = (side, order) => {
      const r = el('div', 'holes');
      for (const i of order) {
        const tuz = s.tuz[1 - side] === i;
        const b = button('', () => act({ hole: i }), tuz ? 'hole tuz' : 'hole');
        b.append(el('b', '', tuz ? '★' : s.holes[side][i]), el('small', '', i + 1));
        b.disabled = !(mine && side === me && s.holes[side][i] > 0);
        if (s.last?.side === side && s.last.i === i) b.classList.add('last');
        r.append(b);
      }
      return r;
    };
    const kazan = (i) => el('p', 'kazan', `Казан — ${m.seats[i]?.name}: ${s.kazan[i]}`);
    return [kazan(foe), row(foe, [8, 7, 6, 5, 4, 3, 2, 1, 0]), row(me, [0, 1, 2, 3, 4, 5, 6, 7, 8]), kazan(me)];
  }

  // ---------- бильярд ----------
  // куда полетит биток: первый шар или борт на пути
  function predict(all) {
    const [cx, cy] = all[0], dx = Math.cos(angle), dy = Math.sin(angle);
    let best = Infinity, target = null;
    for (const [n, p] of all.entries()) {
      if (!n || !p) continue;
      const rx = p[0] - cx, ry = p[1] - cy;
      const along = rx * dx + ry * dy, off = rx * rx + ry * ry - along * along;
      if (along <= 0 || off >= 4 * R * R) continue;
      const t = along - Math.sqrt(4 * R * R - off);
      if (t < best) [best, target] = [t, p];
    }
    const wall = Math.min(dx > 0 ? (2 - R - cx) / dx : dx < 0 ? (R - cx) / dx : Infinity, dy > 0 ? (1 - R - cy) / dy : dy < 0 ? (R - cy) / dy : Infinity);
    if (wall < best) [best, target] = [wall, null];
    const ghost = [cx + dx * best, cy + dy * best];
    if (!target) return { ghost, after: null };
    const nx = target[0] - ghost[0], ny = target[1] - ghost[1], len = Math.hypot(nx, ny) || 1;
    return { ghost, after: [target, [target[0] + (nx / len) * 0.25, target[1] + (ny / len) * 0.25]] };
  }

  const myTurn = () => {
    const m = last.pool;
    return !!m?.state && m.state.winner === null && m.seat >= 0 && m.state.turn === m.seat && !frames && !strike;
  };

  function showCue() {
    const all = current();
    if (key !== 'pool' || !all[0] || !(myTurn() || strike)) return table3d.aim(null);
    // во время удара кий коротко идёт в шар
    const pull = strike ? (strike / STRIKE) * power : power;
    table3d.aim({ cue: all[0], angle, pull, ...predict(all), guide: !strike });
  }

  // палец или мышь по столу: кий смотрит в эту точку
  function aim(x, y) {
    const cue = current()[0];
    if (cue && myTurn()) angle = Math.atan2(y - cue[1], x - cue[0]);
  }

  function poolView(m, s, mine) {
    const group = s.groups[m.seat];
    const info = el('p', 'seats', s.foul ? 'Биток упал в лузу — ход переходит' : group ? `Ваши шары: ${group === 'solid' ? 'сплошные 1–7' : 'полосатые 9–15'}` : mine ? 'Коснитесь стола, чтобы направить кий' : '');
    const spins = el('div', 'row');
    spins.role = 'radiogroup';
    spins.ariaLabel = 'Удар по битку';
    for (const [value, text] of [[1, '⤒ Накат'], [0, '● Стоп'], [-1, '⤓ Оттяжка']]) {
      const b = button(text, () => {
        spin = value;
        render();
      });
      b.role = 'radio';
      b.ariaChecked = String(spin === value);
      spins.append(b);
    }
    const controls = el('div', 'row');
    const slider = Object.assign(el('input'), { type: 'range', min: 0.05, max: 1, step: 0.01, value: power, ariaLabel: 'Сила удара' });
    slider.oninput = () => (power = Number(slider.value));
    const turn = (step) => () => (angle += step);
    const hit = button('Удар', () => {
      hit.disabled = true;
      act({ angle, power, spin });
    }, 'main');
    hit.disabled = !mine || !!frames;
    const left = button('↶', turn(-0.008)), right = button('↷', turn(0.008));
    left.ariaLabel = 'Чуть левее';
    right.ariaLabel = 'Чуть правее';
    controls.append(left, right, slider, hit);
    return mine ? [info, spins, controls] : [info];
  }

  $('game-close').onclick = close;
  table3d.balls(current()); // пирамида на столе до первой партии
  return { open, close, update, tick, aim, playing: () => !!key, atPool: () => key === 'pool' };
}

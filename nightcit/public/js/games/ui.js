// Экран игры за столом: «Бір!», бильярд, тоғызқұмалақ. Правила проверяет сервер.
import { R, POCKET, POCKETS, positions, rack, simulate } from './pool-physics.js';
import { SPOTS } from './spots.js';

const $ = (id) => document.getElementById(id);
const COLOR = { r: '#c62839', y: '#e0a80d', g: '#1d8a4f', b: '#2257c4', w: '#23232e' };
const NAMES = { r: 'красный', y: 'жёлтый', g: 'зелёный', b: 'синий' };
const FACE = { skip: '⊘', rev: '⇄', wild: '✦', '+2': '+2', '+4': '+4' };
const BALLS = ['#f4f0e4', '#f2c012', '#1f5fd0', '#d0242c', '#6a2a9c', '#ef7018', '#168a4a', '#8a1c22', '#15151a'];
const HINT = { pool: 'Восьмёрка: забейте свою группу, потом чёрный шар.', cards: 'Сбросьте все карты первым. Подходит тот же цвет или знак.', togyz: 'Берите камни из своей лунки. Чётное число у соперника — ваш улов. Нужно больше 81.' };

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
const button = (text, onclick, cls) => Object.assign(el('button', cls, text), { type: 'button', onclick });

export function createGames({ send, showBalls }) {
  let key = null;      // за каким столом открыт экран
  const last = {};     // последний вид каждого стола
  let balls = rack(), frames = null, frame = 0, shownShot = 0;
  let angle = 0, power = 0.6, canvas = null, wild = null;

  const panel = $('game');
  const act = (action) => send({ t: 'table', key, cmd: 'act', action });

  function open(k) {
    key = k;
    wild = canvas = null;
    panel.hidden = false;
    $('game-title').textContent = SPOTS[k].title;
    $('game-hint').textContent = HINT[k];
    send({ t: 'table', key: k, cmd: 'join' });
    send({ t: 'table', key: k, cmd: 'look' });
    render();
  }

  function close() {
    if (!key) return;
    send({ t: 'table', cmd: 'leave' });
    key = canvas = null;
    panel.hidden = true;
  }

  function update(m) {
    last[m.key] = m;
    if (m.key === 'pool') shoot(m.state);
    if (m.key === key) render();
  }

  // новый удар показываем всем: и игрокам, и тем, кто просто стоит рядом
  function shoot(state) {
    if (!state?.shot) {
      balls = state?.balls ?? rack();
      frames = null;
      shownShot = 0;
      return showBalls(positions(balls));
    }
    if (state.shot.id === shownShot) return;
    shownShot = state.shot.id;
    frames = simulate(state.shot.from, state.shot.angle, state.shot.power).frames;
    frame = 0;
    balls = state.balls;
  }

  const current = () => (frames ? frames[Math.min(frames.length - 1, Math.floor(frame))] : positions(balls));

  function tick(dt) {
    if (frames) {
      frame += dt * 60;
      showBalls(current());
      if (frame >= frames.length) {
        frames = null;
        showBalls(current());
        if (key === 'pool') render();
      }
    }
    if (key === 'pool' && canvas) draw();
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
      parts.push(el('p', 'seats', m.seats.length ? `За столом: ${m.seats.map((p) => p.name).join(', ')}` : 'За столом пока никого'));
      const row = el('div', 'row');
      if (!seated && m.seats.length < m.max) row.append(button('Сесть за стол', () => send({ t: 'table', key, cmd: 'join' })));
      if (seated && m.seats.length < m.max) row.append(button('+ Бот', () => send({ t: 'table', key, cmd: 'bot' })));
      if (seated && m.seats.length >= m.min) row.append(button(over ? 'Ещё раз' : 'Начать', () => send({ t: 'table', key, cmd: 'start' }), 'main'));
      parts.push(row);
      canvas = null;
    } else {
      const mine = seated && s.turn === m.seat;
      status.textContent = mine ? 'Ваш ход' : `Ходит: ${m.seats[s.turn]?.name}`;
      if (!seated) status.textContent += ' · вы смотрите';
      parts.push(...{ cards: cardsView, pool: poolView, togyz: togyzView }[key](m, s, mine));
    }
    body.replaceChildren(...parts);
  }

  // ---------- Бір! ----------
  function card(c, onclick) {
    const b = button(FACE[c.v] ?? c.v, onclick, 'card');
    b.style.background = COLOR[c.c];
    b.ariaLabel = `${FACE[c.v] ?? c.v} ${NAMES[c.c] ?? 'любой цвет'}`;
    return b;
  }

  function cardsView(m, s, mine) {
    const others = el('div', 'row');
    m.seats.forEach((p, i) => i !== m.seat && others.append(el('span', i === s.turn ? 'chip on' : 'chip', `${p.name} · ${s.counts[i]} 🂠`)));
    const table = el('div', 'table-center');
    const color = el('span', 'chip', `Цвет: ${NAMES[s.color]}`);
    color.style.background = COLOR[s.color];
    table.append(card(s.top), color);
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
  function poolView(m, s, mine) {
    const group = s.groups[m.seat];
    const info = el('p', 'seats', s.foul ? 'Биток упал в лузу — ход переходит' : group ? `Ваши шары: ${group === 'solid' ? 'сплошные 1–7' : 'полосатые 9–15'}` : 'Группа ещё не выбрана');
    canvas = el('canvas', 'felt');
    canvas.width = 1000;
    canvas.height = 540;
    const aim = (e) => {
      const box = canvas.getBoundingClientRect();
      const [x, y] = [((e.clientX - box.left) / box.width) * 1000, ((e.clientY - box.top) / box.height) * 540];
      const cue = current()[0];
      if (cue) angle = Math.atan2((y - 20) / 500 - cue[1], (x - 20) / 480 - cue[0]);
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      aim(e);
    };
    canvas.onpointermove = (e) => e.buttons && aim(e);
    const controls = el('div', 'row');
    const slider = Object.assign(el('input'), { type: 'range', min: 0.05, max: 1, step: 0.01, value: power, ariaLabel: 'Сила удара' });
    slider.oninput = () => (power = Number(slider.value));
    const hit = button('Удар', () => act({ angle, power }), 'main');
    hit.disabled = !mine || !!frames;
    controls.append(el('span', '', 'Сила'), slider, hit);
    return [info, canvas, el('p', 'seats', 'Проведите по столу, чтобы прицелиться'), controls];
  }

  function draw() {
    const c = canvas.getContext('2d'), k = 480, ox = 20, oy = 20;
    c.fillStyle = '#5a3418';
    c.fillRect(0, 0, 1000, 540);
    c.fillStyle = '#12764a';
    c.fillRect(ox, oy, 960, 500);
    c.fillStyle = '#08080a';
    for (const [x, y] of POCKETS) {
      c.beginPath();
      c.arc(ox + x * k, oy + y * 500, POCKET * k * 0.85, 0, 7);
      c.fill();
    }
    const now = current();
    const at = (p) => [ox + p[0] * k, oy + p[1] * 500];
    now.forEach((p, n) => {
      if (!p) return;
      const [x, y] = at(p);
      c.fillStyle = n > 8 ? BALLS[0] : BALLS[n];
      c.beginPath();
      c.arc(x, y, R * k, 0, 7);
      c.fill();
      if (n > 8) {
        c.fillStyle = BALLS[n - 8];
        c.fillRect(x - R * k * 0.95, y - R * k * 0.55, R * k * 1.9, R * k * 1.1);
      }
      if (!n) return;
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x, y, R * k * 0.55, 0, 7);
      c.fill();
      c.fillStyle = '#000';
      c.font = 'bold 12px system-ui';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(n, x, y + 1);
    });
    const m = last.pool;
    if (frames || !now[0] || m?.state?.turn !== m?.seat) return;
    const [x, y] = at(now[0]), dx = Math.cos(angle), dy = Math.sin(angle) * (500 / k);
    c.strokeStyle = '#ffffffaa';
    c.setLineDash([8, 8]);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx * 260, y + dy * 260);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = '#d9a45a';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(x - dx * (24 + power * 60), y - dy * (24 + power * 60));
    c.lineTo(x - dx * (300 + power * 60), y - dy * (300 + power * 60));
    c.stroke();
    c.lineWidth = 1;
  }

  $('game-close').onclick = close;
  showBalls(current()); // пирамида на столе до первой партии
  return { open, close, update, tick, playing: () => !!key };
}

// Телефон в игре: корпус, домашний экран, звонки и уведомления. Сами приложения — apps.js, правила и цены — rules.js.
// Стоя телефон высокий, лёжа — широкий: слева главное, справа список.
import { loadAds } from '../ads.js';
import { TOWN } from '../drive/towns.js';
import { OPERATORS, showNumber } from './rules.js';
import { createApps } from './apps.js';
import { createTones } from './tones.js';
import { PHONES } from '../bank.js';

export function el(tag, props = {}, ...kids) {
  const { style, data, on, ...rest } = props ?? {}, node = Object.assign(document.createElement(tag), rest);
  if (style) for (const [k, v] of Object.entries(style)) node.style.setProperty(k, v);
  if (data) Object.assign(node.dataset, data);
  if (on) node.onclick = on;
  node.append(...kids.flat(4).filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}
const PATHS = {
  car: 'M5 33V24l6-3 5-9h16l6 9 5 3v9H5ZM11 21h26M14 38a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM34 38a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  roof: 'M4 25 24 8l20 17M10 20v21h28V20M24 41V29M17 29h14',
  shop: 'M7 19 11 7h26l4 12M7 19a5 5 0 0 0 11 0 6 6 0 0 0 12 0 5 5 0 0 0 11 0M10 25v16h28V25M20 41V31h8v10',
  gavel: 'm20 8 14 14M15 13l14 14M17 11 9 19l14 14 8-8M31 25l9-9M25 28 8 41M26 42h18',
  bank: 'M5 41h38M9 36V20M19 36V20M29 36V20M39 36V20M5 17 24 6l19 11Z',
  leaf: 'M9 39C6 18 18 7 41 7c1 22-9 33-28 30M9 42c3-12 10-20 20-24',
  chat: 'M7 9h34v24H22l-10 8v-8H7ZM15 18h18M15 25h11',
  call: 'M13 6 6 12c2 16 14 28 30 30l6-7-10-8-6 4c-4-2-7-5-9-9l4-6Z',
  photo: 'M7 7h34v34H7ZM7 33l10-10 8 8 6-6 10 10M31 17a3 3 0 1 0 .1 0',
  note: 'M18 36V10l22-4v26M18 36a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0ZM40 32a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0Z',
  radio: 'M6 17h36v23H6ZM12 17 34 6M16 35a6 6 0 1 0 0-12 6 6 0 0 0 0 12M28 25h8M28 32h8',
  home: 'M6 23 24 7l18 16M11 19v22h26V19M20 41V29h8v12',
  map: 'm4 11 13-5 14 5 13-5v31l-13 5-14-5-13 5ZM17 6v31M31 11v31',
  work: 'M5 15h38v26H5ZM17 15V8h14v7M5 27h38M24 24v6',
  sim: 'M11 5h18l9 9v29H11ZM18 24h13v12H18ZM24 24v12',
  gear: 'M8 13h20M36 13h4M32 8v10M8 24h4M20 24h20M16 19v10M8 35h18M34 35h6M30 30v10',
  friends: 'M17 23a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM3 41c0-9 6-13 14-13s14 4 14 13M32 8a7.500 7.500 0 0 1 0 14M37 29c5 2 8 6 8 12',
  coat: 'M18 6 8 12 4 26l7 3 2-6v19h22V23l2 6 7-3-4-14-10-6c-1 5-11 5-12 0Z',
  cart: 'M5 8h6l5 24h20l5-17H13M19 40a2 2 0 1 0 .1 0M33 40a2 2 0 1 0 .1 0',
  sky: 'M14 37a9 9 0 0 1-.6-18A12 12 0 0 1 36 21.500a8 8 0 0 1-1 15.500Z',
  play: 'M15 8v32l26-16Z', pause: 'M16 8v32M32 8v32', next: 'M10 9v30l22-15ZM38 9v30', prev: 'M38 9v30L16 24ZM10 9v30',
  heart: 'M24 41C10 31 5 24 5 17a9.500 9.500 0 0 1 19-3 9.500 9.500 0 0 1 19 3c0 7-5 14-19 24Z', plus: 'M24 8v32M8 24h32', back: 'M30 7 13 24l17 17', send: 'M6 24 42 7 34 41 23 28Z',
};
export function icon(name, solid = false) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PATHS[name]);
  if (solid) p.setAttribute('class', 'solid');
  svg.append(p);
  return svg;
}
export const money = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₸`;

const read = (key, none) => {
  try { return JSON.parse(localStorage.getItem(`nightcit-${key}`)) ?? none; } catch { return none; }
};
const write = (key, v) => { try { localStorage.setItem(`nightcit-${key}`, JSON.stringify(v)); } catch { /* память телефона полна */ } };

const HOME = [
  ['kaspi', 'Каспий', 'bank', '#e4322b', '#b1130f'], ['fridom', 'Freedom', 'leaf', '#35b95a', '#0c7a3a'], ['chat', 'Хат', 'chat', '#21b8a6', '#0b7f78'], ['calls', 'Звонки', 'call', '#5ed16b', '#23973a'],
  ['suret', 'Сурет', 'photo', '#ff8a3d', '#d3328f'], ['music', 'Әндер', 'note', '#8b6bff', '#3b2bb8'], ['radio', 'Радио', 'radio', '#ffb53d', '#e0700f'], ['homes', 'Үйлер', 'home', '#4aa8ff', '#1762c9'],
  ['kolik', 'Көлік', 'car', '#3f8cff', '#123f9e'], ['shanyraq', 'Шаңырақ', 'roof', '#2fc39a', '#0b6b63'], ['biznes', 'Бизнес', 'shop', '#ffb648', '#b8590c'], ['auction', 'Аукцион', 'gavel', '#b06bff', '#5a1fb0'],
  ['map', 'Карта', 'map', '#6ed3a0', '#268a62'], ['work', 'Дела', 'work', '#c79a62', '#7e5428'], ['sim', 'SIM', 'sim', '#8f9bb0', '#4b566b'], ['sky', 'Погода', 'sky', '#79c3f5', '#3a78bd'],
  ['kiim', 'Киім', 'coat', '#8a4bd6', '#c2334d'], ['sulpak', 'Сулпак', 'cart', '#ff7a45', '#d8241f'], ['friends', 'Игроки', 'friends', '#f27aa0', '#b23263'], ['ads', 'Акции', 'heart', '#ffb02e', '#e0560f'], ['gear', 'Настройки', 'gear', '#9aa0a8', '#50555d'],
];
// эти листы уже есть в игре: телефон открывает их у себя на экране или нажимает их кнопку
const SHEETS = { radio: 'radio', homes: 'flats' }, BUTTONS = { map: 'd-map', work: 'd-work', sky: 'd-sky', friends: 'd-friends', gear: 'd-setup' };

export function createPhone({ send, note, me, clock, drive, voice, sound }) {
  const $ = (id) => document.getElementById(id);
  const state = {
    me, coins: 0, sim: null, save: null, cards: {}, plans: [], phone: [-1, 0], wear: 0, ads: { paid: [], contact: '' }, book: [], posts: null,
    chats: read('chats', {}), history: read('history', []), bans: read('bans', []), unread: 0,
    put(key) { write(key, state[key]); },
  };
  let app = null, guest = null, line = null, tick = 0, bell = 0, known = null;

  // ---------- корпус ----------
  const time = el('b'), net = el('span'), view = el('div', { className: 'ph-view' }), back = el('button', { type: 'button', className: 'ph-back', ariaLabel: 'На главный экран', on: () => open(null) });
  const screen = el('div', { className: 'ph-screen' }, el('div', { className: 'ph-bar' }, time, net), view, back);
  const root = el('section', { id: 'phone', ariaLabel: 'Телефон', hidden: true }, el('div', { className: 'ph-body' }, screen), el('button', { type: 'button', className: 'ph-close', ariaLabel: 'Убрать телефон', textContent: '✕', on: close }));
  const call = el('div', { id: 'ph-call', role: 'alert', hidden: true }), toast = el('button', { id: 'ph-toast', type: 'button', hidden: true });
  document.body.append(root, call, toast);
  const tones = createTones(() => drive.muted);
  const apps = createApps({ tones, state, send, note, el, icon, money, clock, drive, sound, show: (...kids) => view.replaceChildren(...kids), open, ring, refresh });

  const badge = () => {
    const n = Object.values(state.chats).reduce((sum, c) => sum + (c.fresh ?? 0), 0);
    for (const b of document.querySelectorAll('.ph-count')) {
      b.textContent = n > 9 ? '9+' : String(n);
      b.hidden = !n;
    }
  };
  function bar() {
    time.textContent = clock();
    net.textContent = state.sim ? `${OPERATORS[state.sim[0]].title} ▂▄▆` : 'нет SIM';
  }
  function desk() {
    const big = el('div', { className: 'ph-clock' }, el('b', { textContent: clock() }), el('span', { textContent: new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }) }));
    const grid = el('div', { className: 'ph-grid' }, HOME.filter(([id]) => id !== 'ads' || state.ads.paid.length || state.ads.contact).map(([id, title, pic, a, b]) => el('button', { type: 'button', on: () => open(id) },
      el('i', { style: { '--a': a, '--b': b } }, icon(pic), id === 'chat' && el('em', { className: 'ph-count', hidden: true })), el('span', { textContent: title }))));
    view.replaceChildren(el('div', { className: 'ph-desk' }, big, grid));
    badge();
  }
  // лист игры (радио, жильё) переезжает на экран телефона и обратно
  function lend(id) {
    const sheet = $(id);
    guest = { sheet, next: sheet.nextSibling, parent: sheet.parentNode };
    view.replaceChildren(sheet);
    sheet.hidden = false;
    guest.watch = new MutationObserver(() => sheet.hidden && guest?.sheet === sheet && open(null)); // закрыли крестиком или уехали
    guest.watch.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
  }
  function giveBack() {
    if (!guest) return;
    const { sheet, next, parent, watch } = guest;
    guest = null;
    watch.disconnect();
    sheet.hidden = true;
    parent.insertBefore(sheet, next);
  }

  function open(id, arg) {
    const away = !drive.active;
    if (id && away && (id === 'homes' || BUTTONS[id])) return note('Это приложение работает на улице и в машине', 3000);
    apps.leave(app);
    giveBack();
    if (BUTTONS[id]) {
      close();
      return $(BUTTONS[id]).click();
    }
    app = id;
    root.hidden = false;
    document.body.classList.add('phoning');
    root.dataset.app = id ?? 'desk';
    view.scrollTop = 0;
    bar();
    clearInterval(tick);
    tick = setInterval(() => {
      bar();
      if (!app) view.querySelector('.ph-clock b').textContent = clock();
      else apps.tick?.(app);
    }, 1000);
    if (!id) desk();
    else if (id === 'radio') lend('radio'), drive.askStations();
    else if (id === 'homes') {
      const go = drive.flatsSheet();
      if (!go) return note('Город ещё загружается', 2500), open(null);
      lend(SHEETS.homes);
    } else apps.open(id, arg);
  }
  function close() {
    if (root.hidden) return;
    apps.leave(app);
    giveBack();
    app = null;
    clearInterval(tick);
    root.hidden = true;
    document.body.classList.remove('phoning');
  }
  function refresh(...ids) {
    if (!root.hidden && ids.includes(app) && !apps.busy) apps.open(app);
    badge();
  }

  // ---------- уведомление сверху ----------
  function hello(title, text, go) {
    toast.replaceChildren(el('b', { textContent: title }), el('span', { textContent: text }));
    toast.hidden = false;
    toast.onclick = () => {
      toast.hidden = true;
      go();
    };
    clearTimeout(hello.timer);
    hello.timer = setTimeout(() => (toast.hidden = true), 5500);
    sound.order?.();
  }

  // ---------- звонок ----------
  function drawCall() {
    call.hidden = !line;
    if (!line) return;
    const button = (cls, title, on) => el('button', { type: 'button', className: cls, ariaLabel: title, on }, icon('call'));
    call.replaceChildren(el('i', { className: 'ph-face', textContent: line.name[0] }), el('div', {}, el('b', { textContent: line.name }), el('span', { textContent: line.on ? 'говорите' : line.mine ? 'вызываем…' : `звонит, ${showNumber(line.number)}` })),
      !line.on && !line.mine && button('yes', 'Ответить', () => send({ t: 'phone', do: 'pick' })), button('no', 'Положить трубку', hangUp));
  }
  function ringing() {
    clearInterval(bell);
    if (line && !line.on && !line.mine) {
      sound.order?.();
      bell = setInterval(() => sound.order?.(), 1800);
    }
  }
  function ring(number, name) {
    if (line) return note('Вы уже говорите', 2500);
    line = { number, name, mine: true };
    drawCall();
    send({ t: 'phone', do: 'ring', number });
  }
  function over() {
    if (line?.on) voice.stop();
    line = null;
    ringing();
    drawCall();
  }
  function hangUp() {
    send({ t: 'phone', do: 'end' });
    over();
  }

  // ---------- переписка: лежит только на этом телефоне ----------
  function say(number, name, text, mine, more = {}) {
    const chat = (state.chats[number] ??= { name, list: [] });
    chat.name = name ?? chat.name;
    chat.at = Date.now();
    chat.list.push({ text, mine, at: chat.at, ...more });
    chat.list = chat.list.slice(-60);
    if (!mine && !(app === 'chat' && apps.talking === number && !root.hidden)) chat.fresh = (chat.fresh ?? 0) + 1;
    const all = Object.keys(state.chats).sort((a, b) => state.chats[b].at - state.chats[a].at);
    for (const old of all.slice(30)) delete state.chats[old];
    state.put('chats');
    badge();
  }
  state.say = say;

  const answers = {
    got({ from, text }) {
      say(from.number, from.name, text, false);
      if (app === 'chat' && !root.hidden) apps.open('chat', apps.talking);
      if (!(app === 'chat' && apps.talking === from.number && !root.hidden)) hello(from.name, text, () => open('chat', from.number));
    },
    paid({ from, sum }) {
      tones.came();
      say(from.number, from.name, `Перевод ${money(sum)}`, false, { sum });
      hello(`${from.name}: +${money(sum)}`, 'Деньги уже на карте', () => open('kaspi'));
    },
    liked({ name }) { hello(name, 'понравилось ваше фото: +50 ₸', () => open('suret')); },
    ringing({ from }) {
      line = { ...from, on: false };
      drawCall();
      ringing();
    },
    ring(m) {
      if (!m.error) return;
      note(m.error, 3000);
      over();
    },
    talk({ id }) {
      if (!line) return send({ t: 'phone', do: 'end' });
      line.on = true;
      ringing();
      drawCall();
      voice.start(state.me()?.id, [id], id);
    },
    end() {
      if (line) note(line.on ? 'Разговор окончен' : 'Не дозвонились', 2500);
      over();
    },
  };

  loadAds(TOWN).then((all) => (state.ads = all));
  badge();
  return {
    open, close,
    get shown() { return !root.hidden; },
    get talking() { return !!line?.on; },
    toggle: () => (root.hidden ? open(null) : close()),
    // деньги, симка и вклад; разница с прошлым разом — строка выписки
    coins(m) {
      if (known !== null && m.coins !== known && m.why) {
        state.history.unshift([m.why, m.coins - known, Date.now()]);
        state.history = state.history.slice(0, 80);
        state.put('history');
      }
      known = m.coins;
      const fresh = !state.sim && m.sim;
      Object.assign(state, { coins: m.coins, sim: m.sim ?? null, save: m.save ?? null, debt: m.debt ?? 0, cards: m.cards ?? {}, plans: m.plans ?? [], phone: m.phone ?? [-1, 0], wear: m.wear ?? 0 });
      root.dataset.phone = PHONES[state.phone[0]]?.id ?? '';
      if (fresh) for (const number of state.bans) send({ t: 'phone', do: 'ban', number });
      if (!root.hidden) bar();
      refresh('kaspi', 'fridom', 'sim', 'sulpak', 'kiim');
      if (!root.hidden) apps.paid();
    },
    dressed(m) {
      if (m.do === 'buy') tones.tap();
      refresh('kiim');
    },
    answer(m) {
      if (answers[m.do]) answers[m.do](m);
      else apps.answer(m);
    },
    market: apps.market,
    songEnded: apps.ended,
    lost: over,
  };
}

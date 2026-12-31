// Приложения телефона: два банка, сообщения, звонки, «Сурет», музыка и симка
import { createBazaar } from './bazaar.js';
import { NEW_SIM, OPERATORS, niceNumber, showNumber, simPrice } from './rules.js';
import { createBanks } from './banks.js';
import { SONGS, createShelf } from './songs.js';
import { embedUrl, parseYouTube } from '../youtube.js';
import { GROUPS, groupsOf } from '../drive/places.js';
import { TOWN, TOWNS } from '../drive/towns.js';
import { CARS } from '../drive/physics.js';

const VENUE_PHOTOS = { club: 'Клуб «БХБ»', nightclub: 'Ночной клуб', eventbar: 'Event Bar', cinema: 'Кинотеатр', library: 'Кітапхана', hall: 'Банкетный зал', park: 'Зимний парк', games: 'Игровой зал', tau: 'Медеу и Шымбулак', cablecar: 'Канатка на Көк-Төбе', pool: 'Бассейн' };
const SKIP = TOWN === 'almaty' ? ['nightclub'] : ['club', 'eventbar', 'tau', 'cablecar', 'pool']; // чего в этом городе нет
const TONES = ['none', 'saturate(1.45) contrast(1.08)', 'sepia(.32) saturate(1.3) hue-rotate(-12deg)', 'grayscale(1) contrast(1.15)'];
const when = (at) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' });
const ago = (at) => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  return m < 1 ? 'только что' : m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч` : `${Math.floor(m / 1440)} дн`;
};
const SHADES = ['#e4574c', '#d98a1f', '#3b9c5a', '#2b8fb8', '#6a5acd', '#b8478a'];
const shade = (name) => SHADES[[...String(name)].reduce((n, c) => n + c.codePointAt(0), 0) % SHADES.length];

export function createApps({ state, send, note, el, icon, money, clock, drive, sound, tones, show, open, ring }) {
  const tell = (m) => send({ t: 'phone', ...m });
  const face = (name) => el('i', { className: 'ph-face', textContent: name[0].toUpperCase(), style: { background: shade(name) } });
  const head = (title, ...more) => el('header', { className: 'ph-head' }, el('h2', { textContent: title }), ...more);
  const button = (text, on, className = '') => el('button', { type: 'button', textContent: text, className, on });
  // две половины: лёжа — рядом, стоя — друг под другом
  const halves = (name, left, right) => show(el('div', { className: `ph-app ${name}` }, el('div', { className: 'ph-left' }, left), el('div', { className: 'ph-right' }, right)));
  const number = (props) => el('input', { inputMode: 'numeric', autocomplete: 'off', ...props });
  const digits = (input) => Number.parseInt(String(input.value).replace(/\D/g, ''), 10) || 0;
  const needSim = () => el('div', { className: 'ph-empty' }, icon('sim'), el('b', { textContent: 'Нужна симка' }), el('p', { textContent: 'По номеру вас найдут, позвонят и переведут деньги. Первая бесплатно.' }), button('Выбрать симку', () => open('sim'), 'main'));
  const askBook = () => state.sim && tell({ do: 'book' });
  const people = (each, empty = 'Сейчас в игре никого с симкой. Позовите друга!') => {
    const list = state.book.filter((p) => !state.bans.includes(p.number));
    return list.length ? el('ul', { className: 'ph-list' }, list.map(each)) : el('p', { className: 'ph-hint', textContent: empty });
  };
  let talking = null, writing = null;

  const banks = createBanks({ state, send, tell, note, el, icon, money, tones, open, kit: { head, button, halves, number, digits, needSim, people, face, ago, show } });

  const bazaar = createBazaar({ state, send, note, el, money, tones, open, chatTo: (n, name) => (state.sim ? ((state.chats[n] ??= { name, list: [], at: Date.now() }), open('chat', n)) : (note('Нужна симка: возьмите её в телефоне', 3500), open('sim'))), kit: { head, button, number, digits, face, show } });

  // ---------- SIM ----------
  let op = null;
  function sim() {
    op ??= state.sim?.[0] ?? 0;
    const own = number({ placeholder: 'свой номер: 6 цифр', ariaLabel: 'Свой номер', maxLength: 6 }), price = el('small', { textContent: 'Или оставьте пустым: номер выберем сами' }), first = !state.sim;
    const buy = button('', () => {
      const n = own.value.replace(/\D/g, '');
      if (n && n.length !== 6) return note('В номере шесть цифр', 2500);
      tell({ do: 'sim', op, number: n || undefined });
    }, 'main');
    const cost = () => {
      const n = own.value.replace(/\D/g, ''), sum = simPrice(first, n.length === 6 ? n : undefined);
      buy.textContent = sum ? `Взять за ${money(sum)}` : 'Взять бесплатно';
      price.textContent = n.length === 6 ? (niceNumber(n) ? 'Красивый номер' : 'Обычный номер') : 'Или оставьте пустым: номер выберем сами';
    };
    own.oninput = cost;
    cost();
    halves('sim', [head('SIM'), state.sim ? el('div', { className: 'ph-card', style: { background: OPERATORS[state.sim[0]].color } }, el('small', { textContent: OPERATORS[state.sim[0]].title }), el('b', { textContent: showNumber(state.sim[1]) }), el('span', { textContent: 'ваш номер' })) : el('p', { className: 'ph-hint', textContent: 'Без симки не работают переводы, сообщения и звонки.' })],
      [el('h3', { textContent: first ? 'Оператор' : `Сменить симку, от ${money(NEW_SIM)}` }), el('div', { className: 'ph-ops', role: 'radiogroup' }, OPERATORS.map((o, i) => el('button', { type: 'button', role: 'radio', ariaChecked: String(op === i), style: { '--c': o.color }, on: () => {
        op = i;
        sim();
      } }, el('b', { textContent: o.title }), el('small', { textContent: o.about })))), el('div', { className: 'ph-form' }, own, price, buy)]);
  }

  // ---------- «Хат»: сообщения ----------
  function chat(who) {
    if (!state.sim) return show(el('div', { className: 'ph-app one' }, head('Хат'), needSim()));
    talking = who ?? talking;
    const names = Object.entries(state.chats).filter(([n]) => !state.bans.includes(n)).sort((a, b) => b[1].at - a[1].at), known = new Set(names.map(([n]) => n));
    const row = (n, name, text, fresh) => el('li', {}, el('button', { type: 'button', ariaPressed: String(n === talking), on: () => chat(n) }, face(name), el('div', {}, el('b', { textContent: name }), el('small', { textContent: text })), !!fresh && el('em', { textContent: fresh })));
    const list = el('ul', { className: 'ph-list' }, names.map(([n, c]) => row(n, c.name, `${c.list.at(-1)?.mine ? 'Вы: ' : ''}${c.list.at(-1)?.text ?? ''}`, c.fresh)), state.book.filter((p) => !known.has(p.number) && !state.bans.includes(p.number)).map((p) => row(p.number, p.name, 'в игре')));
    if (!list.children.length) list.append(el('p', { className: 'ph-hint', textContent: 'Писать можно тем, кто сейчас в игре. Пока никого, позовите друга!' }));
    const left = [head('Хат'), list], wide = matchMedia('(orientation: landscape)').matches;
    if (!talking) return halves('chat', left, el('p', { className: 'ph-hint', textContent: 'Переписка хранится только на этом телефоне.' }));
    const person = state.chats[talking] ?? state.book.find((p) => p.number === talking) ?? { name: 'Номер' }, here = state.chats[talking];
    if (here?.fresh) {
      here.fresh = 0;
      state.put('chats');
    }
    const input = el('input', { placeholder: 'Сообщение', maxLength: 120, autocomplete: 'off', enterKeyHint: 'send', ariaLabel: 'Сообщение' });
    const talk = el('div', { className: 'ph-talk' }, (here?.list ?? []).map((m) => el('p', { className: `${m.mine ? 'mine' : ''}${m.sum ? ' sum' : ''}${m.bad ? ' bad' : ''}` }, m.text, el('small', { textContent: m.bad ? 'не доставлено' : when(m.at) }))));
    const right = [el('header', { className: 'ph-head' }, el('button', { type: 'button', className: 'ph-less', ariaLabel: 'К списку', on: () => {
      talking = null;
      chat();
    } }, icon('back')), el('h2', { textContent: person.name }), el('button', { type: 'button', ariaLabel: 'Позвонить', on: () => ring(talking, person.name) }, icon('call')), el('button', { type: 'button', ariaLabel: 'Перевести деньги', textContent: '₸', on: () => open('kaspi', { number: talking, name: person.name }) }), el('button', { type: 'button', ariaLabel: 'Больше не беспокоить', textContent: '⊘', on: () => ban(talking, person.name) })),
      talk, el('form', { className: 'ph-write', onsubmit: (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        const key = Date.now();
        state.say(talking, person.name, text, true, { key });
        tell({ do: 'sms', number: talking, text, key });
        chat();
      } }, input, el('button', { type: 'submit', ariaLabel: 'Отправить' }, icon('send', true)))];
    halves(`chat${talking ? ' deep' : ''}`, left, right);
    talk.scrollTop = 1e6;
    if (wide && !matchMedia('(pointer: coarse)').matches) input.focus();
  }
  function ban(n, name) {
    state.bans = [...new Set([...state.bans, n])].slice(-100);
    state.put('bans');
    tell({ do: 'ban', number: n });
    delete state.chats[n];
    state.put('chats');
    talking = null;
    note(`${name} больше не напишет и не позвонит`, 3000);
    chat();
  }

  // ---------- звонки ----------
  function calls() {
    if (!state.sim) return show(el('div', { className: 'ph-app one' }, head('Звонки'), needSim()));
    const own = number({ placeholder: 'Номер: 6 цифр', ariaLabel: 'Номер', maxLength: 6 });
    halves('calls', [head('Звонки'), el('div', { className: 'ph-form' }, own, button('Позвонить', () => (own.value.length === 6 ? ring(own.value, state.chats[own.value]?.name ?? 'Номер') : own.focus()), 'main')), el('p', { className: 'ph-hint', textContent: `Ваш номер ${showNumber(state.sim[1])}. Говорите голосом: оба телефона спросят разрешение на микрофон.` }),
      state.bans.length > 0 && button(`Чёрный список: ${state.bans.length}. Очистить`, () => {
        for (const n of state.bans) tell({ do: 'ban', number: n, off: true });
        state.bans = [];
        state.put('bans');
        calls();
      })],
    [el('h3', { textContent: 'Сейчас в игре' }), people((p) => el('li', {}, el('button', { type: 'button', on: () => ring(p.number, p.name) }, face(p.name), el('div', {}, el('b', { textContent: p.name }), el('small', { textContent: `${OPERATORS[p.op].title}, ${showNumber(p.number)}` })), icon('call'))))]);
  }

  // ---------- «Сурет»: лента фотографий ----------
  const places = () => [...Object.entries(VENUE_PHOTOS).filter(([id]) => !SKIP.includes(id)), ...Object.values(GROUPS).flatMap((g) => Object.entries(g))];
  const picture = ({ place, car, tone }) => el('div', { className: 'ph-pic', style: { '--tone': TONES[tone] ?? 'none' } }, el('img', { src: `img/places/${place}.webp`, alt: '', loading: 'lazy' }), car && el('img', { className: 'car', src: `img/cars/${car}.png`, alt: '', loading: 'lazy' }));
  function suret() {
    if (writing) return compose();
    const all = Object.assign({}, VENUE_PHOTOS, ...Object.keys(TOWNS).flatMap((id) => Object.values(groupsOf(id)))), posts = state.posts;
    show(el('div', { className: 'ph-app one suret' }, head('Сурет', button('＋ Пост', () => {
      const near = drive.nearPhoto?.();
      writing = { place: near ?? places()[0][0], car: drive.kind ?? null, tone: 0, text: '' };
      suret();
    }, 'main')), !posts ? el('p', { className: 'ph-hint', textContent: 'Загружаем…' }) : !posts.length ? el('p', { className: 'ph-hint', textContent: 'Пока ни одного фото. Выложите первое: ваша машина у любимого места.' }) : el('div', { className: 'ph-feed' }, posts.map((m) => el('article', {}, el('div', { className: 'ph-by' }, face(m.name), el('b', { textContent: m.name }), el('small', { textContent: `${all[m.place] ?? 'Казахстан'} · ${ago(m.at)}` })), picture(m),
      el('div', { className: 'ph-acts' }, el('button', { type: 'button', ariaLabel: 'Нравится', ariaPressed: String(m.liked), disabled: m.mine, on: () => {
        if (m.liked) return;
        m.liked = true;
        m.likes++;
        tell({ do: 'heart', id: m.id });
        suret();
      } }, icon('heart', m.liked), ` ${m.likes}`), !m.mine && el('button', { type: 'button', textContent: 'Пожаловаться', on: () => {
        tell({ do: 'flag', id: m.id });
        state.posts = state.posts.filter((p) => p !== m);
        suret();
      } })), m.text && el('p', { textContent: m.text }))))));
  }
  function compose() {
    const text = el('input', { placeholder: 'Подпись', maxLength: 120, value: writing.text, oninput: (e) => (writing.text = e.target.value) }), pick = (key, options, value) => el('select', { ariaLabel: key === 'place' ? 'Место' : 'Машина', onchange: (e) => {
      writing[key] = e.target.value || null;
      compose();
    } }, options.map(([id, title]) => el('option', { value: id, textContent: title, selected: id === (value ?? '') })));
    const seen = new Set(), list = places().filter(([id]) => !seen.has(id) && seen.add(id));
    halves('suret', [picture(writing)], [head('Новый пост'), el('div', { className: 'ph-form' }, pick('place', list, writing.place), pick('car', [['', 'Без машины'], ...Object.entries(CARS).map(([id, c]) => [id, c.title])], writing.car),
      el('div', { className: 'row' }, ['Как есть', 'Ярче', 'Плёнка', 'Ч/б'].map((title, i) => el('button', { type: 'button', role: 'radio', ariaChecked: String(writing.tone === i), textContent: title, on: () => {
        writing.tone = i;
        compose();
      } }))), text, button('Выложить', () => tell({ do: 'post', ...writing }), 'main'), button('Отмена', () => {
        writing = null;
        suret();
      }))]);
  }

  // ---------- «Әндер»: музыка ----------
  const shelf = createShelf();
  let tab = 'tube', songs = [], tube = null, tubes = [];
  const queue = () => (tab === 'mine' ? shelf.songs : SONGS);
  const radio = () => drive.radio;
  function playSong(song, list = queue()) {
    tube = null;
    songs = list;
    drive.play({ ...song, track: true });
    music();
  }
  function step(way) {
    const at = songs.findIndex((s) => s.id === radio().playing);
    if (songs.length) playSong(songs[(at + way + songs.length) % songs.length], songs);
  }
  const after = (id) => { // за клипом идут следующие из списка
    const at = tubes.findIndex((v) => v.id === id), ids = tubes.map((v) => v.id);
    return at < 0 ? [] : [...ids.slice(at + 1), ...ids.slice(0, at)];
  };
  function music() {
    const on = radio().track ? radio() : null, now = on && [...SONGS, ...shelf.songs].find((s) => s.id === on.playing), quiet = !on || on.paused;
    const left = tube ? [el('div', { className: 'ph-tube' }, el('iframe', { src: embedUrl(tube, after(tube.id)), allow: 'autoplay; encrypted-media; picture-in-picture', allowFullscreen: true, title: tube.title })), el('p', { className: 'ph-hint', textContent: 'Клип с YouTube играет, пока открыт этот экран. За рулём слушайте радио или «Мои» песни.' })]
      : [el('div', { className: 'ph-cover', style: { '--h': now?.hue ?? 255 } }, icon('note')), el('b', { className: 'ph-song', textContent: now?.title ?? 'Выберите песню' }), el('small', { textContent: now?.artist ?? 'играет и в машине, когда телефон убран' }), el('div', { className: 'ph-time' }, el('i', { style: { width: `${(on?.at ?? 0) * 100}%` } })),
        el('div', { className: 'ph-keys' }, el('button', { type: 'button', ariaLabel: 'Предыдущая', on: () => step(-1) }, icon('prev', true)), el('button', { type: 'button', className: 'big', ariaLabel: quiet ? 'Играть' : 'Пауза', on: () => {
          if (!now) return playSong(queue()[0] ?? SONGS[0]);
          if (quiet) radio().unpause();
          else radio().pause();
          drive.showRadio();
          music();
        } }, icon(quiet ? 'play' : 'pause', quiet)), el('button', { type: 'button', ariaLabel: 'Следующая', on: () => step(1) }, icon('next', true)))];
    const tabs = el('div', { className: 'ph-tabs', role: 'tablist' }, [['tube', 'Хиттер'], ['ours', 'Биттер'], ['mine', 'Мои']].map(([id, title]) => el('button', { type: 'button', role: 'tab', textContent: title, ariaSelected: String(tab === id), on: () => {
      tab = id;
      music();
    } })), button('Радио ›', () => open('radio')));
    const row = (song, on, active, drop) => el('li', {}, el('button', { type: 'button', ariaPressed: String(active), on }, active && icon('note'), el('div', {}, el('b', { textContent: song.title }), el('small', { textContent: song.artist }))), drop && el('button', { type: 'button', className: 'ph-drop', ariaLabel: `Убрать «${song.title}»`, textContent: '✕', on: drop }));
    let list;
    if (tab === 'tube') {
      const link = el('input', { placeholder: 'Своя ссылка на YouTube', autocomplete: 'off', ariaLabel: 'Ссылка на YouTube' });
      list = [el('form', { className: 'ph-write', onsubmit: (e) => {
        e.preventDefault();
        const found = parseYouTube(link.value.trim());
        if (!found) return note('Это не ссылка на YouTube', 2500);
        tube = { ...found, title: 'Видео по ссылке', artist: 'YouTube' };
        radio().pause();
        music();
      } }, link, el('button', { type: 'submit', ariaLabel: 'Включить' }, icon('play', true))), el('ul', { className: 'ph-list' }, tubes.map((v) => row({ title: v.title, artist: v.artist }, () => {
        tube = v;
        radio().pause();
        music();
      }, tube?.id === v.id)))];
    } else {
      const own = tab === 'mine' && el('label', { className: 'ph-add' }, el('input', { type: 'file', accept: 'audio/*', multiple: true, hidden: true, onchange: async (e) => {
        const bad = await shelf.add([...e.target.files]);
        if (bad) note(bad, 3500);
        music();
      } }), '＋ Добавить песни с телефона');
      list = [own, el('ul', { className: 'ph-list' }, queue().map((s) => row(s, () => playSong(s), s.id === now?.id, tab === 'mine' && (() => shelf.drop(s.id).then(music))))), tab === 'mine' && el('p', { className: 'ph-hint', textContent: 'Файлы остаются только на вашем телефоне, в интернет не уходят.' })];
    }
    halves('music', left, [tabs, ...list]);
    if (!tubes.length) fetch('library/media.json').then((r) => r.json()).then((d) => {
      tubes = d.music;
      if (tab === 'tube') music();
    }).catch(() => {});
  }

  // ---------- «Акции»: рекламодатели города ----------
  function ads() {
    const { paid, contact } = state.ads;
    show(el('div', { className: 'ph-app one' }, head('Акции'), el('div', { className: 'bk-shop' }, paid.map((a) => el('article', {}, a.image && el('img', { src: a.image, alt: '', loading: 'lazy' }), el('b', { textContent: a.title }), el('small', { textContent: a.text }),
      a.link && button('Открыть', () => window.open(a.link, '_blank', 'noopener'), 'main')))), contact && el('p', { className: 'ph-hint', textContent: `Реклама в игре: ${contact}` })));
  }

  const SCREENS = { ads, ...banks.screens, ...bazaar.screens, sim, chat, calls, suret, music };
  const answers = {
    book({ list }) {
      state.book = list;
      for (const p of list) if (state.chats[p.number]) state.chats[p.number].name = p.name;
      if (at === 'kaspi') banks.booked();
      else if (at === 'calls') calls();
      else if (at === 'chat' && !talking) chat();
    },
    sim(m) {
      if (m.error) return note(m.error, 3500);
      note('Симка работает', 2500);
      if (at === 'sim') sim();
    },
    sms(m) {
      if (!m.error) return;
      for (const c of Object.values(state.chats)) for (const one of c.list) if (one.key === m.key) one.bad = true;
      state.put('chats');
      note(m.error, 2500);
      if (at === 'chat') chat();
    },
    pay: (m) => banks.paid(m, at),
    bank: (m) => banks.answer(m, at),
    save(m) {
      note(m.error ?? (m.gain ? `Процент: +${money(m.gain)}` : 'Готово'), 3000);
      if (at === 'fridom') banks.screens.fridom();
    },
    posts({ list }) {
      state.posts = list;
      if (at === 'suret' && !writing) suret();
    },
    post(m) {
      if (m.error) return note(m.error, 3000);
      writing = null;
      tell({ do: 'posts' });
    },
  };
  let at = null;
  shelf.ready.then(() => at === 'music' && music());
  return {
    get talking() { return talking; },
    get busy() { return !!banks.making; }, // станок печатает: экран не перерисовываем
    open(id, arg) {
      const fresh = at !== id;
      at = id;
      if (fresh && ['kaspi', 'calls', 'chat'].includes(id)) askBook();
      if (fresh && id === 'suret') tell({ do: 'posts' });
      if (id === 'chat' && fresh && !arg) talking = null;
      SCREENS[id](arg);
    },
    leave(id) {
      at = null;
      if (id === 'music') tube = null;
      banks.leave();
      if (bazaar.ids.includes(id)) bazaar.leave();
    },
    ended() { step(1); },
    market: bazaar.answer,
    paid() { if (bazaar.ids.includes(at)) bazaar.again(); },
    tick(id) {
      if (id === 'auction') bazaar.tick();
      const line = document.querySelector('.ph-time i');
      if (id === 'music' && line) line.style.width = `${radio().at * 100}%`;
    },
    answer: (m) => answers[m.do]?.(m),
  };
}

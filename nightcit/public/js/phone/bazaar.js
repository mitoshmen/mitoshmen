// Объявления и аукцион в телефоне: «Көлік» — машины, «Шаңырақ» — жильё, «Бизнес», «Аукцион». Цены и правила — bazaar.js, продаёт сервер.
import { BUSINESS, classOf, CLASSES } from '../money.js';
import { quick, step, worth } from '../bazaar.js';
import { CARS } from '../drive/physics.js';
import { groupsOf } from '../drive/places.js';
import { CLASSES as HOUSES, HOMES } from '../flat/rules.js';
import { town as TOWN_ } from '../drive/towns.js';

const TYPE = { kolik: 'car', shanyraq: 'home', biznes: 'biz' }, NAME = { kolik: 'Көлік', shanyraq: 'Шаңырақ', biznes: 'Бизнес' };
export function createBazaar({ state, send, note, el, money, tones, open, chatTo, kit }) {
  const { head, button, show, digits, face } = kit;
  let at = null, data = null, tab = 'buy', cls = -1, cheap = false, seen = null, form = null, sure = '', until = 0, wait = false;
  const ask = (m) => send({ t: 'market', ...m });

  // ---------- что это за вещь ----------
  function about(type, what) {
    if (type === 'car') return { title: CARS[what].title, more: CARS[what].about, img: `img/cars/${what}.png`, tag: CLASSES[classOf(what)].title };
    if (type === 'home') return { title: HOMES[what].house || `ЖК «${groupsOf(HOMES[what].town)['Жилые комплексы'][HOMES[what].id]}»`, more: HOUSES[HOMES[what].cls], img: `img/places/${HOMES[what].id}.webp`, tag: HOUSES[HOMES[what].cls] };
    if (type === 'biz') return { title: BUSINESS[what].title, more: `${BUSINESS[what].text}. ${money(BUSINESS[what].hour)} в час`, img: `img/work/biz-${BUSINESS[what].id}.webp`, tag: `${money(BUSINESS[what].hour)} в час` };
    return { title: what, more: 'Красивый номер на вашу машину', plate: what, tag: 'Номер' };
  }
  const photo = (x) => (x.plate ? el('div', { className: 'bz-plate', textContent: x.plate }) : el('img', { src: x.img, alt: '', loading: 'lazy', width: 320, height: 200 }));
  const mine = (type) => {
    const o = data?.own ?? { cars: [], jk: -1, biz: 0 };
    return type === 'car' ? o.cars : type === 'home' ? (o.jk >= 0 ? [o.jk] : []) : BUSINESS.map((_, i) => i).filter((i) => o.biz >> i & 1);
  };
  const facts = (a) => (a.type === 'car' && a.year ? `${a.year} год · ${a.km} тыс. км` : about(a.type, a.what).tag);
  const cut = (a) => Math.round((1 - a.price / worth(a.type, a.what)) * 100);
  // дорогое подтверждают вторым нажатием
  function twice(key, text, act, cls_ = 'main') {
    return button(sure === key ? 'Точно? Нажмите ещё раз' : text, () => {
      if (wait) return;
      if (sure === key) {
        sure = '';
        wait = true;
        setTimeout(() => (wait = false), 2500);
        return act();
      }
      sure = key;
      draw();
      setTimeout(() => sure === key && ((sure = ''), draw()), 4000);
    }, cls_);
  }

  // ---------- объявления ----------
  function board(type) {
    let list = (data?.list ?? []).filter((a) => a.type === type);
    if (type !== 'biz' && cls >= 0) list = list.filter((a) => (type === 'car' ? classOf(a.what) : HOMES[a.what].cls) === cls);
    if (cheap) list = [...list].sort((a, b) => a.price - b.price);
    const names = type === 'car' ? CLASSES.map((c) => c.title) : type === 'home' ? HOUSES : [];
    return [
      el('div', { className: 'bz-bar' }, names.length > 0 && el('select', { ariaLabel: 'Класс', onchange: (e) => { cls = +e.target.value; draw(); } }, el('option', { value: -1, textContent: 'Все классы' }), names.map((t, i) => el('option', { value: i, textContent: t, selected: cls === i }))),
        el('button', { type: 'button', ariaPressed: String(cheap), textContent: 'Сначала дешевле', on: () => { cheap = !cheap; draw(); } }), type === 'home' && button('Новостройки', () => open('homes'))),
      data ? null : el('p', { className: 'ph-hint', textContent: 'Загружаем объявления…' }),
      data && !list.length && el('p', { className: 'ph-hint', textContent: 'Таких объявлений сейчас нет. Новые появляются каждый день' }),
      el('div', { className: 'bz-list' }, list.map((a) => {
        const x = about(type, a.what), off = cut(a);
        return el('button', { type: 'button', className: a.number !== undefined ? 'bz-card live' : 'bz-card', on: () => { seen = a.id; draw(); } }, photo(x), el('b', { textContent: x.title }), el('strong', { textContent: money(a.price) }), el('small', { textContent: facts(a) }), el('em', { textContent: a.number !== undefined ? 'Игрок онлайн' : off > 7 ? `Дешевле на ${off}%` : `${TOWN_.title}, сегодня` }));
      })),
      type === 'biz' && el('h3', { textContent: 'Открыть новый' }),
      type === 'biz' && el('div', { className: 'bz-list' }, BUSINESS.map((b, i) => mine('biz').includes(i) ? null : el('div', { className: 'bz-card' }, photo(about('biz', i)), el('b', { textContent: b.title }), el('strong', { textContent: money(b.price) }), el('small', { textContent: `${money(b.hour)} в час` }), twice(`new${i}`, 'Купить', () => send({ t: 'trade', do: 'biz', i }))))),
    ];
  }
  function one(a) {
    const x = about(a.type, a.what), off = cut(a), home = a.type === 'home' && data.own.jk >= 0, sum = home ? Math.max(0, a.price - quick('home', data.own.jk)) : a.price, own = mine(a.type).includes(a.what);
    return [
      el('div', { className: 'bz-one' }, el('div', { className: 'bz-pic' }, photo(x)), el('div', {}, el('h3', { textContent: x.title }), el('strong', { textContent: money(a.price) }),
        el('small', { textContent: `${off > 0 ? `на ${off}% дешевле нового` : off < 0 ? `на ${-off}% дороже нового` : 'как новое'} · ${facts(a)}` }),
        el('p', { textContent: a.text ? `${a.text}.` : `${x.more}.` }), el('div', { className: 'bz-who' }, face(a.name), el('span', { textContent: a.name }), el('small', { textContent: a.number !== undefined ? 'игрок, сейчас в городе' : `${TOWN_.title}, в ${String(a.at).padStart(2, '0')}:00` })),
        home && el('small', { textContent: `Ваше нынешнее жильё зачтут за ${money(quick('home', data.own.jk))}` }),
        el('div', { className: 'bz-acts' }, own ? button('Такое у вас уже есть', () => {}, '') : twice(a.id, state.coins < sum ? `Не хватает ${money(sum - state.coins)}` : `Купить за ${money(sum)}`, () => ask({ do: 'buy', id: a.id })), a.number && button('Написать', () => chatTo(a.number, a.name)), button('Назад', () => { seen = null; draw(); })))),
    ];
  }

  // ---------- своё: объявление, выкуп, аукцион ----------
  function stuff(type) {
    const list = mine(type).filter((w) => worth(type, w));
    return [
      !list.length && el('p', { className: 'ph-hint', textContent: { car: 'Купленных машин пока нет. Стартовые машины не продаются', home: 'Своего жилья пока нет', biz: 'Своего бизнеса пока нет' }[type] }),
      el('div', { className: 'bz-own' }, list.map((what) => {
        const x = about(type, what), ad = data.mine.find((a) => a.type === type && a.what === what), key = `${type}${what}`, input = form === key && kit.number({ value: worth(type, what), ariaLabel: 'Цена', maxLength: 9 });
        return el('article', {}, photo(x), el('div', {}, el('b', { textContent: x.title }), el('small', { textContent: ad ? `Объявление висит: ${money(ad.price)}` : `Новое стоит ${money(worth(type, what))}` }),
          input && el('div', { className: 'bz-acts' }, input, button('Опубликовать', () => (ask({ do: 'sell', type, what, price: digits(input) }), (form = null)), 'main')),
          el('div', { className: 'bz-acts' }, ad ? button('Снять', () => ask({ do: 'drop', id: ad.id })) : !input && button('Объявление', () => { form = key; draw(); }, 'main'),
            twice(`q${key}`, `Срочно за ${money(quick(type, what))}`, () => ask({ do: 'fast', type, what }), ''), type !== 'home' && twice(`a${key}`, 'На аукцион', () => ask({ do: 'put', type, what }), ''))));
      })),
      list.length > 0 && el('p', { className: 'ph-hint', textContent: 'Объявление видят все игроки города, пока вы в игре. Срочный выкуп — сразу, но на 30% дешевле.' }),
    ];
  }
  function market() {
    const type = TYPE[at], a = seen && data?.list.find((o) => o.id === seen), scroll = document.querySelector('.ph-view')?.scrollTop ?? 0;
    if (seen && !a) seen = null;
    show(el('div', { className: `ph-app one bazaar ${at}` }, head(NAME[at], el('b', { className: 'bz-cash', textContent: money(state.coins) })), a ? one(a) : [
      el('div', { className: 'ph-tabs' }, [['buy', 'Купить'], ['own', 'Мои']].map(([id, title]) => el('button', { type: 'button', ariaSelected: String(tab === id), textContent: title, on: () => { tab = id; draw(); } }))),
      ...(tab === 'own' && data ? stuff(type) : board(type)),
    ]));
    const view = document.querySelector('.ph-view');
    if (view) view.scrollTop = a ? 0 : scroll;
  }

  // ---------- аукцион ----------
  const clockOf = () => Math.max(0, Math.ceil((until - performance.now()) / 1000));
  function auction() {
    const l = data?.lot, top = l && state.me()?.id === l.top;
    const wares = ['car', 'biz'].flatMap((type) => mine(type).filter((w) => worth(type, w)).map((what) => ({ type, what })));
    show(el('div', { className: 'ph-app one bazaar auction' }, head('Аукцион', el('b', { className: 'bz-cash', textContent: money(state.coins) })),
      l ? el('div', { className: `bz-lot${top ? ' top' : ''}` }, el('div', { className: 'bz-pic' }, photo(about(l.type, l.what))), el('div', {}, el('small', { textContent: l.name ? `Продаёт ${l.name}` : 'Лот города' }), el('h3', { textContent: about(l.type, l.what).title }), el('small', { textContent: `${about(l.type, l.what).tag} · новое ${money(l.full)}` }),
        el('div', { className: 'bz-price' }, el('strong', { textContent: money(l.price) }), el('time', { textContent: `${clockOf()} с` })), el('i', { className: 'bz-time' }, el('i', { style: { scale: `${Math.min(1, clockOf() / 75)} 1` } })),
        el('p', { textContent: top ? 'Ваша ставка первая' : l.bids ? `Ведёт ${l.leader}, ставок: ${l.bids}` : 'Ставок ещё нет' }),
        button(top ? 'Ждём остальных' : `Поставить ${money(l.bids ? l.price + step(l.price) : l.price)}`, () => !top && ask({ do: 'bid', lot: l.id }), top ? '' : 'main')))
        : el('div', { className: 'ph-empty' }, el('b', { textContent: data ? 'Следующий лот вот-вот' : 'Заходим в зал…' }), el('p', { textContent: 'Машины, бизнес и красивые номера. Торги идут минуту с небольшим' })),
      wares.length > 0 && el('h3', { textContent: data?.queue ? `Выставить своё · в очереди ${data.queue}` : 'Выставить своё' }),
      wares.length > 0 && el('div', { className: 'bz-row' }, wares.map(({ type, what }) => twice(`a${type}${what}`, about(type, what).title, () => ask({ do: 'put', type, what }), '')))));
  }
  function draw() {
    if (!at) return;
    if (at === 'auction') auction();
    else if (!document.activeElement?.matches?.('.bazaar input')) market();
  }
  const word = (m) => about(m.type, m.what).title;
  const says = {
    list(m) {
      data = { own: m.own, mine: m.mine, list: m.list, lot: m.lot, queue: m.queue };
      if (m.lot) until = performance.now() + m.lot.left;
      draw();
    },
    lot(m) {
      if (!data) return;
      Object.assign(data, { lot: m.lot, queue: m.queue });
      if (m.lot) until = performance.now() + m.lot.left;
      if (at === 'auction') draw();
    },
    buy(m) { tones.sent(); seen = null; note(`${word(m)}: теперь ваше! ${m.type === 'car' ? 'Машина ждёт в гараже' : m.type === 'home' ? 'Ключи у вас, можно заезжать' : 'Касса уже копится'}`, 5000); },
    fast(m) { tones.came(); note(`Продали сразу: +${money(m.sum)}`, 4000); },
    sell() { tones.sent(); note('Объявление видят все игроки города', 3500); },
    drop() { note('Объявление снято', 2500); },
    put(m) { tones.sent(); note(m.turn > 1 ? `Лот в очереди, перед вами ${m.turn - 1}` : 'Лот следующий', 3500); },
    bid() { tones.tap(); },
    beaten(m) { note(`Вашу ставку перебили: ${m.name}, ${money(m.sum)}`, 3500); },
    sold(m) { tones.came(); note(`${word(m)}: продано! ${m.name} платит ${money(m.sum)}`, 6000); },
    unsold(m) { note(`${word(m)}: на аукционе не купили, вещь осталась у вас`, 5000); },
    won(m) { tones.came(); note(`Аукцион ваш: ${word(m)} за ${money(m.sum)}`, 6000); },
    broke() { note('Лот не отдали: на карте уже не хватало денег', 5000); },
  };
  const enter = (id) => {
    if (at !== id) seen = form = null, tab = 'buy', cls = -1, sure = '';
    if (!at) ask({ do: 'look', on: true });
    at = id;
    draw();
  };
  return {
    ids: ['kolik', 'shanyraq', 'biznes', 'auction'],
    screens: Object.fromEntries(['kolik', 'shanyraq', 'biznes', 'auction'].map((id) => [id, () => enter(id)])),
    leave() {
      if (at) ask({ do: 'look', on: false });
      at = null;
    },
    again() { if (at) ask({ do: 'look', on: true }); }, // деньги или вещи сменились
    tick() {
      if (at !== 'auction' || !data?.lot) return;
      const left = clockOf(), time = document.querySelector('.bz-price time'), line = document.querySelector('.bz-time i');
      if (time) time.textContent = left ? `${left} с` : 'Продано';
      if (line) line.style.scale = `${Math.min(1, left / 75)} 1`;
    },
    answer(m) {
      wait = false;
      if (m.error) return tones.bad(), note(m.error, 4000);
      says[m.do]?.(m);
    },
  };
}

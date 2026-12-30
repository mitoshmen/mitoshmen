// Два банка и магазин техники на экране телефона. Правила и цены — ../bank.js, решает всегда сервер.
import { ITEMS, has } from '../wardrobe.js';
import { BANKS, CASH, DESIGN, PHONES, WAYS, backOf, owes, partOf, tipOf, today } from '../bank.js';
import { DAY, RATE, SEND_MAX, TOP, grown, showNumber } from './rules.js';

const pic = (name) => `img/bank/${name}.webp`;

export function createBanks({ state, send, tell, note, el, icon, money, tones, open, kit }) {
  const { head, button, halves, number, digits, needSim, people, face, ago } = kit;
  const tab = { kaspi: 'send', fridom: 'save' };
  let paying = null, wait = false, making = null, how = 'card';
  const act = (what, more) => tell({ do: 'bank', act: what, ...more });

  // ---------- карта: рисунок из Blender, имя и цифры поверх ----------
  function plastic(bank, card = state.cards?.[bank], shown = true) {
    const [design, tail] = card ?? [0, '••••'];
    return el('div', { className: `bk-card ${bank}-${design}${card ? '' : ' none'}` }, el('img', { src: pic(`${bank}-${design}`), alt: '', width: 720, height: 456, decoding: 'async' }),
      el('b', { textContent: BANKS[bank].title }), el('span', { textContent: `••••  ••••  ••••  ${tail}` }), shown && el('em', { textContent: state.me()?.name ?? '' }));
  }
  const tabs = (bank, list, draw) => el('div', { className: 'ph-tabs', role: 'tablist' }, list.map(([id, title]) => el('button', { type: 'button', role: 'tab', textContent: title, ariaSelected: String(tab[bank] === id), on: () => {
    tab[bank] = id;
    tones.tap();
    draw();
  } })));
  // выбор рисунка и выпуск
  function cards(bank) {
    const mine = state.cards?.[bank];
    if (!state.sim) return needSim();
    return [el('h3', { textContent: mine ? 'Сменить рисунок' : 'Выберите карту' }), el('div', { className: 'bk-pick' }, BANKS[bank].cards.map((c, i) => el('button', { type: 'button', disabled: mine?.[0] === i, on: () => {
      if (wait) return;
      wait = true;
      act('card', { bank, design: i });
    } }, el('img', { src: pic(`${bank}-${i}`), alt: '', loading: 'lazy' }), el('b', { textContent: c.title }), el('small', { textContent: mine?.[0] === i ? 'ваша' : mine ? money(DESIGN) : 'бесплатно' })))),
    el('p', { className: 'ph-hint', textContent: 'Карту напечатает станок, это пара секунд. Карта игровая: настоящие номера и коды здесь не нужны.' })];
  }
  // станок печатает карту и выталкивает её из щели
  function make(bank, design, price) {
    const words = el('b', { textContent: 'Станок греется…', role: 'status' }), card = plastic(bank, [design, state.cards?.[bank]?.[1] ?? '0000']);
    const done = button('Забрать карту', () => {
      making = null;
      tab[bank] = bank === 'kaspi' ? 'send' : 'save';
      open(bank);
    }, 'main');
    done.disabled = true;
    making = bank;
    kit.show(el('div', { className: `ph-app one bk-make ${bank}` }, el('div', { className: 'bk-press' }, el('img', { src: pic('machine'), alt: '', width: 778, height: 380 }), el('div', { className: 'bk-slot' }, card)), words, el('small', { textContent: price ? `Новый рисунок: ${money(price)}` : 'Выпуск бесплатный' }), done));
    tones.print();
    [[600, 'Печатаем рисунок…'], [2100, 'Наносим номер и имя…'], [2850, 'Готово, забирайте!']].forEach(([ms, text], i) => setTimeout(() => {
      words.textContent = text;
      if (i === 2) done.disabled = false;
    }, ms));
  }

  // ---------- «Каспий» ----------
  function kaspi(to) {
    if (to?.number) paying = to;
    else if (to) tab.kaspi = to;
    const due = today(state.plans);
    halves('kaspi', [head('Каспий'), plastic('kaspi'), el('div', { className: 'bk-sum' }, el('b', { textContent: money(state.coins) }), el('small', { textContent: state.sim ? `номер ${showNumber(state.sim[1])}` : 'без номера' })), due > 0 && el('p', { className: 'ph-hint', textContent: `Завтра спишем по рассрочке ${money(due)}` })],
      [tabs('kaspi', [['send', 'Перевод'], ['red', 'Red'], ['log', 'Выписка'], ['card', 'Карта']], kaspi), tab.kaspi === 'log' ? log() : tab.kaspi === 'red' ? red() : tab.kaspi === 'card' ? cards('kaspi') : transfer()]);
  }
  const log = () => (state.history.length ? el('ul', { className: 'ph-list ph-log' }, state.history.map(([why, sum, at]) => el('li', {}, el('div', {}, el('b', { textContent: why }), el('small', { textContent: ago(at) })), el('strong', { className: sum > 0 ? 'plus' : '', textContent: `${sum > 0 ? '+' : '−'}${money(Math.abs(sum))}` }))))
    : el('p', { className: 'ph-hint', textContent: 'Здесь появятся заработок, покупки и переводы.' }));
  function transfer() {
    if (!state.sim) return needSim();
    if (!paying) {
      const by = number({ placeholder: 'номер: 6 цифр', ariaLabel: 'Номер получателя', maxLength: 8 });
      return [el('form', { className: 'ph-form bk-by', onsubmit: (e) => {
        e.preventDefault();
        const n = by.value.replace(/\D/g, '');
        if (n.length !== 6) return note('В номере шесть цифр', 2500);
        if (n === state.sim[1]) return note('Это ваш номер', 2500);
        kaspi(state.book.find((p) => p.number === n) ?? { number: n, name: showNumber(n) });
      } }, by, el('button', { type: 'submit', className: 'main', textContent: 'Далее' })), el('h3', { textContent: 'Или выберите' }), people((p) => el('li', {}, el('button', { type: 'button', on: () => kaspi(p) }, face(p.name), el('div', {}, el('b', { textContent: p.name }), el('small', { textContent: showNumber(p.number) })))))];
    }
    const sum = number({ placeholder: '0', ariaLabel: 'Сумма', maxLength: 7, className: 'ph-sum' });
    return el('form', { className: 'ph-form', onsubmit: (e) => {
      e.preventDefault();
      if (!wait && digits(sum)) wait = !!tell({ do: 'pay', number: paying.number, sum: digits(sum) });
    } }, el('button', { type: 'button', className: 'ph-who', on: () => {
      paying = null;
      kaspi();
    } }, face(paying.name), el('div', {}, el('b', { textContent: paying.name }), el('small', { textContent: 'другой получатель' }))), sum,
    el('div', { className: 'row' }, [1000, 5000, 20000, 100000].map((n) => button(n.toLocaleString('ru-RU'), () => (sum.value = n)))), el('button', { type: 'submit', className: 'main', textContent: 'Перевести' }), el('small', { textContent: `Без комиссии, до ${money(SEND_MAX)} за раз` }));
  }
  function red() {
    const line = ([id, way]) => {
      const used = owes(state.plans, id);
      return el('div', { className: `bk-limit ${id}` }, el('b', { textContent: way.title }), el('small', { textContent: `${way.parts} платежей, без переплаты` }), el('strong', { textContent: money(way.top - used) }), el('i', { style: { '--n': `${(used / way.top) * 100}%` } }));
    };
    return [el('div', { className: 'bk-limits' }, Object.entries(WAYS).map(line)), state.plans.length ? el('ul', { className: 'ph-list ph-log' }, state.plans.map((p, i) => el('li', {}, el('div', {}, el('b', { textContent: p[1] }), el('small', { textContent: `осталось ${money(p[2])}, завтра ${money(partOf(p))}` })), button('Закрыть', () => act('clear', { i }))))) : el('p', { className: 'ph-hint', textContent: 'Рассрочек нет. Red — три платежа, рассрочка — двенадцать, раз в сутки. Не хватило денег в день платежа: остаток растёт на 2%.' }), button('Выбрать телефон в «Сулпаке»', () => open('sulpak'), 'main')];
  }

  // ---------- Freedom ----------
  function fridom(to) {
    if (to) tab.fridom = to;
    const have = state.save?.[0] ?? 0, gain = grown(state.save, Date.now());
    halves('fridom', [head('Freedom'), plastic('fridom'), el('div', { className: 'bk-sum' }, el('b', { textContent: money(have + gain) }), el('small', { textContent: gain ? `на вкладе, набежало +${money(gain)}` : `вклад, ${String(RATE * 100).replace('.', ',')}% каждый час` }))],
      [tabs('fridom', [['save', 'Вклад'], ['loan', 'Кредит'], ['card', 'Карта']], fridom), tab.fridom === 'card' ? cards('fridom') : tab.fridom === 'loan' ? loan() : saving(have, gain)]);
  }
  function saving(have, gain) {
    const sum = number({ placeholder: 'Сумма', ariaLabel: 'Сумма', maxLength: 9 }), go = (sign) => () => (digits(sum) ? tell({ do: 'save', sum: sign * digits(sum) }) : sum.focus());
    return [el('h3', { textContent: `На карте ${money(state.coins)}` }), el('div', { className: 'ph-form' }, sum, el('div', { className: 'row' }, button('Всё', () => (sum.value = state.coins)), button('Половину', () => (sum.value = Math.floor(state.coins / 2))), have + gain > 0 && button('Весь вклад', () => (sum.value = have + gain))),
      button('Положить', go(1), 'main'), button('Снять', go(-1))), el('p', { className: 'ph-hint', textContent: `Процент идёт и когда вы не в игре, но не больше чем за ${DAY} ч и не больше чем с ${money(TOP)}. Каждое пополнение или снятие начинает час заново.` })];
  }
  function loan() {
    if (state.debt > 0) return el('div', { className: 'ph-form' }, el('h3', { textContent: 'Осталось вернуть' }), el('div', { className: 'bk-sum' }, el('b', { textContent: money(state.debt) })), el('small', { textContent: 'Четверть любого заработка уходит в банк сама' }), button('Погасить сейчас', () => send({ t: 'trade', do: 'repay' }), 'main'));
    if (!state.cards?.fridom) return [el('p', { className: 'ph-hint', textContent: 'Кредит деньгами дают по карте Freedom.' }), button('Выпустить карту', () => fridom('card'), 'main')];
    return [el('h3', { textContent: 'Сколько нужно' }), el('div', { className: 'bk-cash' }, CASH.map((n) => el('button', { type: 'button', on: () => act('loan', { sum: n }) }, el('b', { textContent: money(n) }), el('small', { textContent: `вернуть ${money(backOf(n))}` })))), el('p', { className: 'ph-hint', textContent: 'Деньги приходят сразу. Возвращается сам: четверть с каждого заработка.' })];
  }

  const ways = (draw) => el('div', { className: 'ph-tabs', role: 'radiogroup', ariaLabel: 'Как платить' }, [['card', 'Картой'], ['red', 'Red ×3'], ['plan', 'Рассрочка ×12']].map(([id, title]) => el('button', { type: 'button', role: 'radio', ariaChecked: String(how === id), ariaSelected: String(how === id), textContent: title, on: () => {
    how = id;
    draw();
  } })));
  const priceTag = (price) => (how === 'card' ? money(price) : `${money(Math.ceil(price / WAYS[how].parts))} × ${WAYS[how].parts}`);

  // ---------- «Киім»: одежда ----------
  const FREE = ['Городская', 'Костюм', 'Ұлттық'], DYES = [0x3aa6ff, 0xc2334d, 0x1f8a63, 0x6a48b8, 0xe9e5dc, 0x23242c];
  function kiim() {
    const look = state.me()?.look;
    if (!look) return;
    const put = (more) => send({ t: 'wear', do: 'look', look: { ...look, ...more } });
    const seen = document.querySelector('.kiim')?.scrollTop ?? 0;
    kit.show(el('div', { className: 'ph-app one kiim' }, head('Киім'), ways(kiim),
      el('div', { className: 'bk-dyes', role: 'radiogroup', ariaLabel: 'Цвет' }, DYES.map((c, i) => el('button', { type: 'button', role: 'radio', ariaChecked: String(look.color === c), ariaLabel: `Цвет ${i + 1}`, style: { background: `#${c.toString(16).padStart(6, '0')}` }, on: () => put({ color: c }) }))),
      el('div', { className: 'ph-tabs' }, FREE.map((t, i) => el('button', { type: 'button', ariaSelected: String(look.outfit === i), textContent: t, on: () => put({ outfit: i }) })), el('button', { type: 'button', ariaSelected: String(look.hat === 1), textContent: 'Тақия', on: () => put({ hat: look.hat === 1 ? 0 : 1 }) })),
      el('div', { className: 'bk-shop' }, ITEMS.map((it, i) => {
        const own = has(state.wear, i), on = look[it.slot] === it.v;
        return el('article', { className: on ? 'now' : '' }, el('img', { src: `img/wear/${look.g ? 'f' : 'm'}-${it.id}.webp`, alt: '', width: 300, height: 360, loading: 'lazy' }), el('b', { textContent: it.titles[look.g] }), el('small', { textContent: (look.g && it.aboutF) || it.about }),
          button(on ? 'Снять' : own ? 'Надеть' : priceTag(it.price), () => (own ? put({ [it.slot]: on ? 0 : it.v }) : send({ t: 'wear', do: 'buy', i, how })), own ? '' : 'main'));
      }))));
    document.querySelector('.kiim').scrollTop = seen; // остаёмся там, где листали
  }

  // ---------- «Сулпак»: телефоны ----------
  function sulpak() {
    const [now, mask] = state.phone;
    kit.show(el('div', { className: 'ph-app one sulpak' }, head('Сулпак'), el('p', { className: 'ph-hint', textContent: 'На хорошем телефоне заказы видно раньше: такси и доставка платят больше.' }),
      ways(sulpak), el('div', { className: 'bk-shop' }, PHONES.map((p, i) => {
        const own = (mask >> i) & 1;
        return el('article', { className: now === i ? 'now' : '' }, el('img', { src: pic(p.id), alt: '', width: 480, height: 500, loading: 'lazy' }), el('b', { textContent: p.title }), el('small', { textContent: p.about }), el('span', { textContent: `+${Math.round(p.tip * 100)}% к заказам` }),
          button(now === i ? 'В руках' : own ? 'Взять в руки' : priceTag(p.price), () => now !== i && act('phone', { i, how }), own ? '' : 'main'));
      }))));
  }

  return {
    screens: { kaspi, fridom, sulpak, kiim },
    leave() { paying = null; wait = false; making = null; },
    get making() { return making; },
    booked: () => tab.kaspi === 'send' && !paying && !making && kaspi(),
    paid(m, at) {
      wait = false;
      if (m.error) return tones.bad(), note(m.error, 3500);
      tones.sent();
      state.say(m.number, m.name, `Перевод ${money(m.sum)}`, true, { sum: m.sum });
      note(`${m.name}: перевод ${money(m.sum)} дошёл`, 3000);
      paying = null;
      if (at === 'kaspi') kaspi();
    },
    answer(m, at) {
      wait = false;
      if (m.error) return tones.bad(), note(m.error, 4000);
      if (m.act === 'card') return at === m.bank && make(m.bank, state.cards[m.bank][0], m.price);
      tones[m.act === 'loan' ? 'came' : 'sent']();
      if (m.act === 'phone') note(m.price ? `${PHONES[m.i].title} ваш: +${Math.round(tipOf(state.phone) * 100)}% к заказам` : 'Телефон в руках', 3000);
      else note(m.act === 'loan' ? `Кредит на карте: +${money(m.sum)}` : 'Рассрочка закрыта', 3000);
    },
  };
}

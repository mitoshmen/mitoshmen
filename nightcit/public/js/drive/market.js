// Автосалон в гараже и свой бизнес: цены, кредит, тест-драйв, касса. Считает и продаёт сервер (lib/room.js, trade).
import { BACK, BOSS, BUSINESS, CLASSES, FREE, GROW, bossed, classOf, fillTime, firstPay, growPrice, hourOf, income, levelOf, loanFor, ownsCar, perHour, priceOfCar, tg } from '../money.js';
import { CARS } from './physics.js';
import { TOWN } from './towns.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const TEST = 5 * 60; // секунд на тест-драйве

export function createMarket({ who, send, note, sound, choice, start, look, home }) {
  let wait = false, till = 0, sure = 0;
  const me = () => ({ coins: 0, debt: 0, cars: [], biz: [0, 0], ...who() });
  const mine = (kind = choice.kind) => ownsCar(me().cars ?? [], kind);
  // порядок в салоне: сначала свои, дальше от дешёвых к дорогим
  const order = () => Object.keys(CARS).sort((a, b) => mine(b) - mine(a) || priceOfCar(a) - priceOfCar(b));
  const ask = (m) => {
    wait = true;
    send({ t: 'trade', ...m });
    setTimeout(() => (wait = false), 4000);
  };
  // второе нажатие подтверждает
  function twice(button, act) {
    if (button.dataset.sure) {
      delete button.dataset.sure;
      return act();
    }
    const text = button.textContent;
    button.dataset.sure = '1';
    button.textContent = 'Точно? Нажмите ещё раз';
    clearTimeout(sure);
    sure = setTimeout(() => button.dataset.sure && (delete button.dataset.sure, (button.textContent = text)), 3500);
  }

  // ---------- гараж ----------
  function tags() {
    for (const b of $('garage-cars').children) {
      const { kind } = b.dataset, own = mine(kind);
      b.dataset.own = String(own);
      b.querySelector('small').textContent = own ? 'Ваша' : tg(priceOfCar(kind));
    }
  }
  function garage() {
    const p = me(), { kind } = choice, own = mine(), price = priceOfCar(kind);
    tags();
    if ($('garage-go').ariaBusy !== 'true') $('garage-go').textContent = own ? 'Поехали' : `Купить за ${tg(price)}`;
    delete $('garage-go').dataset.sure;
    delete $('garage-sell').dataset.sure;
    $('garage-tune').hidden = !own;
    $('garage-shop').hidden = own;
    $('garage-credit').textContent = p.debt > 0 ? 'Кредит уже есть' : `В кредит, сейчас ${tg(firstPay(price))}`;
    $('garage-credit').disabled = p.debt > 0;
    $('garage-sell').hidden = !own || !price;
    $('garage-sell').textContent = `Продать за ${tg(price * BACK)}`;
    $('garage-class').textContent = `${CLASSES[classOf(kind)].title}: такси платит ${CLASSES[classOf(kind)].pay > 1 ? `на ${Math.round((CLASSES[classOf(kind)].pay - 1) * 100)}% больше` : 'как обычно'}${own || p.debt > 0 ? '' : `. В кредит всего ${tg(firstPay(price) + loanFor(price))}, гасится четвертью заработка`}`;
  }
  const buy = (credit) => {
    const need = credit ? firstPay(priceOfCar(choice.kind)) : priceOfCar(choice.kind), have = me().coins;
    if (wait) return;
    if (have < need) return note(`Не хватает ${tg(need - have)}. Возьмите кредит, прокатитесь на тест-драйве или заработайте: такси, доставка, гонки`, 5000);
    ask({ do: 'buy', kind: choice.kind, credit });
  };
  $('garage-go').onclick = () => (mine() ? start() : twice($('garage-go'), () => buy(false)));
  $('garage-credit').onclick = () => twice($('garage-credit'), () => buy(true));
  $('garage-test').onclick = async () => {
    await start();
    till = performance.now() + TEST * 1000;
    note('Тест-драйв, 5 минут. Зарабатывают на своей машине', 5000);
  };
  $('garage-sell').onclick = () => twice($('garage-sell'), () => !wait && ask({ do: 'sell', kind: choice.kind }));

  // ---------- бизнес ----------
  let timer = 0;
  function sheet() {
    const p = me(), cash = income(p.biz, Date.now()), hour = perHour(p.biz);
    $('biz-money').textContent = tg(p.coins);
    $('biz-cash').hidden = !hour;
    $('biz-cash').replaceChildren(el('div', {}, el('b', { textContent: tg(cash) }), el('small', { textContent: `в кассе · ${tg(hour)} в час, копится до ${fillTime(p.biz)} часов` })), el('button', { type: 'button', className: 'main', textContent: 'Забрать', disabled: !cash, onclick: () => !wait && ask({ do: 'cash' }) }));
    $('biz-debt').hidden = !(p.debt > 0);
    $('biz-debt').replaceChildren(el('div', {}, el('b', { textContent: `Кредит: ${tg(p.debt)}` }), el('small', { textContent: 'четверть любого заработка уходит в банк' })), el('button', { type: 'button', textContent: 'Погасить', disabled: !p.coins, onclick: (e) => twice(e.target, () => !wait && ask({ do: 'repay' })) }));
    const boss = el('button', { type: 'button', className: 'main', textContent: bossed(p.biz) ? 'Работает' : `Нанять за ${tg(BOSS.price)}`, disabled: bossed(p.biz) });
    boss.onclick = () => (p.coins < BOSS.price ? note(`Не хватает ${tg(BOSS.price - p.coins)}`, 3500) : twice(boss, () => !wait && ask({ do: 'boss' })));
    $('biz-list').replaceChildren(...BUSINESS.map((b, i) => {
      const own = p.biz[0] >> i & 1, level = levelOf(p.biz, i), next = own ? GROW[level + 1] : null, away = !!b.town && b.town !== TOWN;
      const button = el('button', { type: 'button', className: 'main', textContent: !own ? (away ? 'Покупают в Дубае' : `Купить за ${tg(b.price)}`) : next ? `${next.title}: ${tg(growPrice(p.biz, i))}` : 'Вершина', disabled: own ? !next : away });
      const price = own ? growPrice(p.biz, i) : b.price;
      button.onclick = () => (p.coins < price ? note(`Не хватает ${tg(price - p.coins)}`, 3500) : twice(button, () => !wait && ask({ do: own ? 'grow' : 'biz', i })));
      return el('article', {}, el('img', { src: `img/work/biz-${b.id}.webp`, alt: '', loading: 'lazy', width: 480, height: 270 }), el('b', { textContent: b.title }), el('small', { textContent: own ? `${GROW[level].title} · ${tg(hourOf(p.biz, i))} в час${next ? `, дальше ${tg(Math.round(b.hour * next.hour))}` : ''}` : `${b.text}. ${tg(b.hour)} в час` }), button);
    }), ...(hour ? [el('article', {}, el('b', { textContent: 'Управляющий' }), el('small', { textContent: `Ведёт дела за вас: касса копится ${BOSS.hours} часа, а не сутки` }), boss)] : []));
    clearInterval(timer);
    timer = setInterval(() => ($('biz').hidden ? clearInterval(timer) : document.querySelector('#biz [data-sure]') || sheet()), 15000);
  }

  function answer(m) {
    wait = false;
    if (m.error) note(m.error, 4500);
    else {
      sound.coins();
      if (m.do === 'buy') note(`${CARS[m.kind].title} теперь ваша!`, 4000), look();
      else if (m.do === 'sell') note(`Продали за ${tg(m.price)}`, 4000);
      else if (m.do === 'cash') note(`Доход бизнеса: +${tg(m.sum)}${m.bank ? `, из них ${tg(m.bank)} ушло в кредит` : ''}`, 4500);
      else if (m.do === 'grow') note(`${BUSINESS[m.i].title}: дело выросло, доход теперь выше`, 4500);
      else if (m.do === 'boss') note('Управляющий вышел на работу', 4000);
      else if (m.do === 'biz') note(`${BUSINESS[m.i].title}: теперь это ваш бизнес. Касса копится, даже когда вы не в игре`, 5500);
      else note(`Погашено ${tg(m.price)}`, 3500);
    }
    refresh();
  }
  function refresh() {
    garage();
    if (!$('biz').hidden) sheet();
  }
  return {
    garage, sheet, answer, refresh, order, mine,
    get first() { return FREE[0]; },
    // время тест-драйва вышло
    frame(kind, free) {
      if (!till) return;
      if (mine(kind)) return void (till = 0);
      if (performance.now() < till || !free) return;
      till = 0;
      note('Тест-драйв закончился. Машину можно купить или взять в кредит', 6000);
      home();
    },
  };
}

// Поездка в другой город: карта Казахстана, поезд, самолёт или своя машина с попутчиками. Деньги списывает сервер (trips.js).
import { tg } from '../money.js';
import { ticket } from '../path.js';
import { MATES, WAYS, fare, lasts, roadKm } from '../trips.js';
import { BOX, LAND, onMap } from './kz.js';
import { TOWN, TOWNS, home, moveTo } from './towns.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const svg = (tag, props, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
};
const SIDE = { taraz: [0, 44, 'middle'], turkistan: [-20, -12, 'end'], shymkent: [-20, 30, 'end'] }; // подписи не ложатся друг на друга

const AWAY = [170, 520]; // заграница на карте не помещается: точка ниже контура

export function createTrip({ who, send, note, sound, ready, close }) {
  const here = TOWNS[TOWN], dots = {};
  let to = null, way = 'train', mates = 0, wait = 0, route;
  const cars = () => who()?.cars?.length ?? 0;
  function draw() {
    const map = svg('svg', { viewBox: `-14 -8 ${BOX[0] + 28} ${BOX[1] + 16}`, role: 'group', 'aria-label': 'Карта Казахстана' });
    route = svg('path', { class: 'route' });
    map.append(svg('path', { d: LAND, class: 'land' }), route);
    for (const [id, t] of Object.entries(TOWNS)) {
      const [x, y] = t.abroad ? AWAY : onMap(t.lat, t.lon), [dx, dy, anchor] = SIDE[id] ?? [22, 10, 'start'], g = svg('g', { transform: `translate(${x.toFixed(0)} ${y.toFixed(0)})`, class: id === TOWN ? 'here' : 'town', role: 'button', tabindex: id === TOWN ? -1 : 0, 'aria-label': t.title });
      g.append(svg('circle', { r: 40, class: 'touch' }), svg('circle', { r: 9 }), svg('text', { x: dx, y: dy, 'text-anchor': anchor }, t.title));
      if (id !== TOWN && (!here.abroad || id === home())) g.onclick = g.onkeydown = (e) => (e.type === 'click' || e.key === 'Enter') && pick(id);
      else if (id !== TOWN) g.setAttribute('class', 'far');
      map.append(dots[id] = g);
    }
    $('trip-map').replaceChildren(map);
  }
  function pick(id) {
    to = id;
    for (const [k, g] of Object.entries(dots)) g.classList.toggle('on', k === id);
    const a = TOWNS[id];
    if (!a) route.setAttribute('d', '');
    else {
      const spot = (o) => (o.abroad ? AWAY : onMap(o.lat, o.lon)), [x1, y1] = spot(here), [x2, y2] = spot(a), k = way === 'plane' ? 0.22 : 0.07;
      route.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2 - (y2 - y1) * k} ${(y1 + y2) / 2 + (x2 - x1) * k - (way === 'plane' ? 60 : 0)} ${x2} ${y2}`);
    }
    panel();
  }
  function panel() {
    const box = $('trip-pick'), a = TOWNS[to];
    if (!a) return box.replaceChildren(el('p', { textContent: 'Выберите город на карте. Деньги, дом и машины останутся при вас' }));
    if (here.abroad || a.abroad) {
      const p = who()?.path, price = here.abroad ? 0 : ticket({ been: p?.been });
      return box.replaceChildren(el('h3', { textContent: a.title }), el('p', { textContent: here.abroad ? 'Обратный билет уже у вас' : `${a.about}. ${p?.been ? 'Билет туда и обратно' : 'Виза и билет туда и обратно'}` }), go(price, 'plane'));
    }
    const km = roadKm(here, a);
    const ways = el('div', { className: 'ways', role: 'radiogroup', ariaLabel: 'На чём' }, ...Object.entries(WAYS).map(([id, w]) => el('button', {
      type: 'button', role: 'radio', ariaChecked: String(id === way), disabled: id === 'car' && !cars(), onclick: () => { way = id; pick(to); },
    }, el('b', { textContent: w.title }), el('small', { textContent: id === 'car' && !cars() ? w.text : lasts(id, km) }), el('span', { textContent: tg(fare(id, km, id === 'car' ? mates : 0)) }))));
    const ride = way === 'car' && el('div', { className: 'row mates' }, el('span', { textContent: 'Попутчики' }), ...Array.from({ length: MATES + 1 }, (_, n) => el('button', { type: 'button', ariaPressed: String(n === mates), textContent: n || 'Один', onclick: () => { mates = n; panel(); } })));
    box.replaceChildren(el('h3', { textContent: `${here.title} → ${a.title}, ${km.toLocaleString('ru')} км` }), ways, ...(ride ? [ride] : []), go(fare(way, km, way === 'car' ? mates : 0), way));
  }
  const go = (price, kind) => el('button', {
    type: 'button', className: 'main', textContent: price ? `В путь за ${tg(price)}` : 'Лететь домой', onclick: () => {
      if (!ready()) return note('Сначала закончите дела на дороге: погоню, заказ или гонку', 4000);
      if (performance.now() < wait) return;
      wait = performance.now() + 3000;
      if (!price) return depart(kind);
      send({ t: 'trade', do: 'fly', to, way: kind, mates });
    },
  });
  function depart(kind) {
    const leg = WAYS[kind].leg, a = TOWNS[to];
    sound.coins();
    close();
    $('flight').hidden = false;
    $('flight').dataset.leg = leg;
    $('flight-where').textContent = `${here.title} → ${a.title}`;
    $('flight-text').textContent = { rail: 'Поезд отправляется…', up: 'Набираем высоту…', road: mates ? `Выехали на трассу, попутчиков: ${mates}` : 'Выехали на трассу…' }[leg];
    try { sessionStorage.setItem('nightcit-flight', `${TOWN}-${to}-${leg}`); } catch { /* без экрана прибытия */ }
    setTimeout(() => moveTo(to), 4200);
  }
  return {
    open(id) {
      if (!route) draw();
      pick(id && id !== TOWN ? id : here.abroad ? home() : to); // без города — просто карта
    },
    answer(m) {
      wait = 0;
      if (m.error) return note(m.error, 4500);
      depart(TOWNS[to].abroad ? 'plane' : way);
    },
  };
}

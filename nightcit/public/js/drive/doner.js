// Работа в дөнерной: гость называет начинку, мы срезаем мясо с вертела, кладём остальное на лаваш и заворачиваем.
import { tg } from '../money.js';
import { FILL, GUESTS, MISSES, wage } from '../kitchen.js';

const $ = (id) => document.getElementById(id), ART = 'img/doner/';
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const NAMES = ['Айгерим', 'Ерлан', 'Дана', 'Тимур', 'Мадина', 'Санжар', 'Сауле', 'Арман', 'Камила', 'Данияр', 'Жанар', 'Нурлан', 'Әсел', 'Олжас'];
const CUTS = 3; // сколько раз провести ножом, чтобы срезать порцию

/** ready() — пусто, если можно встать к прилавку, иначе причина */
export function createDoner({ send, note, sound, paid, ready }) {
  const box = $('doner'), layers = $('doner-layers');
  let order = null, put = [], cuts = 0, till = 0, timer = 0, busy = false, total = 0, last = -1;
  const tell = (text, kind) => {
    const line = $('doner-say');
    line.textContent = text;
    line.dataset.kind = kind;
    line.getAnimations().forEach((a) => a.cancel());
    line.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0', offset: 0.12 }, { opacity: 1, translate: '0 0', offset: 0.8 }, { opacity: 0, translate: '0 -6px' }], { duration: 1700, fill: 'both' });
  };
  function ticket() {
    $('doner-want').replaceChildren(...order.want.map((k) => el('li', { className: put.includes(k) ? 'has' : '' }, el('img', { src: `${ART}tray-${k}.webp`, alt: '' }), FILL[k])));
    for (const b of $('doner-trays').children) b.ariaPressed = String(put.includes(b.dataset.fill));
    $('doner-meat').ariaPressed = String(put.includes('meat'));
    $('doner-wrap').disabled = !put.length || busy;
    $('doner-undo').hidden = !put.length || busy;
  }
  function lay(kind) {
    if (!order || busy || put.includes(kind)) return;
    put.push(kind);
    const img = el('img', { src: `${ART}${kind}.webp`, alt: FILL[kind] });
    layers.append(img);
    img.animate([{ opacity: 0, translate: '0 -34px', scale: '1.08' }, { opacity: 1, translate: '0 0', scale: '1' }], { duration: 190, easing: 'cubic-bezier(.3,0,.4,1.3)' });
    sound.plop();
    ticket();
  }
  function cut() { // нож по вертелу
    if (!order || busy || put.includes('meat')) return;
    cuts++;
    sound.slice();
    const mark = el('i');
    mark.style.setProperty('--y', `${18 + Math.random() * 46}%`);
    $('doner-meat').append(mark);
    mark.animate([{ opacity: 0, translate: '-60% 0' }, { opacity: 1, offset: 0.4 }, { opacity: 0, translate: '60% 0' }], { duration: 260 }).onfinish = () => mark.remove();
    $('doner-meat').style.setProperty('--cut', cuts / CUTS);
    if (cuts >= CUTS) lay('meat');
  }
  function clear() {
    put = [];
    cuts = 0;
    $('doner-meat').style.setProperty('--cut', 0);
    layers.replaceChildren();
    if (order) ticket();
  }
  function guest(m) {
    order = m;
    clear();
    busy = false;
    let who = last;
    while (who === last) who = Math.floor(Math.random() * NAMES.length);
    last = who;
    $('doner-name').textContent = NAMES[who];
    $('doner-pay').textContent = tg(wage(m.want.length));
    $('doner-count').textContent = `${m.n} из ${GUESTS}`;
    $('doner-lives').textContent = '●'.repeat(MISSES - m.missed) + '○'.repeat(m.missed);
    $('doner-lives').ariaLabel = `Можно ошибиться ещё раз: ${MISSES - m.missed}`;
    till = performance.now() + m.wait * 1000;
    const bar = $('doner-bar');
    bar.getAnimations().forEach((a) => a.cancel());
    bar.animate([{ scale: '1 1', background: '#ffffff' }, { background: '#ffffff', offset: 0.55 }, { scale: '0 1', background: '#ff5a46' }], { duration: m.wait * 1000, fill: 'forwards' });
    clearTimeout(timer);
    timer = setTimeout(() => serve([]), m.wait * 1000);
    ticket();
  }
  function serve(list) {
    if (!order || busy) return;
    busy = true;
    clearTimeout(timer);
    $('doner-bar').getAnimations().forEach((a) => a.pause());
    if (list.length) { // заворачиваем
      sound.wrap();
      $('doner-board').classList.add('wrapped');
      $('doner-roll').animate([{ opacity: 0, scale: '.7', rotate: '-14deg' }, { opacity: 1, scale: '1', rotate: '0deg', offset: 0.35 }, { opacity: 1, translate: '0 0', offset: 0.7 }, { opacity: 0, translate: '0 -120%' }], { duration: 1000, easing: 'ease-out' });
    }
    ticket();
    setTimeout(() => on && send({ t: 'doner', do: 'serve', list }), list.length ? 850 : 0);
  }
  let on = false;
  function show(yes) {
    on = yes;
    box.hidden = !yes;
    $('doner-end').hidden = true;
    clearTimeout(timer);
    $('doner-board').classList.remove('wrapped');
    if (!yes) order = null;
  }
  function open() {
    const why = ready();
    if (why) return note(why, 4000);
    total = 0;
    show(true);
    $('doner-total').textContent = tg(0);
    send({ t: 'doner', do: 'open' });
  }
  function close() {
    if (on) send({ t: 'doner', do: 'close' });
    show(false);
  }
  $('doner-trays').replaceChildren(...Object.keys(FILL).filter((k) => k !== 'meat').map((k) => {
    const b = el('button', { type: 'button', ariaPressed: 'false' }, el('img', { src: `${ART}tray-${k}.webp`, alt: '', draggable: false }), el('span', { textContent: FILL[k] }));
    b.dataset.fill = k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); lay(k); });
    b.addEventListener('click', (e) => e.detail === 0 && lay(k)); // с клавиатуры
    return b;
  }));
  $('doner-meat').addEventListener('pointerdown', (e) => { e.preventDefault(); cut(); });
  $('doner-meat').addEventListener('click', (e) => e.detail === 0 && cut());
  $('doner-undo').onclick = clear;
  $('doner-wrap').onclick = () => serve([...put]);
  $('doner-close').onclick = $('doner-done').onclick = close;
  $('doner-more').onclick = open;
  return {
    open, close,
    get on() { return on; },
    get order() { return order; },
    answer(m) {
      if (!on) return;
      if (m.error) return show(false), note(m.error, 4000);
      $('doner-board').classList.remove('wrapped');
      if (m.right !== undefined) {
        total += m.sum + m.tips;
        $('doner-total').textContent = tg(total);
        if (m.right) sound.coins();
        else sound.nope();
        tell(m.right ? `+${tg(m.sum)}${m.tips ? ` и чаевые ${tg(m.tips)}` : ''}` : put.length ? 'Не то положили, гость ушёл' : 'Гость не дождался', m.right ? 'good' : 'bad');
        if (m.sum) paid(m.sum + m.tips - (m.bank ?? 0));
      }
      if (!m.over) return guest(m);
      order = null;
      clear();
      $('doner-end').hidden = false;
      $('doner-result').textContent = m.missed >= MISSES ? 'Смена закончилась раньше: три ошибки' : 'Смена закончена';
      $('doner-sum').textContent = tg(total);
      $('doner-facts').textContent = `Дөнеров: ${m.served}${m.served === GUESTS ? '. Ни одной ошибки!' : ''}`;
    },
  };
}
export const about = () => `Около ${tg(wage(5) * GUESTS)} за смену и чаевые. Соберите ${GUESTS} дөнеров, пока гости ждут`;

// «Свой транспорт»: купить или взять на одну поездку лошадь, мотоцикл, вертолёт. Деньги списывает сервер (mounts.js).
import { tg } from '../money.js';
import { MOUNTS, ownsMount } from '../mounts.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};

/** ready() — пусто, если можно ехать, иначе причина; go(kind) — подать и сесть */
export function createStable({ who, send, note, sound, ready, go }) {
  let wait = 0, rented = false;
  const ask = (kind, rent) => {
    const why = ready();
    if (rent && why) return note(why, 4000);
    if (performance.now() < wait) return;
    wait = performance.now() + 2500;
    rented = rent;
    send({ t: 'trade', do: 'mount', kind, rent });
  };
  const ride = (kind) => {
    const why = ready();
    if (why) note(why, 4000);
    else go(kind);
  };
  function sheet() {
    const mask = who()?.path?.rides ?? 0;
    $('mount-list').replaceChildren(...Object.entries(MOUNTS).map(([kind, m]) => {
      const own = ownsMount(mask, kind), buy = el('button', { type: 'button', textContent: `Купить за ${tg(m.price)}`, onclick: () => {
        if (!buy.dataset.sure) {
          buy.dataset.sure = '1';
          buy.textContent = 'Точно купить?';
          return void setTimeout(() => { delete buy.dataset.sure; buy.textContent = `Купить за ${tg(m.price)}`; }, 3500);
        }
        ask(kind, false);
      } });
      return el('article', {}, el('img', { src: `img/work/${kind}.webp`, alt: '', width: 480, height: 270, loading: 'lazy' }), el('b', { textContent: m.title }), el('small', { textContent: m.about }),
        el('div', {}, own ? el('button', { type: 'button', className: 'main', textContent: 'Ехать', onclick: () => ride(kind) }) : el('button', { type: 'button', className: 'main', textContent: `Прокат ${tg(m.rent)}`, onclick: () => ask(kind, true) }), own ? null : buy));
    }));
  }
  return {
    sheet,
    answer(m) {
      wait = 0;
      if (m.error) return note(m.error, 4500);
      sound.coins();
      if (rented) return go(m.kind);
      note(`${MOUNTS[m.kind].title}: теперь ваш. Нажмите «Ехать»`, 5000);
      const p = who()?.path;
      if (p) p.rides |= 1 << Object.keys(MOUNTS).indexOf(m.kind);
      sheet();
    },
  };
}

// Путь игрока на экране: текущая цель в листе «Дела», перелёт за границу и салют городу. Проверяет и платит сервер (path.js).
import { tg } from '../money.js';
import { SALUTE, STEPS, rank, ticket } from '../path.js';
import { TOWN, TOWNS, moveTo, home } from './towns.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const AWAY = Object.keys(TOWNS).find((id) => TOWNS[id].abroad);

export function createJourney({ who, send, note, sound, ready, close }) {
  let told = -1, wait = 0;
  const mine = () => ({ work: 0, step: 0, been: 0, gifts: 0, have: 0, ...who()?.path });
  const ask = (m) => {
    if (performance.now() < wait) return;
    wait = performance.now() + 2500;
    send({ t: 'trade', ...m });
  };
  // цель: сколько сделано, считает сервер
  function now() {
    const p = mine(), s = STEPS[p.step];
    return s ? { ...s, n: p.step, have: p.have, done: p.have >= s.need } : null;
  }
  function sheet() {
    const p = mine(), s = now(), box = $('path');
    const list = el('details', {}, el('summary', { textContent: 'Весь путь' }), el('ol', {}, ...STEPS.map((o, i) => el('li', { className: i < p.step ? 'done' : i === p.step ? 'now' : '' }, el('b', { textContent: o.title }), el('small', { textContent: `${o.text}${o.prize ? `. Награда ${tg(o.prize)}` : ''}` })))));
    list.open = !!box.querySelector('details')?.open;
    const bar = s && el('i', {});
    bar?.style.setProperty('--k', s.have / s.need);
    box.replaceChildren(
      el('small', { textContent: `${rank(p.step)} · цель ${Math.min(p.step + 1, STEPS.length)} из ${STEPS.length}` }),
      el('b', { textContent: s ? s.title : 'Весь путь пройден' }),
      el('span', { textContent: s ? `${s.text}${s.need > 1 ? `: ${s.have} из ${s.need}` : ''}` : 'Дальше живите как хотите: сеть бизнесов, дома, гонки, салюты для всего города' }),
      ...(s ? [bar, el('button', { type: 'button', className: 'main', disabled: !s.done, textContent: s.prize ? `${s.done ? 'Забрать' : 'Награда'} ${tg(s.prize)}` : 'Готово', onclick: () => ask({ do: 'step' }) })] : []),
      list,
    );
    const abroad = !!TOWNS[TOWN].abroad, fly = $('work-fly'), to = TOWNS[AWAY];
    fly.hidden = !AWAY;
    if (AWAY) {
      fly.querySelector('b').textContent = abroad ? 'Домой' : `Полёт в ${to.title}`;
      fly.querySelector('small').textContent = abroad ? `Обратный билет уже у вас: ${TOWNS[home()].title}` : `${p.been ? 'Билет туда и обратно' : 'Виза и билет туда и обратно'}: ${tg(ticket(p))}. Там лето, море и свой бизнес`;
      fly.lastElementChild.textContent = 'Лететь';
    }
    $('work-salute').querySelector('small').textContent = `${tg(SALUTE)}: небо над городом, увидят все, кто в игре${p.gifts ? `. Уже подарили: ${p.gifts}` : ''}`;
  }
  // второе нажатие подтверждает: деньги немаленькие
  const sure = (b, act) => {
    const last = b.lastElementChild, text = last.textContent;
    if (b.dataset.sure) return delete b.dataset.sure, act();
    b.dataset.sure = '1';
    last.textContent = 'Точно?';
    setTimeout(() => { if (b.dataset.sure) delete b.dataset.sure; last.textContent = text; }, 3500);
  };
  function depart(id) {
    sound.coins();
    $('flight').hidden = false;
    $('flight').dataset.leg = 'up';
    $('flight-where').textContent = `${TOWNS[TOWN].title} → ${TOWNS[id].title}`;
    $('flight-text').textContent = 'Набираем высоту…';
    try { sessionStorage.setItem('nightcit-flight', `${TOWN}-${id}`); } catch { /* без экрана посадки */ }
    setTimeout(() => moveTo(id), 4200);
  }
  $('work-fly').onclick = () => {
    if (!ready()) return note('Сначала закончите дела на дороге: погоню, заказ или гонку', 4000);
    if (TOWNS[TOWN].abroad) return depart(home());
    sure($('work-fly'), () => ask({ do: 'fly', to: AWAY }));
  };
  $('work-salute').onclick = () => sure($('work-salute'), () => ask({ do: 'salute' }));

  return {
    sheet,
    // ответ сервера; true — это было наше
    answer(m) {
      if (!['step', 'fly', 'salute'].includes(m.do)) return false;
      wait = 0;
      if (m.error) note(m.error, 4500);
      else if (m.do === 'step') {
        sound.coins();
        note(`${STEPS[m.n].title}: готово!${m.sum ? ` +${tg(m.sum)}` : ''}`, 5000);
      } else if (m.do === 'fly') depart(AWAY);
      else close();
      if (!$('work').hidden) sheet();
      return true;
    },
    // деньги или покупки поменялись: один раз подсказать, что цель выполнена
    changed() {
      const s = now();
      if (s?.done && told !== s.n) {
        told = s.n;
        note(`Цель выполнена: ${s.title}. ${s.prize ? `Заберите ${tg(s.prize)} в «Делах»` : 'Загляните в «Дела»'}`, 6000);
      }
      if (!$('work').hidden) sheet();
    },
  };
}

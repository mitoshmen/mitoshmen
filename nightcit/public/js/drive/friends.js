// Игроки онлайн: кто сейчас в городе, как к нему приехать и как позвать друга.
import { TOWN, TOWNS, moveTo, near, town } from './towns.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
export const far = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} м` : `${(m / 1000).toFixed(1).replace('.', ',')} км`);
const key = (plate) => String(plate ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
// ссылка узнаёт друга по номеру машины: он у каждого свой, а имени в ней нет
export const inviteLink = (origin, plate, id = TOWN) => `${origin}/?${id === 'almaty' ? '' : `town=${id}&`}to=${key(plate)}`;
export const byPlate = (players, plate) => (key(plate) ? players.find((p) => key(p.plate) === key(plate)) : undefined);

// me() — где я, players() — остальные, plate() — мой номер
export function createFriends({ me, players, plate, cars, note, jump, route, search = location.search }) {
  let talkie = null, target = key(new URLSearchParams(search).get('to')), till = 0, told = false, drawn = '';

  const spot = ({ drive: d }) => (d?.f ? { x: d.f[0], z: d.f[1] } : d);
  function row(p) {
    const there = p.drive && (p.town ?? 'almaty') !== TOWN ? p.town ?? 'almaty' : null; // едет по другому городу
    if (there && !near().some(([id]) => id === there)) return make('li', {}, make('div', {}, make('b', { textContent: p.name }), make('small', { textContent: `${p.rank} · катается ${TOWNS[there].round}, туда летают из «Дел»` })));
    if (there) return make('li', {}, make('div', {}, make('b', { textContent: p.name }), make('small', { textContent: `${p.rank} · катается ${TOWNS[there].round}` })), make('button', { type: 'button', textContent: `В ${TOWNS[there].title === 'Астана' ? 'Астану' : TOWNS[there].title}`, onclick: () => moveTo(there) }));
    const at = spot(p), away = at && Math.hypot(at.x - me().x, at.z - me().z);
    const info = at ? `${p.rank} · ${p.drive.f ? 'гуляет пешком' : cars[p.drive.car]?.title ?? 'Машина'} · ${far(away)}` : `${p.rank} · сейчас не за рулём`;
    const li = make('li', {}, make('div', {}, make('b', { textContent: p.name }), make('small', { textContent: info })));
    if (p.drive) li.append(
      make('button', { type: 'button', textContent: 'Маршрут', onclick: () => route({ ...spot(p), title: p.name, about: 'Где сейчас ваш друг' }) }),
      make('button', { type: 'button', className: 'main', textContent: 'Рядом', onclick: () => join(p) }));
    if (talkie) li.append(make('button', { type: 'button', textContent: talkie.quiet(p.id) ? '🔇' : '🔊', ariaLabel: talkie.quiet(p.id) ? 'Снова слышать' : 'Не слышать', onclick: () => {
      note(talkie.hush(p.id) ? `${p.name}: голос и чат выключены` : `${p.name}: снова слышно`, 2500);
      drawn = '';
      this_.show();
    } }));
    return li;
  }
  function join(p) {
    const at = spot(p);
    jump(at.x, at.z);
    note(`Вы рядом: ${p.name}`);
  }
  const this_ = {
    link(t) { talkie = t; },
    show() {
      const all = players();
      const now = all.map((p) => [p.id, p.name, p.drive?.car, !!p.drive?.f, p.drive && Math.round(Math.hypot(spot(p).x - me().x, spot(p).z - me().z) / 50)].join()).join(';');
      if (now === drawn && $('friends-list').children.length) return; // список не прыгает под пальцем
      drawn = now;
      $('friends-list').replaceChildren(...(all.length ? all.map(row) : [make('li', { textContent: 'Пока вы один в городе. Позовите друга: он появится рядом с вами.' })]));
    },
    async invite() {
      const url = inviteLink(location.origin, plate());
      try {
        if (navigator.share) return await navigator.share({ title: 'QALA', text: `Катаемся ${town.round}, заходи ко мне`, url });
        await navigator.clipboard.writeText(url);
        note('Ссылка скопирована, отправьте её другу');
      } catch (e) {
        if (e?.name !== 'AbortError') $('friends-link').value = url, ($('friends-link').hidden = false), $('friends-link').select();
      }
    },
    // пришли по ссылке: встаём рядом с тем, кто позвал
    arrive(seconds) {
      if (!target) return;
      till ||= seconds + 40;
      const p = byPlate(players(), target);
      if (p?.drive || seconds > till) {
        target = '';
        if (p?.drive && (p.town ?? 'almaty') === TOWN) join(p);
      } else if (!told && seconds > till - 37) {
        told = true;
        note(p ? `${p.name} сейчас не за рулём. Перенесём вас, когда друг выедет` : 'Друга пока нет в городе', 5000);
      }
    },
  };
  return this_;
}

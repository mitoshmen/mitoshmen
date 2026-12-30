// Здоровье и энергия: считаются на телефоне, на деньги и чужую игру не влияют.
import { SNACKS } from './shop.js';
import { tg } from './money.js';

const KEY = 'nightcit-vital', unit = (v, or) => (Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : or);
export const cleanVital = (v) => ({ hp: unit(v?.hp, 100), energy: unit(v?.energy, 100) });
const HOURS = 100 / (80 * 60); // энергии хватает на 80 минут спокойной игры
/** Прошло dt секунд: run — бежит, drive — за рулём, rest — сидит дома, в кафе или в зале */
export function live(v, dt, { run = false, drive = false, rest = false } = {}) {
  v.energy = Math.max(0, Math.min(100, v.energy + (rest ? 0.12 : -HOURS * (run ? 7 : drive ? 1 : 1.4)) * dt));
  if (v.energy > 25) v.hp = Math.min(100, v.hp + (rest ? 0.6 : 0.16) * dt); // сытый и отдохнувший поправляется сам
  return v;
}
// удар в машине: до 30 км/ч держит ремень. speed — м/с, которые погасила преграда
export const harm = (speed) => (speed <= 8 ? 0 : Math.min(85, (speed - 8) ** 1.25 * 2.1));
export function take(v, item) {
  const s = SNACKS[item];
  if (!s) return v;
  v.energy = Math.min(100, v.energy + (s.energy ?? 0));
  v.hp = Math.min(100, v.hp + (s.hp ?? 0));
  return v;
}

export function createVitals({ send, note, coins, onZero = () => {} }) {
  const $ = (id) => document.getElementById(id);
  let v, saved = 0, shown = '', low = false, down = false;
  try { v = cleanVital(JSON.parse(localStorage.getItem(KEY))); } catch { v = cleanVital(null); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ hp: Math.round(v.hp), energy: Math.round(v.energy) })); } catch { /* закрытый режим */ } };
  function draw() {
    const now = `${Math.ceil(v.hp)}|${Math.ceil(v.energy)}`;
    if (now === shown) return;
    shown = now;
    for (const el of document.querySelectorAll('[data-vital]')) {
      const n = Math.ceil(v[el.dataset.vital]);
      el.style.setProperty('--n', `${n}%`);
      el.dataset.low = n < 25;
      el.querySelector('b').textContent = n;
    }
  }
  function sheet() {
    $('bag-money').textContent = tg(coins());
    $('bag-list').replaceChildren(...Object.entries(SNACKS).map(([id, s]) => {
      const b = document.createElement('button');
      Object.assign(b, { type: 'button', disabled: coins() < s.price || (s.hp ? v.hp > 99 : v.energy > 99), onclick: () => send({ t: 'shop', item: id }) });
      const add = (tag, text) => b.append(Object.assign(document.createElement(tag), { textContent: text }));
      add('i', s.icon);
      add('b', s.title);
      add('small', s.about);
      add('span', `${s.hp ? `+${s.hp} здоровья` : `+${s.energy} энергии`} · ${tg(s.price)}`);
      return b;
    }));
  }
  for (const b of document.querySelectorAll('.vital')) b.onclick = () => {
    $('bag').hidden = !$('bag').hidden;
    sheet();
  };
  $('bag-close').onclick = () => ($('bag').hidden = true);
  draw();
  return {
    get now() { return v; },
    get tired() { return v.energy <= 0; },
    // сервер снял деньги
    answer(m) {
      if (m.error) return note(m.error, 3500);
      if (m.item === 'doctor') return;
      take(v, m.item);
      draw();
      save();
      if (!$('bag').hidden) sheet();
    },
    ate(minutes) { v.energy = Math.min(100, v.energy + 25 + minutes); draw(); save(); }, // поел в кафе или на тое
    hit(speed) {
      const n = harm(speed);
      if (n) this.lose(n);
    },
    lose(n) {
      if (down) return;
      v.hp = Math.max(0, v.hp - n);
      draw();
      if (v.hp > 0) return;
      down = true;
      send({ t: 'shop', item: 'doctor' });
      onZero();
      setTimeout(() => {
        Object.assign(v, { hp: 60, energy: Math.max(40, v.energy) });
        down = false;
        draw();
        save();
      }, 2600);
    },
    frame(dt, t, how) {
      live(v, Math.min(dt, 1), how);
      draw();
      if (v.energy < 12 !== low) {
        low = v.energy < 12;
        if (low) note('Вы устали. Перекусите, поешьте в кафе или отдохните дома', 4500);
      }
      if (t - saved > 6 || t < saved) saved = t, save();
    },
  };
}

// Панель «Задания дня». Прогресс хранится на этом телефоне: аккаунтов в игре пока нет.
import { astanaNow } from './astana-day.js';
import { today, start, did, level } from './daily-logic.js';

const $ = (id) => document.getElementById(id);
const KEY = 'nightcit-daily';

export function createDaily(note) {
  let state = null;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch {}

  function save(next) {
    state = next;
    localStorage.setItem(KEY, JSON.stringify(state));
    render();
  }

  const refresh = () => {
    const next = start(state, astanaNow());
    if (next !== state) save(next);
  };

  function render() {
    const left = today(state.date).length - state.done.length;
    const { level: n, into } = level(state.xp);
    $('daily').textContent = `🔥${state.streak} · ур. ${n}${left ? ` · ${left}` : ' ✓'}`;
    $('daily-title').textContent = `Уровень ${n} · серия ${state.streak} дн.`;
    $('daily-bar').style.width = `${into}%`;
    $('daily-list').replaceChildren(...today(state.date).map((t) => {
      const li = document.createElement('li');
      const done = state.done.includes(t.id);
      li.textContent = `${done ? '✅' : '⬜'} ${t.text} — ${t.xp} очков`;
      li.className = done ? 'done' : '';
      return li;
    }));
  }

  $('daily').onclick = () => {
    refresh();
    $('daily-panel').hidden = !$('daily-panel').hidden;
  };
  $('daily-close').onclick = () => ($('daily-panel').hidden = true);

  return {
    begin() {
      refresh();
      render();
      note(`🔥 День ${state.streak} подряд! Задания дня ждут вверху`, 5000);
    },
    did(id) {
      if (!state) return;
      refresh();
      const before = level(state.xp).level;
      const next = did(state, id);
      if (next === state) return;
      save(next);
      const now = level(next.xp).level;
      note(now > before ? `🎉 Новый уровень: ${now}!` : '✅ Задание выполнено');
    },
  };
}

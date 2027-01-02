// Танцы: что можно станцевать и окошко выбора. Сами движения — models/dances.json (tools/build_dances.py)
export const DANCES = [['zhorga', 'Қара жорға'], ['twist', 'Твист'], ['macarena', 'Макарена'], ['salsa', 'Сальса'], ['lambada', 'Ламбада'], ['charleston', 'Чарльстон'], ['swing', 'Свинг'], ['indian', 'Индийский'], ['squat', 'Вприсядку']];
export const DANCE_FOR = 14; // сколько секунд танцуют
export const danceOf = (k) => DANCES[k]?.[0] ?? DANCES[0][0];
// у каждого свой танец, но всегда один и тот же: по имени
export const ownDance = (name = '') => DANCES[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % DANCES.length][0];

// окошко: pick(k) — выбрали танец номер k
export function createDances(pick) {
  const box = document.getElementById('dances');
  const close = () => { box.hidden = true; removeEventListener('pointerdown', away, true); };
  const away = (e) => { if (!box.contains(e.target) && !e.target.closest?.('#dance, #d-dance')) close(); };
  box.append(...DANCES.map(([, title], k) => Object.assign(document.createElement('button'), { type: 'button', textContent: title, onclick: () => { close(); pick(k); } })));
  return {
    toggle() {
      if (!box.hidden) return close();
      box.hidden = false;
      addEventListener('pointerdown', away, true);
    },
    close,
  };
}

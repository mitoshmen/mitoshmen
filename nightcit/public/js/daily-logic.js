// Задания дня и серия дней подряд. Без DOM, чтобы проверять в Node.
export const TASKS = [
  { id: 'read', text: '📖 Откройте стихи Абая', xp: 40 },
  { id: 'game', text: '🎲 Сыграйте в игровом зале', xp: 50 },
  { id: 'skate', text: '⛸ Прокатитесь на катке', xp: 30 },
  { id: 'dance', text: '💃 Станцуйте', xp: 20 },
  { id: 'cinema', text: '🎬 Загляните в кино', xp: 30 },
  { id: 'moment', text: '📸 Снимите свой момент', xp: 60 },
  { id: 'like', text: '❤️ Оцените чужой момент', xp: 20 },
  { id: 'shashu', text: '✨ Осыпьте кого-нибудь шашу', xp: 20 },
  { id: 'hill', text: '🎡 Прокатитесь на Көк-Төбе', xp: 50 },
];

// три задания, одни и те же у всех в один день
export function today(date) {
  let seed = [...date].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pool = [...TASKS];
  return Array.from({ length: 3 }, () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return pool.splice((seed >>> 16) % pool.length, 1)[0];
  });
}

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function start(saved, date) {
  if (saved?.date === date) return saved;
  const gap = saved ? daysBetween(saved.date, date) : Infinity;
  const streak = gap === 1 ? saved.streak + 1 : 1;
  // бонус за серию растёт неделю
  return { date, streak, xp: (saved?.xp ?? 0) + Math.min(streak, 7) * 10, done: [] };
}

export function did(state, id) {
  const task = today(state.date).find((t) => t.id === id);
  if (!task || state.done.includes(id)) return state;
  return { ...state, xp: state.xp + task.xp, done: [...state.done, id] };
}

export const level = (xp) => ({ level: Math.floor(xp / 100) + 1, into: xp % 100 });

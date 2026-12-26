// Настройки езды: хранятся в браузере
const KEY = 'nightcit-drive';
export const QUALITY = {
  low: { ratio: 1, see: 1.5, bots: 7, rich: 0.4, flakes: 250, shadow: 0 },
  mid: { ratio: 1.5, see: 2, bots: 14, rich: 0.7, flakes: 700, shadow: 0 },
  high: { ratio: 2, see: 3, bots: 24, rich: 1, flakes: 1400, shadow: 2048 },
};
const START = { quality: 'auto', steer: 'buttons', screen: 'free', bots: 'on', snow: 'on', drift: 'off', size: 100, radio: 60 };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const out = { ...START };
    for (const k of Object.keys(START)) if (typeof saved[k] === typeof START[k]) out[k] = saved[k];
    out.size = Math.max(80, Math.min(140, out.size));
    return out;
  } catch {
    return { ...START };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* закрытый режим: просто не запомним */ }
}

// Настройки езды: хранятся в браузере
const KEY = 'nightcit-drive';
export const LEVELS = ['tiny', 'low', 'mid', 'high'];
// с чего начать, пока не измерили кадры: память в гигабайтах и ядра подсказывают слабый телефон
export function guess(touch, { deviceMemory: memory = 4, hardwareConcurrency: cores = 8 } = {}) {
  if (!touch) return cores <= 2 ? 'mid' : 'high';
  return memory <= 2 || cores <= 4 ? 'tiny' : memory <= 3 ? 'low' : 'mid';
}
// see — на сколько плиток по 200 м видно, rich — доля мелочей на улице, dials — чёткость приборов в салоне
export const QUALITY = {
  tiny: { people: 4, ratio: 0.75, see: 1, bots: 5, rich: 0.15, flakes: 90, shadow: 0, puffs: 0.35, dials: 0.5, lite: true },
  low: { people: 12, ratio: 1, see: 1.5, bots: 7, rich: 0.4, flakes: 250, shadow: 0, puffs: 0.6, dials: 0.5 },
  mid: { people: 26, ratio: 1.5, see: 2, bots: 14, rich: 0.7, flakes: 700, shadow: 0, puffs: 1, dials: 1 },
  high: { people: 50, ratio: 2, see: 3, bots: 24, rich: 1, flakes: 1400, shadow: 2048, puffs: 1, dials: 1 },
};
const START = { quality: 'auto', steer: 'buttons', screen: 'free', bots: 'on', snow: 'on', drift: 'off', size: 100, radio: 60, voice: 'ru' };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const out = { ...START };
    for (const k of Object.keys(START)) if (typeof saved[k] === typeof START[k]) out[k] = saved[k];
    // руль на экране раньше стоял сам собой: со стрелками ехать легче, поэтому один раз переключаем
    if (!saved.v) out.steer = 'buttons';
    if (!['ru', 'kk', 'off'].includes(out.voice)) out.voice = 'ru';
    out.size = Math.max(80, Math.min(140, out.size));
    return out;
  } catch {
    return { ...START };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 2 })); } catch { /* закрытый режим: просто не запомним */ }
}

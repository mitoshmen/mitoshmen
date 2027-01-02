// Настройки езды: хранятся в браузере
const KEY = 'nightcit-drive';
export const LEVELS = ['tiny', 'low', 'mid', 'high'];
// какая графика по силам видеочипу телефона; незнакомый чип — null
const WEAK = /PowerVR.*(SGX|GE\d{4}|G6\d{3})|Mali-(4\d\d|T\d{3}|G31|G51|G52)\b|Adreno.*?\b([1-4]\d\d|50\d|51\d|61[0-3]|70[0-2])\b|Maleoon 9[01]\d|SwiftShader|llvmpipe/i;
const MODEST = /PowerVR.*(GM|BXM)|Mali-(G57|G68|G71|G72)\b|Adreno.*?\b(53\d|540|61[4-9]|62\d|63\d|64[23])\b/i;
export const chip = (name = '') => (WEAK.test(name) ? 'tiny' : MODEST.test(name) ? 'low' : null);
export function chipName(gl) {
  try {
    return String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
  } catch { return ''; }
}
// с чего начать, пока не измерили кадры: чип, память в гигабайтах и ядра подсказывают слабый телефон
export function guess(touch, { deviceMemory: memory, hardwareConcurrency: cores = 8 } = {}, gpu = '') {
  if (!touch) return cores <= 2 ? 'mid' : 'high';
  // iPhone память не сообщает, а ядер показывает мало даже новый: по ядрам его слабым не считаем
  const plan = memory === undefined ? (cores <= 2 ? 'low' : 'mid') : memory <= 2 || cores <= 4 ? 'tiny' : memory <= 4 ? 'low' : 'mid';
  return lower(plan, chip(gpu));
}
export const lower = (a, b) => (b && LEVELS.indexOf(b) < LEVELS.indexOf(a) ? b : a);
// see — на сколько плиток по 200 м видно, rich — доля мелочей на улице, dials — чёткость приборов в салоне,
// lens — объектив: сколько проб на тени в углах, лучи солнца, размытие и отражения (lens.js); нет — кадр сразу идёт на экран
export const QUALITY = {
  tiny: { people: 5, ratio: 1, see: 1, bots: 6, rich: 0.2, flakes: 1100, shadow: 0, puffs: 0.35, dials: 0.5, mirror: { every: 3, size: 0.6, see: 90 }, lite: true },
  low: { people: 12, ratio: 1.25, see: 1.5, bots: 7, rich: 0.4, flakes: 2600, shadow: 0, puffs: 0.6, dials: 0.5, mirror: { every: 3, size: 0.6, see: 120 } },
  mid: { people: 26, ratio: 1.75, see: 2, bots: 14, rich: 0.7, flakes: 9000, shadow: 0, puffs: 1, dials: 1, mirror: { every: 2, size: 1, see: 160 }, lens: { ao: 5, rays: 10, taps: 5, hops: 12 } },
  high: { people: 50, ratio: 2, see: 3, bots: 24, rich: 1, flakes: 16000, shadow: 2048, puffs: 1, dials: 1, mirror: { every: 1, size: 1.5, see: 420 }, lens: { ao: 10, rays: 18, taps: 9, hops: 26 } },
};
// сколько точек рисовать на точку страницы: на телефоне точки мелкие, и больше 1,75 глаз не отличит, а видеочип греется
export const ratioOf = (q, touch = false, dpr = globalThis.devicePixelRatio || 1) => Math.min(dpr, q.ratio, touch ? 1.75 : Infinity);
// выбранная вручную графика остаётся, но если телефон не успевает, сначала чуть падает чёткость, а потом — то, чего не видно на ходу
export function ease(q, down, touch = false) {
  const out = { ...q };
  if (touch && q.shadow) Object.assign(out, { shadow: Math.min(q.shadow, 1536), lens: { ao: 7, rays: 12, taps: 6, hops: 18 } }); // на экране телефона разницы с компьютером не видно
  if (down > 0) Object.assign(out, { lens: q.lens && { ao: 5, rays: 10, taps: 5, hops: 12 }, shadow: Math.min(q.shadow, 1024), mirror: { ...q.mirror, every: Math.max(2, q.mirror.every), size: Math.min(1, q.mirror.size) } });
  if (down > 1) Object.assign(out, { see: Math.min(q.see, 2), bots: Math.min(q.bots, 16), people: Math.min(q.people, 26), flakes: Math.min(q.flakes, 9000) });
  return out;
}
const START = { quality: 'auto', rate: '60', steer: 'wheel', police: 'on', ice: 'on', screen: 'land', bots: 'on', fps: 'off', weather: 'auto', drift: 'off', blur: 'on', size: 100, vAll: 100, vCar: 100, vCity: 100, vVoice: 100, radio: 60, station: '', voice: 'ru', clip: 'tall' };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const out = { ...START };
    for (const k of Object.keys(START)) if (typeof saved[k] === typeof START[k]) out[k] = saved[k];
    // настоящий руль, который сам возвращается в середину, ставим один раз всем, кроме тех, кто ездит наклоном
    if ((saved.v ?? 0) < 4 && out.steer !== 'tilt') out.steer = 'wheel';
    out.screen = 'land'; // играем только горизонтально
    if (saved.snow === 'off' && saved.weather === undefined) out.weather = 'clear'; // снегопад был выключен в старых настройках
    if (out.quality !== 'auto' && !LEVELS.includes(out.quality)) out.quality = 'auto'; // «4K» больше нет
    if (!['60', '30'].includes(out.rate)) out.rate = '60';
    if (!['auto', 'clear', 'snow', 'sleet', 'blizzard'].includes(out.weather)) out.weather = 'auto'; // дождь, туман и гроза пока убраны
    if (!['ru', 'kk', 'off'].includes(out.voice)) out.voice = 'ru';
    for (const k of ['vAll', 'vCar', 'vCity', 'vVoice', 'radio']) out[k] = Math.max(0, Math.min(100, out[k]));
    out.size = Math.max(80, Math.min(140, out.size));
    return out;
  } catch {
    return { ...START };
  }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, v: 4 })); } catch { /* закрытый режим: просто не запомним */ }
}

// уровень, который подошёл этому телефону в прошлый раз: второй раз не подбираем. Через неделю пробуем заново
const FOUND = 'nightcit-level';
export function recall(now = Date.now()) {
  try {
    const { level, at } = JSON.parse(localStorage.getItem(FOUND)) ?? {};
    return LEVELS.includes(level) && now - at < 7 * 864e5 ? level : null;
  } catch { return null; }
}
// plain — объектив (lens.js) для этого телефона оказался тяжёлым
export const thrifty = () => { try { return !!JSON.parse(localStorage.getItem(FOUND))?.plain; } catch { return false; } };
export function remember(level, plain = false) {
  try { level ? localStorage.setItem(FOUND, JSON.stringify({ level, at: Date.now(), plain })) : localStorage.removeItem(FOUND); } catch { /* закрытый режим */ }
}

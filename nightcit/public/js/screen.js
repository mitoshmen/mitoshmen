// Полный экран: на Android и компьютере — кнопкой и сам при старте, на iPhone — через значок на экране «Домой».
const page = document.documentElement;
const ask = page.requestFullscreen ?? page.webkitRequestFullscreen;
const leave = document.exitFullscreen ?? document.webkitExitFullscreen;
const KEY = 'nightcit-full';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const save = (v) => { try { localStorage.setItem(KEY, v); } catch { /* закрытый режим */ } };

export const touch = matchMedia('(pointer: coarse)').matches;
export const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
// игра открыта со значка: браузерных полос нет
export const isApp = () => navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
export const canFull = !!ask;
export const isApple = /iPhone|iPod/.test(navigator.userAgent);

// lock — ещё и повернуть экран набок (умеет Android)
export async function goFull(lock = false) {
  if (!canFull) return false;
  try {
    if (!isFull()) await ask.call(page, { navigationUI: 'hide' });
    if (lock) await screen.orientation?.lock?.('landscape').catch(() => {});
    return true;
  } catch {
    return false;
  }
}
export const release = () => { try { screen.orientation?.unlock?.(); } catch { /* не умеет */ } };

// кнопка: вкл/выкл; выбор запоминается
export async function switchFull(lock) {
  if (isFull()) {
    save('off');
    await leave.call(document);
    return true;
  }
  save('on');
  return goFull(lock);
}
// сам, по нажатию «Играть» и «Поехали»: только на телефоне и если игрок не отказался
export const autoFull = (lock) => touch && !isApp() && read() !== 'off' && goFull(lock);

// подсказку про значок показываем один раз
export function hintOnce() {
  if (!isApple || canFull || isApp()) return false;
  try {
    if (localStorage.getItem('nightcit-hint')) return false;
    localStorage.setItem('nightcit-hint', '1');
  } catch { return false; }
  return true;
}

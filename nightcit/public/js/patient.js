// Загрузка, которая не сдаётся: сервер мог уснуть, а связь — моргнуть. Каждый файл пробуем до пяти раз.
import * as THREE from 'three';

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const PAUSES = [800, 2000, 4000, 8000];

for (const Loader of [THREE.FileLoader, THREE.ImageLoader]) {
  const { load } = Loader.prototype;
  Loader.prototype.load = function (url, done, progress, failed) {
    let tries = 0;
    const go = () => load.call(this, url, done, progress, (e) => (tries < PAUSES.length && !String(url).startsWith('blob:') ? setTimeout(go, PAUSES[tries++]) : failed?.(e)));
    return go();
  };
}

// свой запрос: если ответа нет дольше limit, спрашиваем снова
async function get(url, limit, read) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout?.(limit) });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return await read(r);
    } catch (e) {
      if (n >= PAUSES.length) throw e;
      await wait(PAUSES[n]);
    }
  }
}

export const getJson = (url, limit = 70000) => get(url, limit, (r) => r.json());
export const getBytes = (url, limit = 70000) => get(url, limit, (r) => r.arrayBuffer());

// сколько файлов уже пришло, от 0 до 1; показываем только рост
export function watch(show) {
  const manager = THREE.DefaultLoadingManager, before = manager.onProgress;
  let base = null, best = 0;
  manager.onProgress = (url, loaded, total) => {
    base ??= loaded - 1;
    if (total > base) show((best = Math.max(best, (loaded - base) / Math.max(8, total - base))));
  };
  return () => (manager.onProgress = before);
}

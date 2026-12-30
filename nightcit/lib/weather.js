// Погода в городе сейчас: Open-Meteo (open-meteo.com, CC BY 4.0, без ключа). Наружу уходят только координаты города.
import { invent, read, seasonOf } from '../public/js/weather.js';

const urlOf = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m`;
const FRESH = 15 * 60e3, OLD = 3 * 3600e3, AGAIN = 60e3; // раз в четверть часа; ответ старше трёх часов уже не «сейчас»; после ошибки ждём минуту

export function createWeather({ lat = 43.24, lon = 76.92, get = fetch, clock = Date.now, changed = () => {}, log = console.log } = {}) {
  let known = null, asked = -Infinity, busy = false, shown = '';
  const now = () => {
    const t = clock(), real = !!known && t - known.at < OLD;
    return { ...(real ? { kind: known.kind, temp: known.temp } : invent(t)), season: seasonOf(t), real };
  };
  async function ask() {
    const t = clock();
    if (busy || t - asked < (known && t - known.at < FRESH * 1.5 ? FRESH : AGAIN)) return;
    [busy, asked] = [true, t];
    try {
      const res = await get(urlOf(lat, lon), { signal: AbortSignal.timeout(8000) }), found = res.ok ? read(await res.json()) : null;
      if (!found) throw new Error(res.ok ? 'непонятный ответ' : `код ${res.status}`);
      if (!known) log(`погода: ${found.kind}, ${found.temp}°, open-meteo.com`);
      known = { ...found, at: t };
    } catch (e) {
      log('погода: пока своя,', e.message);
    } finally {
      busy = false;
    }
  }
  return {
    now,
    // зовут, пока в игре кто-то есть: спящий сервер никого не беспокоит
    async tick() {
      await ask();
      const v = now(), key = JSON.stringify(v);
      if (key !== shown) changed(v);
      shown = key;
    },
  };
}

// Погода и времена года. Без графики и зависимостей: тот же расчёт на сервере, в игре и в проверках.
// пока в городе всегда зима: другие времена года готовы, но выключены; null вернёт их по календарю
export const SEASON = 'winter';
export const SEASONS = { winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень' };
// cloud — облачность, rain и snow — сила осадков, fog — туман, wind — ветер, storm — гроза; всё 0…1
export const KINDS = {
  clear: { title: 'Ясно', cloud: 0.12, rain: 0, snow: 0, fog: 0, wind: 0.25, storm: 0 },
  clouds: { title: 'Пасмурно', cloud: 0.85, rain: 0, snow: 0, fog: 0.08, wind: 0.4, storm: 0 },
  fog: { title: 'Туман', cloud: 0.75, rain: 0, snow: 0, fog: 0.85, wind: 0.08, storm: 0 },
  rain: { title: 'Дождь', cloud: 0.92, rain: 0.6, snow: 0, fog: 0.2, wind: 0.45, storm: 0 },
  storm: { title: 'Гроза', cloud: 1, rain: 1, snow: 0, fog: 0.26, wind: 0.8, storm: 1 },
  snow: { title: 'Снег', cloud: 0.8, rain: 0, snow: 0.65, fog: 0.14, wind: 0.35, storm: 0 },
  sleet: { title: 'Снег с дождём', cloud: 0.95, rain: 0.42, snow: 0.45, fog: 0.18, wind: 0.5, storm: 0 },
  blizzard: { title: 'Метель', cloud: 1, rain: 0, snow: 1, fog: 0.72, wind: 1, storm: 0 },
};
// что бывает в это время года: выбор в игре и доли для придуманной погоды
export const USUAL = {
  winter: { clear: 3, clouds: 2, snow: 4, sleet: 1.5, blizzard: 1 },
  spring: { clear: 4, clouds: 2, fog: 0.5, rain: 3, storm: 1 },
  summer: { clear: 7, clouds: 1, rain: 1, storm: 1 },
  autumn: { clear: 4, clouds: 3, fog: 1, rain: 2 },
};
// обычная температура ночью и днём
const WARM = { winter: [-9, -1], spring: [8, 19], summer: [18, 32], autumn: [6, 17] };
const COOL = { clear: 0, clouds: -2, fog: -3, rain: -5, storm: -7, snow: -1, sleet: 3, blizzard: -5 };
// сколько снега лежит зимой: без снегопада дорогу раскатывают и чистят, в мокрый снег она в каше
const LIE = { clear: 0.93, clouds: 0.93, sleet: 0.76 };

const HOUR = 3600e3, local = (date) => new Date(+date + 5 * HOUR); // Алматы и Астана живут по UTC+5
export const seasonOf = (date) => ['winter', 'spring', 'summer', 'autumn'][Math.floor(((local(date).getUTCMonth() + 1) % 12) / 3)];

// та же минута суток, но в середине другого времени года: летом светает рано, зимой темнеет в пять
export function dateIn(season, date) {
  if (!season || season === seasonOf(date)) return date;
  const d = local(date);
  d.setUTCMonth({ winter: 0, spring: 3, summer: 6, autumn: 9 }[season], 15);
  return new Date(+d - 5 * HOUR);
}

// снегом летом не засыплет: осадки остаются, но становятся дождём, и наоборот
export function suit(kind, season) {
  if (season === 'winter') return { rain: 'sleet', storm: 'sleet', fog: 'clouds' }[kind] ?? kind;
  return { snow: 'rain', sleet: 'rain', blizzard: 'storm' }[kind] ?? kind;
}

const dice = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// пока настоящей погоды нет: каждые три часа своя, у всех игроков одна и та же
export function invent(date, season = seasonOf(date)) {
  const list = Object.entries(USUAL[season]), whole = list.reduce((s, [, v]) => s + v, 0);
  let pick = dice(Math.floor(+date / (3 * HOUR))) * whole;
  const kind = (list.find(([, v]) => (pick -= v) < 0) ?? list[0])[0];
  return { kind, temp: usual(season, kind, date) };
}
export function usual(season, kind, date) {
  const [night, day] = WARM[season], h = local(date).getUTCHours() + local(date).getUTCMinutes() / 60;
  const temp = Math.round(night + (day - night) * (0.5 + 0.5 * Math.cos(((h - 15) / 12) * Math.PI)) + COOL[kind]);
  return kind === 'sleet' ? Math.max(0, temp) : temp; // в мороз дождя не бывает
}

// ответ Open-Meteo → наша погода; непонятный ответ — null. Коды: https://open-meteo.com/en/docs (WMO)
export function read(report) {
  const { weather_code: code, temperature_2m: temp, wind_speed_10m: wind, cloud_cover: cloud } = report?.current ?? {};
  if (![code, temp, wind, cloud].every(Number.isFinite) || Math.abs(temp) > 60) return null;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const kind = code >= 95 ? 'storm' : snow ? (wind > 32 || code === 75 ? 'blizzard' : 'snow') : code >= 51 ? 'rain' : code >= 45 ? 'fog' : cloud > 60 ? 'clouds' : 'clear';
  return { kind, temp: Math.round(temp) };
}

// насколько скользко, 0…1: rough — чем меньше улица, тем больше на ней снега; gust — порывы метели
export function slippery({ cover, soak, snow }, rough, gust = 0.5) {
  return Math.min(1, Math.max(rough * cover * (0.85 + 0.3 * gust * (0.6 + 0.4 * snow)), soak * 0.28));
}

// состояние, которое плавно догоняет цель: дождь начинается, лужи высыхают, снег тает не сразу
export function createSky(season, kind) {
  const lie = (s, k) => (s === 'winter' ? LIE[k] ?? 1 : 0), damp = (s, to) => (to.rain ? (s === 'winter' ? 0.7 : 1) : s === 'winter' ? 0 : to.fog > 0.5 ? 0.35 : 0);
  const now = { ...KINDS[kind], cover: lie(season, kind), soak: damp(season, { ...KINDS[kind], fog: 0 }), season, kind };
  delete now.title;
  return {
    now,
    aim(season2, kind2) { [now.season, now.kind] = [season2, kind2]; },
    step(dt, fast = false) {
      const to = KINDS[now.kind], k = fast ? 1 : 1 - Math.exp(-dt / 5);
      for (const key of ['cloud', 'rain', 'snow', 'fog', 'wind', 'storm']) now[key] += (to[key] - now[key]) * k;
      const move = (key, goal, time) => { now[key] = fast ? goal : now[key] + Math.max(-dt / time, Math.min(dt / time, goal - now[key])); };
      move('cover', lie(now.season, now.kind), now.season === 'winter' && now.cover > 0.7 ? 400 : 4); // снегопад заметает улицу минуту с небольшим
      move('soak', damp(now.season, to), to.rain ? 14 : 70); // намокает быстро, сохнет дольше минуты
      return now;
    },
  };
}

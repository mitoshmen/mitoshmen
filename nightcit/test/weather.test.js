import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, SEASON, SEASONS, USUAL, createSky, dateIn, invent, read, seasonOf, slippery, suit, usual } from '../public/js/weather.js';
import { createWeather } from '../lib/weather.js';
import { astanaClock, daylight } from '../public/js/astana.js';

const at = (s) => new Date(s);
const report = (v) => ({ current: { temperature_2m: 3.4, weather_code: 0, cloud_cover: 10, wind_speed_10m: 5, ...v } });

test('время года меняется по календарю Алматы', () => {
  assert.equal(seasonOf(at('2026-02-28T18:59:00Z')), 'winter'); // 23:59 в Алматы
  assert.equal(seasonOf(at('2026-02-28T19:00:00Z')), 'spring');
  assert.equal(seasonOf(at('2026-06-10')), 'summer');
  assert.equal(seasonOf(at('2026-11-30')), 'autumn');
  assert.equal(seasonOf(at('2026-12-28')), 'winter');
});

test('в чужом сезоне часы те же, а солнце его', () => {
  const evening = at('2026-12-28T14:00:00Z'), july = dateIn('summer', evening);
  assert.equal(astanaClock(july), astanaClock(evening));
  assert.equal(seasonOf(july), 'summer');
  assert.ok(daylight(july) > 0.9 && daylight(evening) < 0.2); // семь вечера: летом светло, зимой темно
  assert.equal(dateIn('winter', evening), evening);
});

test('летом снег не идёт, зимой не бывает дождя', () => {
  for (const season of Object.keys(SEASONS)) for (const kind of Object.keys(KINDS)) {
    const v = KINDS[suit(kind, season)];
    if (season === 'winter') assert.ok(!v.rain || v.snow > 0); // зимой дождь бывает только со снегом
    else assert.equal(v.snow, 0);
    for (const k of Object.keys(USUAL[season])) assert.equal(suit(k, season), k);
  }
});

test('придуманная погода одна у всех и бывает разной', () => {
  assert.deepEqual(invent(at('2026-07-01T08:00:00Z')), invent(at('2026-07-01T08:00:00Z')));
  const kinds = new Set(Array.from({ length: 200 }, (_, i) => invent(new Date(Date.UTC(2026, 6, 1, i * 3))).kind));
  assert.deepEqual([...kinds].sort(), Object.keys(USUAL.summer).sort());
  assert.ok(usual('summer', 'clear', at('2026-07-01T10:00:00Z')) > usual('summer', 'clear', at('2026-07-01T22:00:00Z')));
});

test('ответ погодного сервиса становится нашей погодой', () => {
  const kind = (v) => read(report(v))?.kind;
  assert.equal(kind({}), 'clear');
  assert.equal(kind({ cloud_cover: 90, weather_code: 3 }), 'clouds');
  assert.equal(kind({ weather_code: 45 }), 'fog');
  assert.equal(kind({ weather_code: 63 }), 'rain');
  assert.equal(kind({ weather_code: 81 }), 'rain');
  assert.equal(kind({ weather_code: 73 }), 'snow');
  assert.equal(kind({ weather_code: 75 }), 'blizzard');
  assert.equal(kind({ weather_code: 85, wind_speed_10m: 40 }), 'blizzard');
  assert.equal(kind({ weather_code: 95 }), 'storm');
  assert.equal(read(report({})).temp, 3);
  for (const bad of [null, {}, { current: {} }, report({ temperature_2m: 'x' }), report({ temperature_2m: 900 })]) assert.equal(read(bad), null);
});

test('небо меняется плавно: лужи набираются быстрее, чем сохнут, снег тает', () => {
  const sky = createSky('winter', 'snow');
  assert.equal(sky.now.cover, 1);
  sky.aim('spring', 'rain');
  sky.step(1);
  assert.ok(sky.now.cover < 1 && sky.now.cover > 0.5 && sky.now.rain > 0 && sky.now.rain < 0.6);
  for (let i = 0; i < 400; i++) sky.step(0.1);
  assert.ok(sky.now.cover === 0 && sky.now.soak === 1 && Math.abs(sky.now.rain - 0.6) < 0.01);
  sky.aim('spring', 'clear');
  for (let i = 0; i < 200; i++) sky.step(0.1);
  assert.ok(sky.now.soak > 0.5 && sky.now.rain < 0.05); // дождь кончился, а мокро ещё
  for (let i = 0; i < 600; i++) sky.step(0.1);
  assert.equal(sky.now.soak, 0);
});

test('скользко на снегу, чуть скользко в дождь, сухим летом — нет', () => {
  const on = (season, kind) => slippery(createSky(season, kind).now, 0.75);
  assert.ok(on('winter', 'blizzard') > 0.7 && on('winter', 'clear') > 0.6);
  assert.ok(on('autumn', 'rain') > 0.1 && on('autumn', 'rain') < 0.4);
  assert.equal(on('summer', 'clear'), 0);
});

test('сервер спрашивает погоду раз в четверть часа и переживает её отсутствие', async () => {
  let t = Date.UTC(2026, 11, 28, 6), calls = [], answer = () => ({ ok: true, json: async () => report({ weather_code: 73, temperature_2m: -4.6 }) });
  const news = [], w = createWeather({ clock: () => t, changed: (v) => news.push(v), log: () => {}, get: async (url) => (calls.push(url), answer()) });
  assert.equal(w.now().real, false); // до ответа — своя
  await w.tick();
  assert.deepEqual(w.now(), { kind: 'snow', temp: -5, season: 'winter', real: true });
  assert.equal(news.length, 1);
  t += 5 * 60e3;
  await w.tick();
  assert.equal(calls.length, 1); // рано
  answer = () => { throw new Error('нет сети'); };
  t += 11 * 60e3;
  await w.tick();
  assert.equal(calls.length, 2);
  assert.equal(w.now().real, true); // старый ответ ещё годен
  t += 4 * 3600e3;
  await w.tick();
  assert.equal(w.now().real, false); // устарел: показываем обычную
  answer = () => ({ ok: false, status: 429 });
  t += 61e3;
  await w.tick();
  assert.equal(w.now().real, false);
  assert.ok(calls.every((url) => !/name|mail|id=/.test(url)));
});

test('в окне «Погода» только зимние виды: ясно, снег, снег с дождём и метель', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const row = [...page.match(/data-set="weather".*/)[0].matchAll(/data-value="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(row, ['auto', 'clear', 'snow', 'sleet', 'blizzard']);
  assert.equal(SEASON, 'winter');
  for (const kind of Object.keys(KINDS)) assert.ok(suit(kind, SEASON) in USUAL.winter, kind);
});

test('снег с дождём: дорога мокрая и в каше, мороза нет; в снегопад её заметает', () => {
  const sky = createSky('winter', 'sleet').now;
  assert.ok(sky.rain > 0.3 && sky.snow > 0.3 && sky.soak > 0.5 && sky.cover > 0.5 && sky.cover < 0.8);
  assert.ok(usual('winter', 'sleet', at('2026-12-28T22:00:00Z')) >= 0);
  const falls = createSky('winter', 'clear');
  falls.aim('winter', 'snow');
  for (let i = 0; i < 100; i++) falls.step(0.1);
  assert.ok(falls.now.cover < 0.98); // не мгновенно
  for (let i = 0; i < 600; i++) falls.step(0.1);
  assert.equal(falls.now.cover, 1);
});

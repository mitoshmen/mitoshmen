// Погода в городе у этого игрока: что сказал сервер, что игрок выбрал сам, как одно плавно переходит в другое. Плюс кнопка с градусником и окно «Погода».
import { KINDS, SEASON, createSky, dateIn, invent, seasonOf, suit, usual } from '../weather.js';
import { air, dressSeason } from './season.js';
import { town } from './towns.js';

const $ = (id) => document.getElementById(id);
const ICON = { clear: 'i-sun', clouds: 'i-cloud', fog: 'i-fog', rain: 'i-rain', storm: 'i-storm', snow: 'i-snow', sleet: 'i-sleet', blizzard: 'i-snow' };
export const degrees = (t) => `${t > 0 ? '+' : t < 0 ? '−' : ''}${Math.abs(t)}°`;

export function createClimate({ settings, now, thunder }) {
  let heard = null, wish = null, sky = null, flash = 0, next = 6, shown = '', moving = true, turned = null;
  // что должно быть сейчас: выбор игрока, иначе как на улице
  function want() {
    const date = now(), fresh = town.warm ? { kind: 'clear', temp: 26, real: false, ...heard, season: 'summer' } : null; // там всегда тепло
    if (fresh) fresh.kind = suit(fresh.kind, 'summer');
    const real = fresh ?? heard ?? { ...invent(date), season: seasonOf(date), real: false };
    const season = town.warm ? 'summer' : SEASON ?? real.season;
    const own = settings.weather !== 'auto', kind = own ? suit(settings.weather, season) : season === real.season ? real.kind : suit(real.kind, season);
    return { season, kind, temp: !own && season === real.season ? real.temp : usual(season, kind, dateIn(season, date)), real: !own && season === real.season && !!real.real };
  }
  function aim(at = want()) {
    const first = !sky, turns = first || at.season !== wish.season;
    wish = at;
    sky ??= createSky(at.season, at.kind);
    if (turns) {
      dressSeason(at.season);
      turned?.(at.season);
    }
    sky.aim(at.season, at.kind);
    if (first) sky.step(0, true);
    moving = true;
    show();
  }
  function show() {
    const text = `${wish.kind}${wish.temp}`;
    if (text !== shown) {
      shown = text;
      $('sky-icon').setAttribute('href', `#${ICON[wish.kind]}`);
      $('sky-temp').textContent = degrees(wish.temp);
      $('d-sky').ariaLabel = `Погода: ${KINDS[wish.kind].title}, ${degrees(wish.temp)}`;
    }
    if ($('weather').hidden) return;
    $('weather-now').textContent = `${KINDS[wish.kind].title}, ${degrees(wish.temp)}`;
    const from = heard?.real ? `${town.at.replace('в', 'В')} сейчас ${degrees(heard.temp)}, ${KINDS[heard.kind].title.toLowerCase()}` : `Настоящая погода ${town.at} пока не пришла, показываем обычную для этого времени года`;
    $('weather-real').textContent = from;
  }
  aim();
  return {
    get season() { return wish.season; },
    get kind() { return wish.kind; },
    get temp() { return wish.temp; },
    get now() { return sky.now; },
    get moving() { return moving; },
    get warm() { return wish.season !== 'winter'; },
    // 0…1 — видно ли пар изо рта и из трубы
    get cold() { return Math.max(0, Math.min(1, (8 - wish.temp) / 8)); },
    set turned(v) { turned = v; },
    date: () => dateIn(wish.season, now()),
    heard(m) { heard = m; aim(); },
    refresh() { aim(); },
    show,
    // возвращает яркость молнии 0…1
    step(dt) {
      const old = { ...sky.now }, s = sky.step(dt);
      moving = Object.keys(old).some((k) => k !== 'cover' && typeof s[k] === 'number' && Math.abs(s[k] - old[k]) > 1e-5);
      air.uCover.value = s.cover;
      air.uSoak.value = s.soak;
      air.uRain.value = s.rain;
      flash *= Math.exp(-dt * 7);
      if (s.storm > 0.5 && (next -= dt) < 0) {
        const again = Math.random() < 0.45; // молния часто бьёт дважды
        next = again ? 0.12 + Math.random() * 0.12 : 7 + Math.random() * 14;
        flash = 0.55 + Math.random() * 0.45;
        if (!again) thunder(600 + Math.random() * 2600);
      }
      return flash;
    },
  };
}

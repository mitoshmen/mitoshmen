// Экран тюнинга: машина стоит на улице, камера ходит вокруг, деталь сначала примеряют, потом покупают
import { tg } from '../money.js';
import { HEIRS } from './physics.js';
import { COLORS, RAINBOW, SLOTS, STOCK, cleanOwned, fitted, owns, priceOf } from './tuning.js';

const $ = (id) => document.getElementById(id);
const KEY = 'nightcit-tune';
// откуда смотреть на деталь: угол вокруг машины (0 — сзади), высота, расстояние
const EYE = { rims: [1.75, 0.75, 4.3], metal: [1.75, 0.75, 4.3], tint: [1.35, 1.3, 5.2], drop: [1.6, 0.9, 5.8], pipe: [0.32, 0.8, 4.2], neon: [0.75, 2.1, 6.4], film: [2.45, 1.5, 6], wing: [0.5, 1.9, 5], tyres: [1.75, 0.75, 4.6], color: [2.4, 1.6, 6.2] };
const TABS = [...SLOTS.map((s) => s.id), 'color'];

export function createTuner({ send, note, rig, fit, choice, money, ready, sound, motor, aim, stage, blocked }) {
  let owned = cleanOwned(null), trial = null, tab = 0, open = false, wait = false, seen = null, known = false, free = null;
  const builds = (() => {
    try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
  })();
  for (const [old, next] of Object.entries(HEIRS)) { // старых машин больше нет: их сборка и цвет переходят к наследнице
    if (builds[old]) builds[next] ??= builds[old];
    if (builds.last === old) builds.last = next;
    delete builds[old];
    delete builds.hues?.[old];
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(builds)); } catch { /* закрытый режим */ } };
  // пока сервер не сказал, что куплено, верим браузеру; чужое сервер друзьям всё равно не покажет
  const build = (kind = choice.kind) => fitted(builds[kind], known ? owned : null);

  // машина и её цвет запоминаются до следующего раза
  function remember() {
    (builds.hues ??= {})[choice.kind] = choice.color;
    builds.last = choice.kind;
    save();
  }

  function items() {
    const slot = SLOTS[tab], list = slot ? slot.items : COLORS.map((c) => [c]);
    $('tune-items').replaceChildren(...list.map(([title, price, paint], i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio' }), mine = !slot || owns(owned, tab, i);
      const on = slot ? trial[tab] === i : Number.parseInt(title.slice(1), 16) === choice.color;
      b.ariaChecked = String(on);
      if (slot && i && ['rims', 'pipe', 'wing', 'tyres'].includes(slot.id)) b.append(Object.assign(document.createElement('img'), { src: `img/tune/${slot.id}-${i}.webp`, alt: '', width: 58, height: 58 }));
      else if (!slot || paint !== undefined) {
        const dot = document.createElement('i');
        dot.style.background = !slot ? title : slot.id === 'neon' && i === RAINBOW ? 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' : `#${paint.toString(16).padStart(6, '0')}`;
        b.append(dot);
      }
      if (slot) {
        b.append(title);
        if (i) b.append(Object.assign(document.createElement('small'), { textContent: mine ? 'Ваше' : `${tg(price)}`, className: mine ? 'mine' : '' }));
      } else b.ariaLabel = `Цвет ${i + 1}`;
      b.onclick = () => (slot ? tryOn(i) : paintIt(title));
      return b;
    }));
    foot();
  }
  function foot() {
    const slot = SLOTS[tab], item = slot ? trial[tab] : 0, mine = !slot || owns(owned, tab, item);
    $('tune-money').textContent = `${tg(money())}`;
    $('tune-buy').hidden = mine;
    if (!mine) $('tune-buy').textContent = wait ? 'Покупаем…' : `Купить «${slot.items[item][0]}» за ${tg(priceOf(tab, item))}`;
  }
  function tabs() {
    $('tune-tabs').replaceChildren(...TABS.map((id, i) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', role: 'tab', textContent: SLOTS[i]?.title ?? 'Цвет кузова' });
      b.ariaSelected = String(i === tab);
      b.onclick = () => {
        tab = i;
        aim();
        for (const x of $('tune-tabs').children) x.ariaSelected = String(x === b);
        b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        items();
      };
      return b;
    }));
  }
  function wear(next) {
    rig().dress(next);
    if (tab === 4) motor();
  }
  function keep(slot, item) {
    const now = [...(build() ?? STOCK)];
    now[slot] = item;
    builds[choice.kind] = now;
    save();
  }
  function tryOn(item) {
    if (SLOTS[tab].id === 'pipe' && item && voiced.electric) return note('У электромобиля нет выхлопа');
    trial[tab] = item;
    if (owns(owned, tab, item)) keep(tab, item);
    wear(trial);
    sound.door();
    items();
  }
  function paintIt(hex) {
    choice.color = Number.parseInt(hex.slice(1), 16);
    remember();
    rig().paint(choice.color);
    items();
  }
  // выхлоп меняет голос мотора
  function voiced(car) {
    voiced.electric = !!car.engine.electric;
    const pipe = (open ? trial : build(choice.kind))?.[4] ?? 0;
    if (!pipe || car.engine.electric) return car;
    return { ...car, model: `${car.model}:${pipe}`, engine: { ...car.engine, loud: (car.engine.loud ?? 1) + [0, 0.08, 0.3, 0.6][pipe] } };
  }

  $('tune-buy').onclick = () => {
    if (wait) return;
    const price = priceOf(tab, trial[tab]);
    if (money() < price) return note(`Не хватает ${tg(price - money())}. Заработайте в такси, доставке или на дрифте`, 4500);
    wait = true;
    foot();
    send({ t: 'tune', slot: tab, item: trial[tab] });
    setTimeout(() => {
      wait = false;
      if (open) foot();
    }, 4000);
  };
  function close() {
    if (!open) return;
    open = false;
    $('tune').hidden = true;
    document.body.classList.remove('tuning');
    seen = null;
    rig().dress(build()).then(() => stage(false)); // непокупленное снимаем
    motor();
  }
  $('tune-close').onclick = close;

  return {
    build, voiced, close, remember,
    hue: (kind, stock) => (Number.isInteger(builds.hues?.[kind]) ? builds.hues[kind] & 0xffffff : stock),
    get last() { return builds.last; },
    get open() { return open; },
    get shown() { return build(); },
    get tyres() { return (open ? trial : build())?.[8] ?? 0; }, // что видят друзья: только купленное
    show() {
      if (!ready()) return note('Остановитесь и закончите дела: тюнинг делают на стоящей машине');
      open = true;
      stage(true);
      trial = [...(build() ?? STOCK)];
      voiced.electric = false;
      motor();
      aim();
      $('tune').hidden = false;
      document.body.classList.add('tuning');
      tabs();
      items();
    },
    own(v) {
      owned = cleanOwned(v);
      known = true;
      if (open) items();
    },
    answer({ slot, item, error }) {
      wait = false;
      if (error) {
        if (open) foot();
        return note(error, 4500);
      }
      keep(slot, item);
      sound.coins();
      note(`${SLOTS[slot].title}: «${SLOTS[slot].items[item][0]}» куплено, подходит ко всем вашим машинам`, 4500);
      if (open) items();
    },
    // камера вокруг машины; машина в свободной от панели части экрана
    view(camera, target, me, orbit, pitch, dt) {
      const [first, high, far] = EYE[TABS[tab]], tall = camera.aspect < 1, k = seen ? Math.min(1, dt * 5) : 1, long = (fit().nose - fit().tail) / 4.8;
      // стена или столб между камерой и машиной: смотрим с другого борта
      const clear = (v) => [0.55, 0.8, 1, 1.12].every((f) => {
        const r = far * long * (tall ? 1.6 : 1.12) * f, h = me.heading + v + orbit * 1.4;
        return !blocked(me.x - Math.sin(h) * r, me.z - Math.cos(h) * r);
      });
      if (free?.tab !== tab || Math.hypot(free.x - me.x, free.z - me.z) > 1) free = { tab, x: me.x, z: me.z, turn: [first, -first, first + 0.6, -first - 0.6, first - 0.6, 0.6 - first].find(clear) ?? first };
      const { turn } = free;
      seen ??= { turn, high, far };
      seen.turn += (turn - seen.turn) * k;
      seen.high += (high - seen.high) * k;
      seen.far += (far * long * (tall ? 1.6 : 1.12) - seen.far) * k;
      const a = me.heading + seen.turn + orbit * 1.4, reach = seen.far, sin = Math.sin(a), cos = Math.cos(a), side = tall ? 0 : reach * 0.25;
      camera.fov = tall ? 60 : 46;
      camera.position.set(me.x - sin * reach - cos * side, me.y + Math.max(0.35, seen.high + pitch * 4), me.z - cos * reach + sin * side);
      camera.lookAt(target.set(me.x - cos * side, me.y + (tall ? -reach * 0.17 : 0.55), me.z + sin * side));
    },
  };
}

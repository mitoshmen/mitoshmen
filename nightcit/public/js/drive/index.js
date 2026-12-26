// Режим езды по Алматы: своя сцена, машина, камеры, приборы, карта, боты и другие водители
import * as THREE from 'three';
import { astanaClock, daylight, now } from '../astana.js';
import { prop } from '../props.js';
import { label } from '../kit.js';
import { CARS, createCar, step } from './physics.js';
import { createCity } from './city.js';
import { createStreets } from './streets.js';
import { createTraffic } from './traffic.js';
import { makeCar, FIT, LEFT, RIGHT, HEAD, BRAKE, BACK } from './carmodel.js';
import { createSky } from './sky.js';
import { createFx } from './fx.js';
import { createDash } from './dash.js';
import { loadSettings, saveSettings, QUALITY } from './settings.js';

const $ = (id) => document.getElementById(id);
const STREETS = ['Әл-Фараби даңғылы', 'Төле би көшесі', 'Рысқұлов даңғылы', 'Розыбакиев көшесі', 'Абай даңғылы', 'Достық даңғылы', 'Саин көшесі', 'Райымбек даңғылы', 'Назарбаев даңғылы', 'Сейфуллин даңғылы', 'Жандосов көшесі', 'Тимирязев көшесі'];
const COLORS = ['#1d4fa8', '#e9ecf2', '#15161c', '#b3121f', '#8b929e', '#2a9d8f', '#e08a1e'];
const VIEWS = ['сзади', 'из салона', 'с капота', 'сверху'];
const SPAN = 15600; // метров на большой карте
const geo = (lat, lon, city) => [(lon - city.data.lon) * 111320 * Math.cos((city.data.lat * Math.PI) / 180), (city.data.lat - lat) * 111132];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDrive({ renderer, send, note, onExit, others, clock }) {
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 9000);
  const settings = loadSettings();
  const touch = matchMedia('(pointer: coarse)').matches;
  let level = touch ? 'mid' : 'high';

  let city = null, streets, traffic, sky, fx, me, rig, cockpit, wheelView, gauges, headlights;
  let loading = false, active = false, cam = 0, sound = null, sent = 0, street = '', checked = 0, night = 0, clockAt = -100, town = null;
  let signal = 0, hazard = false, lampsOn = null, turned = 0, wheelTurn = null, lastAccel = 0, crashed = -10, ticking = false;
  const cars = new Map(), drivers = new Map(), held = new Set();
  const choice = { kind: 'barys', color: CARS.barys.color };
  const dashCanvas = $('dash'), dash = createDash(dashCanvas);
  const quality = () => QUALITY[settings.quality === 'auto' ? level : settings.quality] ?? QUALITY.mid;

  // ---------- экран: стоя, лёжа или повёрнутый ----------
  const size = () => {
    const w = innerWidth, h = innerHeight;
    const flip = active && settings.screen === 'land' && h > w;
    document.body.classList.toggle('turned', flip);
    document.body.classList.toggle('tall', !flip && h > w);
    return flip ? [h, w] : [w, h];
  };
  function fit() {
    if (!active) return;
    const [w, h] = size(), q = quality();
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    $('drive').style.setProperty('--k', settings.size / 100);
    fx?.setFlakes(settings.snow === 'on' ? q.flakes : 0);
    clockAt = -100;
  }
  addEventListener('resize', fit);

  // если кадры идут медленно, сами упрощаем картинку
  let frames = 0, spent = 0;
  function tune(dt) {
    if (settings.quality !== 'auto' || document.hidden) return;
    spent += dt;
    if (++frames < 90) return;
    const mean = spent / frames;
    frames = spent = 0;
    if (mean < 0.036 || level === 'low') return;
    level = level === 'high' ? 'mid' : 'low';
    streets.rebuild();
    fit();
  }

  function scenery() {
    const [tx, tz] = geo(43.2333, 76.9756, city);
    const tower = prop(scene, 'tv_tower', tx, 0, tz);
    tower.traverse((o) => o.isMesh && (o.material = Object.assign(o.material.clone(), { fog: false })));
    const [hx, hz] = geo(43.2431, 76.9574, city);
    prop(scene, 'hotel_kz', hx, 0, hz);
  }

  function setCar() {
    if (rig) scene.remove(rig.root);
    rig = makeCar(choice.kind, choice.color, { full: true, plate: 'KZ 777 NCT' });
    scene.add(rig.root);
    // салон для вида от водителя: приборы на щитке настоящие
    cockpit = new THREE.Group();
    prop(cockpit, 'cockpit', 0, 0, 0);
    wheelView = prop(cockpit, 'steering', 0, -0.47, 0.5);
    wheelView.rotation.x = 0.35;
    wheelView.rotation.order = 'XYZ';
    gauges ??= new THREE.CanvasTexture(dashCanvas);
    gauges.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.315, 0.135), new THREE.MeshBasicMaterial({ map: gauges, transparent: true }));
    cockpit.add(panel);
    panel.position.set(0, -0.3, 0.6);
    panel.lookAt(0, 0, 0);
    cockpit.position.set(...FIT[choice.kind].eye);
    rig.root.add(cockpit);
    headlights = new THREE.SpotLight(0xfff0d0, 0, 80, 0.5, 0.7, 1);
    headlights.position.set(0, 0.8, 2);
    headlights.target.position.set(0, -0.6, 16);
    rig.root.add(headlights, headlights.target);
    view(cam);
  }

  function view(n) {
    cam = n % VIEWS.length;
    cockpit.visible = cam === 1;
    rig.body.visible = cam !== 1 && cam !== 2;
    for (const w of rig.wheels) w.hub.visible = rig.body.visible;
    $('d-cam').ariaLabel = `Камера: ${VIEWS[cam]}`;
    dashCanvas.classList.toggle('inside', cam === 1);
  }

  function teleport(x, z, name) {
    const spot = city.place(name, x, z);
    if (!spot) return;
    Object.assign(me, spot, { speed: 0, gear: 1, steer: 0, course: spot.heading, slip: 0 });
    fx.break();
    chase = null;
    streets.update(me.x, me.z, Math.round(quality().see), quality().rich, true);
  }

  async function start() {
    if (loading) return;
    loading = true;
    const go = $('garage-go'), text = go.textContent;
    go.textContent = 'Загружаем улицы…';
    try {
      if (!city) {
        const file = await fetch('almaty/map.json');
        if (!file.ok) throw new Error(file.status);
        const loaded = createCity(await file.json());
        streets = await createStreets(scene, loaded);
        city = loaded;
        traffic = createTraffic(city, () => clock() / 1000 - 1.75e9);
        sky = createSky(scene, renderer);
        fx = createFx(scene);
        scenery();
      }
    } catch (e) {
      console.error(e);
      note('Не получилось загрузить карту, проверьте интернет');
      return;
    } finally {
      loading = false;
      go.textContent = text;
    }
    const keep = me;
    me = createCar(choice.kind, keep?.x, keep?.z, keep?.heading);
    active = true;
    town = { ratio: renderer.getPixelRatio(), tone: renderer.toneMapping, exposure: renderer.toneMappingExposure };
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    document.body.classList.add('driving');
    $('garage').hidden = true;
    $('drive').hidden = false;
    setCar();
    if (!keep) teleport(...geo(43.2185, 76.9275, city).map((v) => v + (Math.random() - 0.5) * 240), 'Әл-Фараби даңғылы');
    else streets.update(me.x, me.z, Math.round(quality().see), quality().rich, true);
    fit();
    engine(true);
  }

  function exit() {
    active = false;
    held.clear();
    engine(false);
    send({ t: 'drive', off: true });
    for (const id of ['drive', 'citymap', 'setup']) $(id).hidden = true;
    document.body.classList.remove('driving', 'turned', 'tall');
    if (document.fullscreenElement) document.exitFullscreen();
    renderer.setPixelRatio(town.ratio);
    renderer.toneMapping = town.tone;
    renderer.toneMappingExposure = town.exposure;
    onExit();
    dispatchEvent(new Event('resize'));
  }

  // ---------- звук ----------
  // мотор: два генератора, высота тона следует за оборотами
  function engine(on) {
    if (!on) return void sound?.ctx.suspend();
    if (!sound) {
      const ctx = new (window.AudioContext ?? window.webkitAudioContext)();
      const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      gain.gain.value = 0.05;
      const tones = [['sawtooth', 1], ['square', 0.5]].map(([type, mul]) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.connect(filter);
        osc.start();
        return { osc, mul };
      });
      filter.connect(gain).connect(ctx.destination);
      sound = { ctx, gain, filter, tones, muted: false };
    }
    sound.ctx.resume();
  }
  function beep(freqs, length, volume, type = 'square') {
    if (!sound || sound.muted) return;
    for (const f of freqs) {
      const osc = sound.ctx.createOscillator(), gain = sound.ctx.createGain();
      osc.type = type;
      osc.frequency.value = f;
      gain.gain.value = volume;
      gain.gain.setTargetAtTime(0, sound.ctx.currentTime + length * 0.7, length * 0.1);
      osc.connect(gain).connect(sound.ctx.destination);
      osc.start();
      osc.stop(sound.ctx.currentTime + length * 1.4);
    }
  }
  const horn = () => beep([415, 520], 0.45, 0.06);

  // ---------- карта ----------
  function drawMap(cv, cx, cz, span, turn) {
    const g = cv.getContext('2d'), side = cv.width, k = side / span, wide = span > 2000;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#131a2b';
    g.fillRect(0, 0, side, side);
    g.translate(side / 2, side / 2);
    g.rotate(turn);
    g.scale(k, k);
    g.translate(-cx, -cz);
    for (const [list, color] of [[city.parks, '#1f3d35'], [city.water, '#1d4066']]) {
      if (!wide) break;
      g.fillStyle = color;
      for (const p of list) {
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.fill();
      }
    }
    const near = wide ? null : [...city.around(cx, cz, 2)].flatMap(([, t]) => t.roads);
    g.lineCap = g.lineJoin = 'round';
    for (const n of [3, 2, 1, 0]) {
      if (wide && n === 3) continue;
      g.strokeStyle = ['#ffc061', '#e9edf7', '#93a2c4', '#4b5878'][n];
      g.lineWidth = wide ? [2.6, 1.8, 1][n] / k : [13, 11, 9, 6][n];
      g.beginPath();
      if (wide) {
        for (const { pts, level: l } of city.roads) if (l === n) {
          g.moveTo(pts[0], pts[1]);
          for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
        }
      } else for (const s of near) if (s.level === n) {
        g.moveTo(s.ax, s.az);
        g.lineTo(s.bx, s.bz);
      }
      g.stroke();
    }
    // машины: живые игроки ярко, боты бледно
    const dot = (x, z, color, r) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, z, r / k, 0, 7);
      g.fill();
    };
    if (!wide) for (const { bot } of cars.values()) dot(bot.x, bot.z, '#8ea0c8', 2.6);
    for (const { p } of drivers.values()) dot(p.drive.x, p.drive.z, '#46e08a', wide ? 7 : 5);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function bigMap() {
    const cv = $('map-big');
    drawMap(cv, 0, 0, SPAN, 0);
    const g = cv.getContext('2d'), k = cv.width / SPAN;
    const px = (x, z) => [cv.width / 2 + x * k, cv.height / 2 + z * k];
    g.font = 'bold 16px system-ui, sans-serif';
    g.textAlign = 'center';
    STREETS.forEach((name, i) => {
      const spot = city.place(name, ((i % 3) - 1) * 2500, ((i % 4) - 1.5) * 1500);
      if (!spot) return;
      const [x, y] = px(spot.x, spot.z), short = name.replace(/ (даңғылы|көшесі)$/, '');
      g.lineWidth = 5;
      g.strokeStyle = '#0b1020';
      g.strokeText(short, x, y);
      g.fillStyle = '#fff';
      g.fillText(short, x, y);
    });
    const [x, y] = px(me.x, me.z);
    g.fillStyle = '#ff2f7a';
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, 9, 0, 7);
    g.fill();
    g.stroke();
  }
  const toggle = (id, open) => {
    const panel = $(id), show = open ?? panel.hidden;
    for (const other of ['citymap', 'setup']) $(other).hidden = other !== id || !show;
    return show;
  };
  $('d-map').onclick = $('minimap').onclick = () => toggle('citymap') && bigMap();
  $('map-close').onclick = () => toggle('citymap', false);
  $('map-big').onclick = (e) => {
    // offsetX считается внутри холста, поэтому верен и на повёрнутом экране
    teleport((e.offsetX / e.target.clientWidth - 0.5) * SPAN, (e.offsetY / e.target.clientHeight - 0.5) * SPAN);
    toggle('citymap', false);
  };
  $('map-streets').replaceChildren(...STREETS.map((name) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: name, onclick: () => {
      teleport(me.x, me.z, name);
      toggle('citymap', false);
    },
  })));

  // ---------- гараж ----------
  const pick = (box, button) => { for (const x of box.children) x.ariaChecked = String(x === button); };
  $('garage-cars').replaceChildren(...Object.entries(CARS).map(([kind, car]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio' });
    b.append(Object.assign(document.createElement('img'), { src: `img/cars/${kind}.png`, alt: '', width: 320, height: 165 }), Object.assign(document.createElement('b'), { textContent: car.title }), Object.assign(document.createElement('small'), { textContent: `${car.about}, до ${car.top} км/ч` }));
    b.onclick = () => {
      Object.assign(choice, { kind, color: car.color });
      pick($('garage-cars'), b);
      pick($('garage-colors'), [...$('garage-colors').children].find((c) => c.dataset.color === `#${car.color.toString(16).padStart(6, '0')}`));
    };
    return b;
  }));
  $('garage-colors').replaceChildren(...COLORS.map((color, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', role: 'radio', ariaLabel: `Цвет ${i + 1}` });
    b.dataset.color = color;
    b.style.background = color;
    b.onclick = () => {
      choice.color = Number.parseInt(color.slice(1), 16);
      pick($('garage-colors'), b);
    };
    return b;
  }));
  $('garage-cars').firstChild.click();
  $('garage-go').onclick = start;
  $('garage-close').onclick = () => ($('garage').hidden = true);

  // ---------- настройки ----------
  const showSettings = () => {
    for (const box of $('setup').querySelectorAll('[data-set]')) for (const b of box.children) b.ariaChecked = String(b.dataset.value === settings[box.dataset.set]);
    $('set-size').value = settings.size;
    $('d-wheel').hidden = settings.steer !== 'wheel';
    $('d-arrows').hidden = settings.steer === 'wheel';
  };
  for (const box of $('setup').querySelectorAll('[data-set]')) for (const b of box.children) b.onclick = () => {
    const key = box.dataset.set;
    settings[key] = b.dataset.value;
    saveSettings(settings);
    showSettings();
    if (key === 'quality') {
      if (settings.quality === 'auto') level = touch ? 'mid' : 'high';
      streets.rebuild();
    }
    if (key === 'screen' && settings.screen === 'land') {
      // где телефон разрешает, поворачиваем сам экран, иначе — картинку
      document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    }
    held.clear();
    fit();
  };
  $('set-size').oninput = (e) => {
    settings.size = Number(e.target.value);
    saveSettings(settings);
    fit();
  };
  $('d-setup').onclick = () => toggle('setup');
  $('setup-close').onclick = () => toggle('setup', false);
  showSettings();

  // ---------- управление ----------
  const press = (id, on) => ($(id).ariaPressed = String(!!on));
  const turnSignal = (bit) => {
    hazard = false;
    signal = signal === bit ? 0 : bit;
    turned = 0;
    lights();
  };
  const lights = () => {
    press('d-left', !hazard && signal === LEFT);
    press('d-right', !hazard && signal === RIGHT);
    press('d-hazard', hazard);
    press('d-lights', lampsOn ?? night > 0.3);
  };
  const ACTIONS = {
    'd-left': () => turnSignal(LEFT),
    'd-right': () => turnSignal(RIGHT),
    'd-hazard': () => {
      hazard = !hazard;
      signal = 0;
      lights();
    },
    'd-lights': () => {
      lampsOn = !(lampsOn ?? night > 0.3);
      lights();
    },
    'd-horn': horn,
    'd-cam': () => view(cam + 1),
    'd-exit': exit,
    'd-sound': () => {
      sound.muted = !sound.muted;
      press('d-sound', !sound.muted);
    },
  };
  for (const [id, act] of Object.entries(ACTIONS)) $(id).onclick = act;

  for (const b of $('drive').querySelectorAll('[data-key]')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.add(b.dataset.key);
      b.classList.add('down');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => {
      held.delete(b.dataset.key);
      b.classList.remove('down');
    });
  }
  $('drive').addEventListener('contextmenu', (e) => e.preventDefault());
  // руль под палец: сколько повернули, столько и держит
  const wheel = $('d-wheel');
  const angleAt = (e) => Math.atan2(e.offsetY - wheel.clientHeight / 2, e.offsetX - wheel.clientWidth / 2);
  let grab = null;
  wheel.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    wheel.setPointerCapture(e.pointerId);
    grab = { id: e.pointerId, last: angleAt(e), sum: 0 };
    wheelTurn = 0;
  });
  wheel.addEventListener('pointermove', (e) => {
    if (grab?.id !== e.pointerId) return;
    const a = angleAt(e);
    grab.sum = Math.max(-1.9, Math.min(1.9, grab.sum + wrap(a - grab.last)));
    grab.last = a;
    wheelTurn = grab.sum / 1.9;
    wheel.firstElementChild.style.rotate = `${grab.sum}rad`;
  });
  for (const type of ['pointerup', 'pointercancel']) wheel.addEventListener(type, () => {
    grab = wheelTurn = null;
    wheel.firstElementChild.style.rotate = '';
  });

  const KEYS = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand' };
  const TAPS = { KeyC: 'd-cam', KeyH: 'd-horn', KeyM: 'd-map', KeyQ: 'd-left', KeyE: 'd-right', KeyX: 'd-hazard', KeyL: 'd-lights' };
  addEventListener('keydown', (e) => {
    if (!active) return;
    if (KEYS[e.code]) {
      held.add(KEYS[e.code]);
      e.preventDefault();
    } else if (TAPS[e.code] && !e.repeat) $(TAPS[e.code]).click();
    else if (e.code === 'Escape') toggle('setup', $('setup').hidden && $('citymap').hidden);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());

  // ---------- другие машины ----------
  const list = [];
  function showOthers(dt, blink) {
    list.length = 0;
    list.push(me);
    const seen = new Set();
    for (const p of others()) {
      const d = p.drive;
      if (!d || !CARS[d.car]) continue;
      seen.add(p.id);
      list.push(d);
      let t = drivers.get(p.id);
      if (t && (t.car.kind !== d.car || t.color !== d.color)) {
        scene.remove(t.car.root);
        t = null;
      }
      if (!t) {
        const car = makeCar(d.car, d.color, { plate: `KZ ${String(p.id).padStart(3, '0').slice(-3)} NCT` });
        const tag = label(p.name, 0.55);
        tag.position.y = 2.5;
        car.root.add(tag);
        car.root.position.set(d.x, 0, d.z);
        car.root.rotation.y = d.h;
        scene.add(car.root);
        drivers.set(p.id, (t = { car, color: d.color }));
      }
      t.p = p;
      const { root } = t.car, k = Math.min(1, dt * 9), ox = root.position.x, oz = root.position.z;
      root.position.x += (d.x - ox) * k;
      root.position.z += (d.z - oz) * k;
      const turn = wrap(d.h - root.rotation.y);
      root.rotation.y += turn * k;
      t.car.roll((root.position.x - ox) * Math.sin(d.h) + (root.position.z - oz) * Math.cos(d.h), -turn * 2);
      t.car.lights(d.l ?? 0, blink, night);
      root.visible = Math.hypot(d.x - me.x, d.z - me.z) < 700;
    }
    for (const [id, t] of drivers) if (!seen.has(id)) {
      scene.remove(t.car.root);
      drivers.delete(id);
    }

    const q = quality(), bots = settings.bots === 'on' ? traffic.update(dt, me.x, me.z, Math.min(420, q.see * 170), q.bots, list) : [];
    const alive = new Set();
    for (const bot of bots) {
      alive.add(bot.id);
      let c = cars.get(bot.id);
      if (!c) {
        const car = makeCar(bot.kind, bot.color, { plate: `KZ ${100 + (bot.order % 12) * 71} NC` });
        car.root.rotation.order = 'YXZ';
        scene.add(car.root);
        cars.set(bot.id, (c = { car, bot }));
      }
      c.bot = bot;
      const { root } = c.car, moved = c.x === undefined ? 0 : Math.hypot(bot.x - c.x, bot.z - c.z);
      [c.x, c.z] = [bot.x, bot.z];
      root.position.set(bot.x, 0, bot.z);
      c.steer = (c.steer ?? 0) * 0.9 - wrap(bot.h - root.rotation.y) * 1.5;
      root.rotation.y = bot.h;
      c.car.roll(moved, c.steer);
      const warn = bot.hazard > 0 ? LEFT | RIGHT : bot.signal;
      bot.hazard = Math.max(0, bot.hazard - dt);
      c.car.lights(warn | (night > 0.3 ? HEAD : 0) | (bot.brake || bot.v < 0.5 ? BRAKE : 0), blink, night);
    }
    for (const [id, c] of cars) if (!alive.has(id)) {
      scene.remove(c.car.root);
      cars.delete(id);
    }
  }

  // удар о машину: каждая — два круга, спереди и сзади
  function bump(t) {
    const near = [...[...cars.values()].map((c) => ({ x: c.bot.x, z: c.bot.z, h: c.bot.h, bot: c.bot })), ...[...drivers.values()].map((d) => ({ x: d.car.root.position.x, z: d.car.root.position.z, h: d.car.root.rotation.y }))];
    for (const o of near) {
      if (Math.hypot(o.x - me.x, o.z - me.z) > 6) continue;
      for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) {
        const dx = me.x + Math.sin(me.heading) * a - o.x - Math.sin(o.h) * b, dz = me.z + Math.cos(me.heading) * a - o.z - Math.cos(o.h) * b;
        const d = Math.hypot(dx, dz);
        if (d >= 1.85 || d === 0) continue;
        const nx = me.x + (dx / d) * (1.85 - d), nz = me.z + (dz / d) * (1.85 - d);
        if (!city.blocked(nx, nz)) [me.x, me.z] = [nx, nz];
        if (t - crashed > 0.6) {
          beep([70, 95], 0.18, 0.12, 'sawtooth');
          me.speed *= Math.sign(me.speed) * a > 0 ? -0.2 : 0.7;
          crashed = t;
        }
        if (o.bot) o.bot.hazard = 6;
      }
    }
  }

  function weather(t) {
    if (t - clockAt < 4) return;
    clockAt = t;
    const date = now(), day = daylight(date), [h, m] = astanaClock(date).split(':').map(Number);
    night = 1 - day;
    sky.set(day, h + m / 60, Math.round(quality().see));
    streets.setNight(night);
    headlights.intensity = 0;
    lights();
  }

  let chase = null;
  const target = new THREE.Vector3();
  function frame(dt, t) {
    tune(dt);
    weather(t);
    const q = quality();
    const steer = wheelTurn ?? (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    const input = { gas: held.has('gas') ? 1 : 0, brake: held.has('brake') ? 1 : 0, steer, hand: held.has('hand') ? 1 : 0 };
    const before = { x: me.x, z: me.z, speed: me.speed, heading: me.heading };
    const road = city.roadAt(me.x, me.z), offroad = road.gap > 0.3;
    // мелкие шаги: на слабом телефоне машина едет так же, как на быстром
    for (let left = dt; left > 1e-4; left -= 1 / 60) step(me, input, Math.min(left, 1 / 60), { offroad: road.gap > 2.5 });
    const sin = Math.sin(me.heading), cos = Math.cos(me.heading), fitted = FIT[me.kind];
    // удар о дом: нос или корма внутри стен
    if ([fitted.nose, fitted.tail].some((l) => city.blocked(me.x + sin * l, me.z + cos * l))) {
      Object.assign(me, { x: before.x, z: before.z, heading: before.heading, course: before.heading, slip: 0 });
      if (Math.abs(me.speed) > 3) beep([60, 85], 0.22, 0.14, 'sawtooth');
      me.speed *= -0.25;
    }
    bump(t);

    // поворотник гаснет сам, когда поворот закончен
    turned += wrap(me.heading - before.heading);
    if (signal && Math.abs(turned) > 0.6 && Math.abs(me.steer) < 0.15) {
      signal = 0;
      lights();
    }
    const blink = t % 0.8 < 0.42;
    if ((signal || hazard) && blink !== ticking) beep([blink ? 1500 : 1100], 0.02, 0.025);
    ticking = blink;
    const lit = lampsOn ?? night > 0.3;
    const braking = me.gear > 0 ? input.brake && me.speed > 0.3 : input.gas && me.speed < -0.3;
    const mask = (hazard ? LEFT | RIGHT : signal) | (lit ? HEAD : 0) | (braking || input.hand ? BRAKE : 0) | (me.gear < 0 ? BACK : 0);

    rig.root.position.set(me.x, 0, me.z);
    rig.root.rotation.y = me.heading;
    // кузов клюёт носом при торможении и кренится в повороте
    const accel = (me.speed - before.speed) / Math.max(dt, 0.001);
    lastAccel += (Math.max(-13, Math.min(9, accel)) - lastAccel) * Math.min(1, dt * 6);
    rig.body.rotation.x = -lastAccel * 0.0035;
    rig.body.rotation.z = -me.steer * Math.min(1, Math.abs(me.speed) / 18) * 0.035;
    rig.roll(me.speed * dt, me.steer);
    rig.lights(mask, blink, night);
    headlights.intensity = lit ? 30 + night * 90 : 0;
    wheelView.rotation.z = me.steer * 2.2;
    streets.update(me.x, me.z, Math.round(q.see), q.rich);
    showOthers(dt, blink);

    camera.fov = (camera.aspect < 1 ? 78 : 58) + Math.min(12, Math.abs(me.speed) * 0.22);
    if (cam === 0 || cam === 3) {
      const back = cam === 3 ? 13 : camera.aspect < 1 ? 7.6 : 6.6, up = cam === 3 ? 9 : 2.5;
      chase = chase === null ? me.heading : chase + wrap(me.heading - chase) * Math.min(1, dt * 4.5);
      camera.position.set(me.x - Math.sin(chase) * back, up, me.z - Math.cos(chase) * back);
      camera.lookAt(target.set(me.x + sin * 4, camera.aspect < 1 ? 0 : -0.4, me.z + cos * 4));
    } else {
      const [ex, ey, ez] = cam === 1 ? fitted.eye : [0, 1.15, fitted.nose - 1.1];
      camera.position.set(me.x + ex * cos + ez * sin, ey, me.z - ex * sin + ez * cos);
      camera.lookAt(target.set(me.x + ex * cos + sin * 30, ey - (cam === 1 ? 4.2 : 1.8), me.z - ex * sin + cos * 30));
      if (cam === 1) camera.fov = camera.aspect < 1 ? 86 : 66;
    }
    camera.updateProjectionMatrix();
    sky.follow(me.x, me.z, t);
    const rear = [-1, 1].map((s) => ({ x: me.x + cos * s * fitted.x + sin * fitted.rear, z: me.z - sin * s * fitted.x + cos * fitted.rear }));
    fx.update(dt, camera.position, rear, { speed: me.speed, heading: me.heading, offroad, sliding: Math.abs(me.slip) > 0.12 && Math.abs(me.speed) > 5 });

    if (sound) {
      const at = sound.ctx.currentTime;
      for (const { osc, mul } of sound.tones) osc.frequency.setTargetAtTime((me.rpm / 34) * mul, at, 0.05);
      sound.filter.frequency.setTargetAtTime(300 + me.rpm / 8, at, 0.05);
      sound.gain.gain.value = sound.muted ? 0 : 0.03 + input.gas * 0.035;
    }
    if (t - checked > 0.2) {
      checked = t;
      const name = road.name || 'Двор';
      if (name !== street) $('d-street').textContent = street = name;
      $('d-online').textContent = drivers.size ? `${drivers.size + 1} онлайн` : 'онлайн';
      drawMap($('minimap'), me.x, me.z, 420, me.heading - Math.PI);
      const g = $('minimap').getContext('2d'), c = $('minimap').width / 2;
      g.fillStyle = '#ff2f7a';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(c, c - 12);
      g.lineTo(c + 8, c + 9);
      g.lineTo(c, c + 4);
      g.lineTo(c - 8, c + 9);
      g.closePath();
      g.fill();
      g.stroke();
    }
    dash(me, CARS[me.kind]);
    if (cam === 1) gauges.needsUpdate = true;
    if (t - sent > 0.1) {
      sent = t;
      send({ t: 'drive', x: me.x, z: me.z, h: me.heading, car: me.kind, color: choice.color, l: mask });
    }
    renderer.render(scene, camera);
  }

  return {
    get active() { return active; },
    get state() { return { me, level, night, bots: cars.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
    open: () => ($('garage').hidden = false),
    teleport,
    frame,
  };
}

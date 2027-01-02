import { startLang } from './lang.js';
import { MENU, tg } from './money.js';
import * as THREE from 'three';
import './grade.js';
import { buildWorld, colliders, indoorAt, benches, HALL, SPOTS, onRink, CINEMA, floorAt, ceilingAt, poolTable, CLUB, serve } from './world.js';
import { createGames } from './games/ui.js';
import { SPOTS as TABLES, tableNear } from './games/spots.js';
import { createVoice } from './voice.js';
import { createTalkie } from './talkie.js';
import { createVitals } from './vitals.js';
import { createPhone } from './phone/index.js';
import { createDaily } from './daily.js';
import { createFeed } from './feed.js';
import { chipName, guess, loadSettings } from './drive/settings.js';
import { createGait } from './drive/pace.js';
import { createDrive } from './drive/index.js';
import { autoFull } from './screen.js';
import { createDrunk } from './drunk.js';
import { createTownNight } from './townnight.js';
import { createHalls } from './halls/index.js';
import { createHeist } from './halls/heist.js';
import { serves } from './halls/plan.js';
import { VENUES, inRoom } from './drive/venues.js';
import { createHill } from './koktobe/index.js';
import { HILL, X0 } from './koktobe/plan.js';
import { ROOM as METRO, createMetro } from './metro/index.js';
import { createTau } from './tau/index.js';
import { GATE } from './tau/plan.js';
import { createFlat } from './flat/index.js';
import { createCollege } from './college/index.js';
import { createEventbar } from './places/eventbar.js';
import { inBar } from './places/eventbar-plan.js';
import { COLLEGE, FROM as CAMPUS, HIGH } from './college/plan.js';
import { WEST } from './flat/rules.js';
import { loadProps, loadFood } from './props.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { openMedia, closeMedia, watching } from './media.js';
import { astanaClock, daylight, now as astanaNow } from './astana.js';
import { account, keepUp, onLeave, stopped } from './account.js';
import { openReader, closeReader, reading } from './reader.js';
import { TOWN, TOWNS, arrived, cameBy, moveTo } from './drive/towns.js';
import { makeAvatar, animate, loadModels, addOwned, perform, OPTIONS } from './avatar.js';
import { createDances, danceOf } from './dances.js';
import { cleanLook } from './wardrobe.js';

const $ = (id) => document.getElementById(id);
const keys = new Set();
const stick = { id: null, x: 0, y: 0 };
let drag = null, calm = 1; // calm — насколько медленнее крутится взгляд (в бинокль)
const canvas = $('c');
startLang();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
// слабый телефон узнаём по чипу и памяти сразу, не дожидаясь первых рывков
const frail = matchMedia('(pointer: coarse)').matches ? { tiny: 1, low: 1.25 }[guess(true, navigator, chipName(renderer.getContext()))] : 0;
const coarse = matchMedia('(pointer: coarse)').matches, gait = createGait(coarse);
gait.half = loadSettings().rate === '30';
renderer.setPixelRatio(Math.min(devicePixelRatio, frail || (coarse ? 1.75 : 2)));
renderer.debug.checkShaderErrors = false; // проверка заставляет процессор ждать видеокарту при каждом новом материале
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 1600);
// мягкие отражения на золоте, стекле и лаке
await loadProps(new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture);
const world = buildWorld(scene);
if (frail) world.frail();
const townNight = createTownNight(scene, renderer, { indoors: indoorAt, light: world.flash });
renderer.shadowMap.enabled = frail !== 1;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

let tamada, preview;

const resize = () => {
  if (document.body.classList.contains('driving') || document.body.classList.contains('at-tau')) return; // у езды и у гор свой размер экрана
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 75 : 62;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

// --- вход и выбор персонажа ---
const look = { g: 0, outfit: 0, hair: 0, hairColor: 0, skin: 1, color: 0x3aa6ff, hat: 0, glass: 0, watch: 0 };
try {
  const mine = Number(localStorage.getItem('nightcit-wear')) || 0;
  addOwned(mine);
  Object.assign(look, cleanLook(JSON.parse(localStorage.getItem('nightcit-look')) ?? look, mine));
} catch { /* память закрыта: обычный образ */ }
const keepLook = () => { try { localStorage.setItem('nightcit-look', JSON.stringify(look)); } catch { /* память закрыта */ } };

const PREVIEW = new THREE.Vector3(0, 400, 16); // выше города: студия, где нет ничего, кроме человека
const lamp = new THREE.PointLight(0xfff0dd, 14, 9);
lamp.position.set(1.6, 402.6, 18.4);
const podium = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48).rotateX(-Math.PI / 2).translate(0, 400, 16), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: spot() }));
function spot() { // мягкое пятно света под ногами
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  for (const [at, a] of [[0, 0.5], [0.16, 0.3], [0.6, 0.1], [1, 0]]) fade.addColorStop(at, at < 0.1 ? `rgba(0,0,0,${a})` : `rgba(190,196,206,${a})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
scene.add(podium);
scene.add(lamp);

function showPreview() {
  if (preview) scene.remove(preview.root);
  preview = makeAvatar('', look);
  preview.root.position.copy(PREVIEW);
  scene.add(preview.root);
}

// названия причёсок зависят от того, кто выбран
function nameHair() {
  const { values, female, title } = OPTIONS.find((o) => o.key === 'hair');
  $('options').querySelector(`[aria-label="${title}"]`).querySelectorAll('button').forEach((b, i) => {
    b.textContent = b.ariaLabel = look.g ? female[i] : values[i].text;
  });
}

function buildOptions() {
  for (const { key, title, values } of OPTIONS) {
    const row = document.createElement('div');
    row.className = 'row';
    row.role = 'radiogroup';
    row.ariaLabel = title;
    const caption = document.createElement('span');
    caption.textContent = title;
    row.append(caption);
    values.forEach(({ value, text, swatch }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'radio';
      b.ariaLabel = text;
      b.ariaChecked = String(look[key] === value);
      if (swatch === undefined) b.textContent = text;
      else {
        b.className = 'dot';
        b.style.background = '#' + swatch.toString(16).padStart(6, '0');
      }
      b.onclick = () => {
        look[key] = value;
        row.querySelectorAll('button').forEach((x) => (x.ariaChecked = String(x === b)));
        if (key === 'g') nameHair();
        keepLook();
        showPreview();
      };
      row.append(b);
    });
    $('options').append(row);
    const tab = Object.assign(document.createElement('button'), { type: 'button', role: 'tab', textContent: TABS[key] ?? title, onclick: () => openTab(tab, row) });
    $('option-tabs').append(tab);
  }
  $('option-tabs').firstElementChild.click();
}
const TABS = { g: 'Кто', hat: 'Убор', color: 'Цвет одежды' };
function openTab(tab, row) { // на экране одна строка выбора, а не все сразу
  for (const b of $('option-tabs').children) b.ariaSelected = String(b === tab);
  for (const r of $('options').children) r.hidden = r !== row;
  tab.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// город выбирают до входа; имя, которое уже ввели, не теряется
try { $('name').value ||= sessionStorage.getItem('nightcit-name') ?? ''; } catch { /* память закрыта */ }
$('towns').append(...Object.entries(TOWNS).filter(([id, t]) => !t.abroad || id === TOWN).map(([id, { title }]) => Object.assign(document.createElement('button'), {
  type: 'button', role: 'radio', textContent: title, ariaChecked: String(id === TOWN), onclick: () => { keepName(); moveTo(id, false); },
})));
function keepName() {
  try { sessionStorage.setItem('nightcit-name', $('name').value); } catch { /* память закрыта */ }
}

loadModels().then(() => {
  buildOptions();
  nameHair();
  showPreview();
  tamada = makeAvatar('Тамада', { g: 0, outfit: 2, hair: 0, hairColor: 0, skin: 1, color: 0x9c2436, hat: true });
  tamada.root.position.set(HALL.x, 0.5, HALL.z - HALL.d / 2 + 2);
  scene.add(tamada.root);
  $('enter').disabled = false;
  $('enter').textContent = 'Войти в город';
  if (arrived()) $('start').requestSubmit(); // приехали из другого города
}).catch(() => ($('enter').textContent = 'Не загрузилось. Обновите страницу.'));

// приехали: экран прибытия держится, пока открывается город
const came = cameBy();
if (came) {
  $('flight').dataset.leg = came === 'up' ? 'down' : came;
  $('flight-where').textContent = TOWNS[TOWN].title;
  $('flight-text').textContent = { rail: 'Подъезжаем к вокзалу…', road: 'Уже виден город…' }[came] ?? 'Идём на посадку…';
  $('flight').hidden = false;
  setTimeout(landed, 60_000);
}
function landed() {
  if (!$('flight').hidden) setTimeout(() => ($('flight').hidden = true), 1500);
}

let ws, me, avatar;
const others = new Map();
const self = { x: 0, z: 8, y: 0, ry: Math.PI, sit: false };
let yaw = 0, pitch = 0.35, first = false, toiOn = false;

const send = (msg) => ws?.readyState === 1 && ws.send(JSON.stringify(msg));

let noteTimer;
function note(text, ms = 3000) {
  $('note').textContent = text;
  $('note').hidden = false;
  clearTimeout(noteTimer);
  if (ms) noteTimer = setTimeout(() => ($('note').hidden = true), ms);
}

function log(name, text) {
  const line = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = name + ': ';
  line.append(b, text);
  $('log').append(line);
  while ($('log').children.length > 5) $('log').firstChild.remove();
  setTimeout(() => line.remove(), 12000);
}

function addOther(p) {
  const a = makeAvatar(p.name, p.look);
  a.root.position.set(p.x, p.y ?? 0, p.z);
  scene.add(a.root);
  others.set(p.id, { a, p });
}

const particles = [];
const bit = new THREE.BoxGeometry(0.14, 0.14, 0.05);
const bitMats = [0xffc54d, 0xffffff, 0xff5c7a, 0x4ad7ff].map((c) => new THREE.MeshBasicMaterial({ color: c }));
function shashu(x, z) {
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(bit, bitMats[i % bitMats.length]);
    m.position.set(x, 2.4, z);
    scene.add(m);
    particles.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6) });
  }
}

// искры и брызги: цвет один, частиц немного
const burstMats = new Map();
function burst(x, y, z, color, n = 10) {
  if (!burstMats.has(color)) burstMats.set(color, new THREE.MeshBasicMaterial({ color }));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(chip, burstMats.get(color));
    m.position.set(x, y, z);
    scene.add(m);
    particles.push({ m, floor: y - 3, v: new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4) });
  }
}

// Коньки: ледяная крошка из-под лезвий и тающие следы на льду
const spray = [], tracks = [];
const chip = new THREE.OctahedronGeometry(0.04);
const chipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const trackGeo = new THREE.PlaneGeometry(0.05, 0.55).rotateX(-Math.PI / 2);
function skateFx(a, speedNow, ry, dt) {
  const p = a.root.position, fx = Math.sin(ry), fz = Math.cos(ry);
  if ((a.trackClock = (a.trackClock ?? 0) + dt) > 0.06) {
    a.trackClock = 0;
    for (const side of [-0.17, 0.17]) {
      const m = new THREE.Mesh(trackGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }));
      m.position.set(p.x + fz * side, 0.085, p.z - fx * side);
      m.rotation.y = ry + side;
      scene.add(m);
      tracks.push(m);
    }
  }
  for (let i = 0; i < Math.min(5, Math.round(speedNow * dt * 14)); i++) {
    const m = new THREE.Mesh(chip, chipMat);
    m.position.set(p.x - fx * 0.3 + (Math.random() - 0.5) * 0.4, 0.12, p.z - fz * 0.3 + (Math.random() - 0.5) * 0.4);
    scene.add(m);
    spray.push({ m, life: 0.55, v: new THREE.Vector3(-fx * (1 + Math.random() * 2) + (Math.random() - 0.5) * 2, 1 + Math.random() * 1.8, -fz * (1 + Math.random() * 2) + (Math.random() - 0.5) * 2) });
  }
}
function fadeFx(dt) {
  for (let i = spray.length - 1; i >= 0; i--) {
    const c = spray[i];
    c.v.y -= 9 * dt;
    c.m.position.addScaledVector(c.v, dt);
    if ((c.life -= dt) < 0) {
      scene.remove(c.m);
      spray.splice(i, 1);
    }
  }
  for (let i = tracks.length - 1; i >= 0; i--) {
    const m = tracks[i];
    if ((m.material.opacity -= dt * 0.22) <= 0) {
      scene.remove(m);
      m.material.dispose();
      tracks.splice(i, 1);
    }
  }
}

const now = () => performance.now() / 1000;

// Тамада говорит вслух голосом телефона; казахский, если он там есть
function say(text) {
  if (!window.speechSynthesis || !inHall(self)) return;
  const voices = speechSynthesis.getVoices();
  const speech = new SpeechSynthesisUtterance(text);
  speech.voice = ['kk', 'ru', 'tr'].map((l) => voices.find((v) => v.lang.toLowerCase().startsWith(l))).find(Boolean) ?? null;
  speech.lang = speech.voice?.lang ?? 'ru-RU';
  speech.rate = 0.95;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}
const avatarOf = (id) => (id === me?.id ? avatar : others.get(id)?.a);

const handlers = {
  welcome(m) {
    if (account.mine && !account.guest && !m.account) { // вход больше не действует: не подсовываем кошелёк гостя
      over = true;
      ws.close();
      return stopped('expired');
    }
    const back = !!avatar; // связь прерывалась: остаёмся там, где стояли
    me = m.me;
    if (me.town && me.town !== TOWN) return void moveTo(me.town); // сервер не пустил: визы нет
    landed();
    if (m.now) serverAhead = m.now - Date.now();
    drive.weather(m.weather);
    for (const one of m.wrecks ?? []) drive.wrecked(one);
    if (back) {
      scene.remove(avatar.root);
      for (const { a } of others.values()) scene.remove(a.root);
      others.clear();
      if (tau.active) tau.hello();
      else if (!drive.active) send({ t: 'move', ...self });
    } else Object.assign(self, { x: me.x, z: me.z, ry: me.ry });
    scene.remove(preview.root, lamp, podium);
    camera.far = 1600;
    camera.updateProjectionMatrix();
    camera.clearViewOffset();
    avatar = makeAvatar(me.name, me.look);
    scene.add(avatar.root);
    m.players.filter((p) => p.id !== me.id).forEach(addOther);
    toiOn = m.toi;
    if (back) return void ($('coins').textContent = `${tg(me.coins)}`);
    $('start').hidden = true;
    daily.begin();
    $('coins').textContent = `${tg(me.coins)}`;
    // игра начинается с выбора машины, дальше улицы Алматы
    document.body.classList.add('picking');
    drive.open();
  },
  feed(m) { feed.update(m); },
  order(m) {
    const onArrive = m.id === me?.id ? (take) => {
      glass = { item: m.item, take };
      $('sip').hidden = false;
      $('sip').textContent = MENU[m.item].fed ? 'Поесть' : 'Выпить';
      note('Ваш заказ принесли');
    } : null;
    if (halls.open) halls.order({ at: new THREE.Vector3(m.x, m.y, m.z), item: m.item, onArrive });
    else if (inBar(m.x, m.z)) eventbar.order({ at: new THREE.Vector3(m.x, m.y, m.z), item: m.item, onArrive });
    else serve(m.x, m.y, m.z, m.item, onArrive);
  },
  posted() {
    note('📸 Момент в ленте!');
    daily.did('moment');
  },
  state(m) {
    for (const p of m.players) {
      if (p.id === me?.id) continue;
      if (!others.has(p.id)) addOther(p);
      others.get(p.id).p = p;
      others.get(p.id).a.root.visible = seen(p);
    }
    $('online').textContent = `${m.players.length} онлайн`;
  },
  left(m) {
    const o = others.get(m.id);
    if (o) scene.remove(o.a.root);
    others.delete(m.id);
  },
  chat(m) { if (talkie.heard(m)) log(m.name, m.text); },
  shop(m) { vitals.answer(m); },
  coins(m) {
    Object.assign(me, { coins: m.coins, plate: m.plate, cars: m.cars, debt: m.debt, biz: m.biz, fed: m.fed, kits: m.kits ?? 0, path: m.path });
    $('coins').textContent = `${tg(m.coins)}`;
    if (m.wallet) try { localStorage.setItem('nightcit-wallet', m.wallet); } catch {}
    try { localStorage.setItem('nightcit-wear', m.wear ?? 0); } catch { /* память закрыта */ }
    drive.owned(m.owned);
    drive.money(m.coins, m.plate);
    drive.grown();
    phone.coins(m);
  },
  // переоделись: сами или кто-то рядом
  wear(m) {
    if (m.error) return note(m.error, 4000);
    me.look = m.look;
    Object.assign(look, m.look);
    keepLook();
    const old = avatar.root, on = old.parent;
    avatar = makeAvatar(me.name, me.look);
    avatar.root.position.copy(old.position);
    avatar.root.rotation.copy(old.rotation);
    if (on) on.remove(old), on.add(avatar.root);
    drive.dressed();
    phone.dressed(m);
  },
  look(m) {
    const o = others.get(m.id);
    if (!o) return;
    o.p.look = m.look;
    scene.remove(o.a.root);
    addOther(o.p);
    others.get(m.id).a.root.visible = seen(o.p);
    drive.dressed(m.id);
    tau.dressed(m.id);
  },
  weather(m) { drive.weather(m.now); },
  wreck(m) { drive.wrecked(m); },
  dents(m) { drive.dented(m.id, m.list); },
  drift(m) { drive.paid(m.tenge); },
  plate(m) { drive.plated(m); },
  fine(m) { drive.fined(m); },
  clean(m) { drive.cleaned(m); },
  heist(m) {
    if (m.do === 'safe' || m.do === 'drop') return drive.looted(m);
    heist.answer(m);
  },
  job(m) { drive.job(m); },
  doner(m) { drive.doner(m); },
  tune(m) { drive.tuned(m); },
  trade(m) { drive.traded(m); },
  salute(m) {
    drive.saluted();
    note(`${m.name} дарит городу салют`, 6000);
  },
  rank(m) { const o = others.get(m.id); if (o?.p) o.p.rank = m.rank; },
  rope(m) { drive.rope(m); },
  service(m) { drive.serviced(m); },
  race(m) { drive.race(m); },
  slope(m) { tau.answer(m); },
  homes(m) {
    drive.homes(m.list);
    flat.refresh(m.list);
  },
  flat(m) {
    drive.flat(m);
    flat.answer(m);
    if (m.do === 'out' || (m.do === 'in' && !m.ok)) {
      if (flat.open) leave(true);
      note(m.do === 'out' ? 'Хозяин закрыл дверь' : 'Дверь закрыта, хозяин никого не ждёт', 4000);
    } else if (m.do === 'called') note(m.n ? 'Позвали всех, кто в городе. Дверь открыта' : 'В городе пока никого. Дверь открыта: зайдут, когда появятся', 4500);
    else if (m.do === 'call' && !drive.active) log(m.name, 'зовёт в гости. Адрес в «Делах», в разделе «Квартира»');
  },
  note(m) { note(m.text); },
  phone(m) { phone.answer(m); },
  market(m) { phone.market(m); },
  dance(m) {
    const a = avatarOf(m.id);
    if (a) perform(a, danceOf(m.k));
    drive.dance(m.id, danceOf(m.k));
  },
  shashu(m) { const a = avatarOf(m.id); if (a) shashu(a.root.position.x, a.root.position.z); },
  toi(m) {
    toiOn = m.on;
    if (!m.on) setTimeout(() => !toiOn && ($('tamada').hidden = true), 4000);
  },
  rtc(m) { voice.handle(m); },
  table(m) { games.update(m); },
  tamada(m) {
    say(m.text);
    $('tamada').textContent = '🎤 ' + m.text;
    $('tamada').hidden = false;
    if (m.action === 'dance') {
      if (tamada) tamada.danceUntil = now() + 9;
      for (const a of [avatar, ...[...others.values()].map((o) => o.a)])
        if (a && inHall(a.root.position)) a.danceUntil = now() + 9;
    }
    if (m.action === 'shashu') shashu(HALL.x, HALL.z);
  },
};

// связь: если сервер уснул или сеть моргнула, подключаемся снова сами
let tries = 0, again = 0, over = false;
function connect() {
  clearTimeout(again);
  if (over || (ws && ws.readyState < 2)) return;
  const line = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
  const stuck = setTimeout(() => line.readyState === 0 && line.close(), 70000);
  line.onopen = () => {
    clearTimeout(stuck);
    let saved = null;
    try { saved = localStorage.getItem('nightcit-wallet'); } catch {}
    send({ t: 'join', name: $('name').value, look, wallet: saved, guest: account.guest, town: TOWN });
    if (tries) note('Снова на связи');
    tries = 0;
  };
  line.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    handlers[m.t]?.(m);
  };
  line.onclose = (ev) => {
    clearTimeout(stuck);
    if (line !== ws) return;
    if (over) return;
    const why = { 4001: 'elsewhere', 4003: 'removed', 4004: 'expired', 4002: !avatar && 'broken' }[ev.code];
    if (why) {
      over = true;
      return stopped(why, why === 'broken' ? () => { over = false; connect(); } : null);
    }
    if (ev.code === 1013) return note('Сейчас играют 40 человек, мест нет. Зайдите чуть позже.', 0);
    note(avatar ? 'Связь прервалась, подключаемся снова…' : 'Сервер просыпается, подождите до минуты…', 0);
    again = setTimeout(connect, Math.min(15000, 1000 * 2 ** tries++));
  };
}
// телефон разблокировали или вернулся интернет: не ждём паузу
const wake = () => avatar && !document.hidden && connect();
addEventListener('online', wake);
document.addEventListener('visibilitychange', wake);
setInterval(() => avatar && keepUp(send), 15000);
document.addEventListener('visibilitychange', () => document.hidden && avatar && keepUp(send));
onLeave(() => {
  keepUp(send);
  over = true;
  ws?.close();
});
setInterval(() => !document.hidden && send({ t: 'here' }), 4 * 60000); // пока игра открыта, сервер не засыпает

$('start').onsubmit = (e) => {
  e.preventDefault();
  if ($('enter').disabled) return;
  keepName();
  autoFull(true);
  connect();
};

// --- управление ---
const inHall = (p) => Math.abs(p.x - HALL.x) <= HALL.w / 2 && Math.abs(p.z - HALL.z) <= HALL.d / 2;
const seatDistance = (b) => Math.hypot(b.x - self.x, b.z - self.z);
const nearBench = () => (flat.open ? flat.seats : metro.open ? metro.seats : college.open ? college.seats : halls.open ? halls.seats : benches).filter((b) => seatDistance(b) < 2.2 && Math.abs((b.y ?? self.y) - self.y) < 1.5).sort((a, b) => seatDistance(a) - seatDistance(b))[0];
const toggleView = () => (first = !first);
let satFrom = null;
let viewBefore = null; // каким был вид до кинокресла
const standUp = () => {
  if (!self.sit) return;
  Object.assign(self, satFrom, { sit: false });
  if (viewBefore !== null) {
    first = viewBefore;
    viewBefore = null;
    pitch = 0.35;
  }
};
const toggleSit = () => {
  if (self.sit) return standUp();
  const b = nearBench();
  if (!b) return;
  satFrom = { x: self.x, z: self.z, y: self.y };
  Object.assign(self, { x: b.x, z: b.z, y: b.y ?? floorUnder(b.x, b.z, self.y), ry: b.ry, sit: true });
  if (inCinema()) {
    viewBefore = first;
    first = true;
    yaw = Math.PI / 2;
    pitch = -0.14;
  }
};

const nearBook = () => (flat.near() === 'corner' && flat.corner === 1) || SPOTS.some((s) => Math.hypot(s.x - self.x, s.z - self.z) < 2.6);
const openBook = () => {
  keys.clear();
  daily.did('read');
  openReader();
};
const nearTv = () => flat.near() === 'tv', nearPiano = () => flat.near() === 'corner' && flat.corner === 3;
const inCinema = () => Math.abs(self.x - CINEMA.x) < CINEMA.w / 2 && Math.abs(self.z - CINEMA.z) < CINEMA.d / 2;
const watch = () => {
  keys.clear();
  daily.did('cinema');
  openMedia('films');
};
$('watch').onclick = watch;
$('music').onclick = () => openMedia('music');
$('view').onclick = toggleView;
$('read').onclick = openBook;
$('sit').onclick = toggleSit;
const games = createGames({ send, table3d: poolTable });
// камера смотрит на бильярдный стол сверху; на высоком экране стол встаёт вдоль
function poolCamera() {
  const tall = camera.aspect < 1, spot = TABLES.pool;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const [wide, high] = tall ? [2, 3.5] : [3.6, 1.95];
  const height = Math.max(wide / 2 / (half * camera.aspect), high / 2 / (half * (tall ? 0.6 : 0.62)));
  // стол чуть выше середины экрана: внизу кнопки
  const shift = 2 * half * height * (tall ? 0.05 : 0.07);
  camera.up.set(tall ? 1 : 0, 0, tall ? 0 : -1);
  const x = spot.x - (tall ? shift : 0), z = spot.z + (tall ? 0 : shift);
  camera.position.set(x - (tall ? height * 0.16 : 0), poolTable.height + height, z + (tall ? 0 : height * 0.16));
  camera.lookAt(x, poolTable.height, z);
}
const ray = new THREE.Raycaster(), cloth = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.04), hit = new THREE.Vector3();
function aimAt(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  if (ray.ray.intersectPlane(cloth, hit)) games.aim(...poolTable.fromWorld(hit));
}
const play = () => {
  const key = tableNear(self);
  if (!key) return;
  keys.clear();
  daily.did('game');
  games.open(key);
};
$('play').onclick = play;
const voice = createVoice({ send, note, onChange: (on) => ($('mic').textContent = on ? 'Выключить микрофон' : 'Микрофон') });
$('mic').onclick = () => (phone.talking ? note('Сначала закончите разговор по телефону') : voice.on() ? voice.stop() : voice.start(me.id, [...others.values()].filter((o) => inHall(o.p)).map((o) => o.p.id)));
const dances = createDances((k) => {
  send({ t: 'dance', k });
  daily.did('dance');
});
$('dance').onclick = $('d-dance').onclick = () => dances.toggle();
for (const id of ['toi', 'gift', 'shashu']) $(id).onclick = () => {
  send({ t: id });
  if (id === 'shashu') daily.did(id);
};

// --- задания дня и лента моментов ---
let serverAhead = 0; // на сколько часы сервера впереди наших: по ним едут машины-боты
const daily = createDaily(note);
const drive = createDrive({
  renderer, gait, idle: world.rest, send, note, id: () => me?.id,
  onNear: (venue) => (venue.hall ? { load: () => halls.load(venue.hall) } : venue.id === GATE.id ? tau : venue.id === HILL.id ? hill : venue.id === COLLEGE.id ? college : venue.id === 'eventbar' ? eventbar : venue.door ? flat : venue.metro !== undefined ? metro : null)?.load().catch(() => {}),
  onEnter: async (venue) => {
    clockShown = 0;
    if (venue.id === GATE.id) {
      try {
        await tau.enter();
      } catch (e) {
        console.error(e);
        note('Дорогу в горы замело, проверьте интернет');
        return drive.back();
      }
      inside = venue;
      $('hud').hidden = false;
      return;
    }
    if (venue.id === HILL.id) {
      try {
        await hill.enter();
      } catch {
        note('Канатка не отвечает, проверьте интернет');
        return drive.back();
      }
      inside = venue;
      $('hud').hidden = false;
      return send({ t: 'move', ...self });
    }
    if (venue.metro !== undefined) {
      $('metro-load').hidden = false;
      $('metro-where').textContent = venue.title;
      try {
        await metro.enter(venue.metro);
      } catch (e) {
        console.error(e);
        note('Эскалатор не отвечает, проверьте интернет');
        return drive.back();
      } finally {
        $('metro-load').hidden = true;
      }
      send({ t: 'metro', i: venue.metro });
      inside = { id: 'metro', room: METRO };
      yaw = Math.PI;
      pitch = 0.1;
      $('hud').hidden = false;
      return send({ t: 'move', ...self });
    }
    if (venue.flat) {
      $('flat-load').hidden = false;
      $('flat-where').textContent = venue.title;
      try {
        await flat.enter(venue.flat);
      } catch {
        note('Лифт не отвечает, проверьте интернет');
        return drive.back();
      } finally {
        $('flat-load').hidden = true;
      }
      send({ t: 'flat', do: 'in', of: venue.flat.of });
    }
    if (venue.hall) {
      $('flat-load').hidden = false;
      $('flat-where').textContent = venue.title;
      try {
        await halls.enter(venue.hall);
      } catch (e) {
        console.error(e);
        note('Дверь не открылась, проверьте интернет');
        return drive.back();
      } finally {
        $('flat-load').hidden = true;
      }
    }
    if (venue.id === COLLEGE.id || venue.id === 'eventbar') {
      try {
        await (venue.id === 'eventbar' ? eventbar : college).enter();
      } catch (e) {
        console.error(e);
        note('Дверь не открылась, проверьте интернет');
        return drive.back();
      }
    }
    inside = venue;
    [self.x, self.z] = venue.at;
    self.y = floorAt(self.x, self.z, 0);
    yaw = venue.yaw;
    self.ry = venue.yaw + Math.PI;
    pitch = 0.1;
    $('hud').hidden = false;
    send({ t: 'move', ...self }); // друзья сразу видят, что гость внутри
    note(`${venue.title}: ${venue.about}`, 4000);
  },
  others: () => [...others.values()].map((o) => o.p),
  clock: () => Date.now() + serverAhead,
  who: () => me,
});
const hill = createHill({
  scene, camera, renderer, note, self, keys, stick, sparks: burst, avatar: () => avatar, world, did: (id) => daily.did(id), exit: () => leave(), refit: resize,
  view: { get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get first() { return first; }, get dragging() { return !!drag; }, set calm(v) { calm = v; } },
});
const flat = createFlat({ scene, camera, world, self, send, note, wallet: () => me.coins, refit: resize });
const tau = createTau({
  renderer, send, note, keys, stick, me: () => me, others: () => [...others.values()].map((o) => o.p), day: () => world.setTime(astanaNow())[0], muted: () => drive.muted, exit: () => leave(), did: (id) => daily.did(id),
  view: { get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get first() { return first; }, get dragging() { return !!drag; } },
});
const metro = createMetro({ scene, world, self, send, note, time: () => (Date.now() + serverAhead) / 1000 - 1.75e9, muted: () => drive.muted, few: () => frail, exit: () => leave() });
const college = createCollege({ scene, world, self, note, weak: () => frail });
const eventbar = createEventbar({ scene, world, weak: () => frail, day: () => daylight(astanaNow()) });
const halls = createHalls({
  scene, world, self, note, weak: () => frail, day: () => daylight(astanaNow()), heist: () => heist, bank: ({ kind, title }) => phone.open(kind === 'freedom' ? 'fridom' : 'kaspi', title === 'Банкомат' || title === 'Биржа' ? undefined : 'card'),
  others: () => [...others.values()].filter((o) => o.a.root.visible).map((o) => o.p),
});
// видно ли другого игрока: он в том же месте, а в метро — на той же станции
const seen = (p) => !p.drive && (metro.open ? metro.apart(p.at) !== null : p.at === flat.of);
$('flat-piano').onclick = () => flat.piano();
const drunk = createDrunk(canvas, note);
let glass = null; // напиток, который принесли
$('sip').onclick = () => {
  if (MENU[glass.item].fed) note(`Вкусно! Сытость ещё ${Math.max(1, Math.round((me.fed - Date.now()) / 60000))} мин: заказы на 10% дороже`, 4500);
  if (MENU[glass.item].fed) vitals.ate(MENU[glass.item].fed);
  drunk.drink(glass.item);
  glass.take();
  glass = null;
  $('sip').hidden = true;
};
$('adult').onchange = () => {
  for (const b of $('menu').querySelectorAll('[data-adult]')) b.disabled = !$('adult').checked;
};
$('adult').onchange();
// обратно на улицу, к своей машине
let inside = null, warned = 0;
function leave(anyway) {
  if (drunk.level > 0 && anyway !== true) {
    if (now() - warned > 4) note('После крепкого за руль нельзя. Выпейте воды или подождите', 4000);
    warned = now();
    [self.x, self.z] = inside.at;
    return;
  }
  standUp();
  keys.clear();
  Object.assign(stick, { id: null, x: 0, y: 0 });
  knob.style.translate = '';
  inside = null;
  if (hill.active) hill.leave();
  tau.leave();
  flat.leave();
  college.leave();
  eventbar.leave();
  halls.leave();
  $('lesson-open').hidden = true;
  const gate = metro.leave();
  $('hud').hidden = true;
  for (const el of document.querySelectorAll('.sheet')) el.hidden = true;
  drive.back(gate);
}
$('garage-open').onclick = leave;
let actor = null, moment = null; // кто «играет» в открытом моменте
function hideMoment(closing) {
  if (actor) scene.remove(actor.root);
  actor = moment = null;
  if (!closing) return;
  if (hill.active !== (inside?.id === HILL.id)) hill.show(inside?.id === HILL.id);
  for (const { a, p } of others.values()) a.root.visible = seen(p);
  clockShown = 0; // вернуть настоящее время суток
}
const feed = createFeed({
  send,
  did: (id) => daily.did(id),
  hide: hideMoment,
  compose: () => ($('composer').hidden = false),
  show: (m) => {
    hideMoment(false);
    moment = m;
    actor = makeAvatar(m.name, m.look);
    actor.root.position.set(m.x, m.y, m.z);
    actor.root.rotation.y = m.ry;
    if (m.pose === 'dance') actor.danceUntil = Infinity;
    scene.add(actor.root);
    actor.root.traverse((o) => o.isSprite && (o.visible = false)); // имя уже подписано внизу ленты
    hill.setTime(...world.setTime(astanaNow(`?hour=${m.hour}`)));
    const up = m.x > X0 - 300; // момент снят на Көк-Төбе
    if (up !== hill.active) hill.load().then(() => moment === m && hill.show(up)).catch(() => {});
  },
});
// камера медленно кружит вокруг героя момента и не заходит в стены
function momentCamera(t, dt) {
  animate(actor, t, dt, false, moment.pose === 'sit');
  avatar.root.visible = false;
  for (const { a } of others.values()) a.root.visible = false;
  const angle = moment.ry + Math.sin(t * 0.35) * 1.3, head = moment.y + 1.3;
  let dist = 1.4;
  for (let d = 1.4; d <= 4.2; d += 0.2) {
    const x = moment.x + Math.sin(angle) * d, z = moment.z + Math.cos(angle) * d;
    if (onHill(x) ? hill.solid(x, z, head + 0.6) : blocked(x, z, head + 0.6) || head + 0.6 > ceilingAt(x, z, moment.y)) break;
    dist = d;
  }
  camera.position.set(moment.x + Math.sin(angle) * dist, head + 0.6, moment.z + Math.cos(angle) * dist);
  camera.lookAt(moment.x, head - 0.35, moment.z);
}
for (const [item, { name, price, fed, strength }] of Object.entries(MENU)) {
  const b = Object.assign(document.createElement('button'), { type: 'button', disabled: strength > 0 }), add = (tag, props) => b.append(Object.assign(document.createElement(tag), props));
  add('img', { src: `img/menu/${item}.webp`, alt: '', loading: 'lazy', width: 240, height: 180 });
  add('b', { textContent: name });
  add('small', { textContent: price ? `${tg(price)}${fed ? ` · ${fed} мин` : ''}` : 'бесплатно' });
  if (strength > 0) b.dataset.adult = '';
  b.onclick = () => {
    if ((me?.coins ?? 0) < price) return note(`Не хватает ${tg(price - me.coins)}`, 3000);
    send({ t: 'order', item, adult: $('adult').checked });
    $('menu').hidden = true;
  };
  $(fed ? 'menu-food' : strength > 0 ? 'menu-bar' : 'menu-soft').append(b);
}
$('order').onclick = () => {
  $('menu').hidden = !$('menu').hidden;
  loadFood();
  $('menu-money').textContent = tg(me?.coins ?? 0);
};
$('menu-close').onclick = () => ($('menu').hidden = true);
$('snap').onclick = () => ($('composer').hidden = false);
$('composer-close').onclick = () => ($('composer').hidden = true);
let pose = 'dance';
for (const b of $('poses').children) b.onclick = () => {
  pose = b.dataset.pose;
  for (const other of $('poses').children) other.ariaChecked = String(other === b);
};
$('composer').onsubmit = (e) => {
  e.preventDefault();
  send({ t: 'moment', x: self.x, y: self.y, z: self.z, ry: self.ry, pose, hour: Number(astanaClock(astanaNow()).slice(0, 2)), caption: $('caption').value });
  $('caption').value = '';
  $('composer').hidden = true;
};
$('chat').onsubmit = (e) => {
  e.preventDefault();
  if ($('msg').value.trim()) send({ t: 'chat', text: $('msg').value });
  $('msg').value = '';
  $('msg').blur();
};

const typing = () => /^(INPUT|SELECT)$/.test(document.activeElement?.tagName ?? '');
// телефон: в машине, на улице и в помещениях. O — достать или убрать, R — сразу радио
const phone = createPhone({ send, note, me: () => me, clock: () => astanaClock(astanaNow()), drive, voice, sound: { order: () => drive.chime() } });
const talkie = createTalkie({ voice, send, note, me: () => me, others: () => [...others.values()].map((o) => o.p), driving: () => drive.active, busy: () => phone.talking, spot: () => drive.spot });
const vitals = createVitals({ send, note, coins: () => me?.coins ?? 0, onZero: () => drive.faint() });
drive.link({ vitals, talkie });
let talkAt = 0;
const heist = createHeist({ send, note, sound: drive, leave: () => {
  const text = heist.loot ? $('heist-sum').textContent : null;
  leave(true);
  if (text) drive.raid(text);
  else send({ t: 'heist', do: 'drop' });
} });
$('hall-rob').onclick = () => (drive.police ? heist.ask() : note('Полиция выключена. Включите её в меню: без погони грабить нечестно', 4500));
drive.onSong = () => phone.songEnded();
$('d-phone').onclick = $('hud-phone').onclick = () => phone.toggle();
addEventListener('keydown', (e) => {
  if (!me || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing()) return;
  if (e.code === 'KeyO') phone.toggle();
  else if (e.code === 'KeyR' && drive.active) phone.shown ? phone.close() : phone.open('radio');
  else if (e.code === 'Escape' && phone.shown) phone.close();
});
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') { flat.close(); closeReader(); closeMedia(); games.close(); feed.close(); $('composer').hidden = $('daily-panel').hidden = true; }
  if (feed.isOpen()) return feed.key(e.code);
  if (!me || drive.active || flat.fitting || typing() || reading() || watching() || games.playing()) return;
  keys.add(e.code);
  if (tau.active) {
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyV') toggleView();
    if (e.code === 'Enter') { e.preventDefault(); $('msg').focus(); }
    if (!e.repeat) tau.key(e.code);
    return;
  }
  if (hill.active && e.code === 'Escape') hill.stop();
  if (e.code === 'KeyV') toggleView();
  if (hill.active && hill.busy()) return;
  if (hill.active && e.code === 'KeyF') hill.act();
  if (e.code === 'KeyE') toggleSit();
  if (e.code === 'KeyF' && nearBook()) openBook();
  if (e.code === 'KeyF' && (inCinema() || nearTv())) watch();
  if (e.code === 'KeyF' && nearPiano()) flat.piano();
  if (e.code === 'KeyF') play();
  if (e.code === 'Enter') { e.preventDefault(); $('msg').focus(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (e) => {
  if (games.atPool()) aimAt(e);
  if (hill.active && hill.tap((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  $('msg').blur();
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return;
  if (games.atPool()) return aimAt(e);
  yaw -= (e.clientX - drag.x) * 0.006 * calm;
  pitch = Math.max(-0.6, Math.min(1.2, pitch + (e.clientY - drag.y) * 0.004 * calm));
  Object.assign(drag, { x: e.clientX, y: e.clientY });
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => drag?.id === e.pointerId && (drag = null));

const knob = $('stick').firstElementChild;
function moveStick(e) {
  const r = $('stick').getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / 45, y = (e.clientY - r.top - r.height / 2) / 45;
  const len = Math.max(1, Math.hypot(x, y));
  stick.x = x / len;
  stick.y = y / len;
  knob.style.translate = `${stick.x * 35}px ${stick.y * 35}px`;
}
$('stick').addEventListener('pointerdown', (e) => {
  stick.id = e.pointerId;
  $('stick').setPointerCapture(e.pointerId);
  moveStick(e);
});
$('stick').addEventListener('pointermove', (e) => e.pointerId === stick.id && moveStick(e));
for (const t of ['pointerup', 'pointercancel'])
  $('stick').addEventListener(t, () => {
    Object.assign(stick, { id: null, x: 0, y: 0 });
    knob.style.translate = '';
  });

const onHill = (x) => x > X0 - 300 && hill.ready;
const floorUnder = (x, z, y) => metro.open ? metro.floorAt(x, z) : halls.open || x < WEST ? 0 : (onHill(x) ? hill.floorAt(x, z, y) : floorAt(x, z, y));
const blocked = (x, z, y = 0) => metro.open ? metro.blocked(x, z) : halls.open ? halls.blocked(x, z, y) : college.open && x > CAMPUS ? college.blocked(x, z, y) : x < WEST ? flat.blocked(x, z, y) : onHill(x) ? hill.blocked(x, z, y) :
  x < -60 || x > 105 || Math.abs(z) > 60 ||
  colliders.some((c) => y < c.h && y >= c.base - 1 && x > c.x1 - 0.45 && x < c.x2 + 0.45 && z > c.z1 - 0.45 && z < c.z2 + 0.45);

// --- цикл ---
let prev = performance.now();
let clockShown = 0;
// слабое устройство: если кадры идут медленно, отключаем тени и лишнюю чёткость
let measured = 0, spent = 0, last = 0;
function tuneQuality(at) {
  const took = at - last;
  last = at;
  if (measured > 90 || !me || document.hidden || took > 1) return;
  if (++measured <= 30) return;
  spent += took;
  if (measured < 90 || spent / 60 < 0.045) return;
  measured = 91;
  renderer.shadowMap.enabled = false;
  scene.traverse((o) => o.isMesh && (o.material.needsUpdate = true));
  renderer.setPixelRatio(Math.min(devicePixelRatio, frail === 1 ? 0.8 : 1));
  resize();
}
const speed = { x: 0, z: 0 }; // скольжение на льду
let sent = 0;
function frame(at) {
  if (gait.skip(at)) return;
  const t = now(), dt = Math.min(t - prev / 1000, 0.1);
  if (me) {
    const out = drive.active;
    vitals.frame(dt, t, { drive: out && !drive.walk.on, run: out && drive.walk.on && drive.walk.body.speed > 3.6, rest: !out });
    if (t - talkAt > 1) talkAt = t, talkie.frame();
  }
  if (drive.active) {
    drive.frame(dt, t);
    prev = t * 1000;
    return;
  }
  if (tau.active) { // Медеу и Шымбулак: своя сцена
    tau.frame(dt, t);
    if (t - clockShown > 1) {
      clockShown = t;
      $('clock').textContent = `Астана ${astanaClock(astanaNow())}`;
    }
    prev = t * 1000;
    return;
  }
  if (avatar && !inside) { // выбирают машину: помещения не рисуем
    prev = t * 1000;
    return;
  }
  tuneQuality(t);
  if (avatar) {
    const near = camera.position.distanceTo(avatar.root.position) < 4;
    avatar.root.traverse((o) => o.isSprite && (o.visible = !near));
  }
  prev = t * 1000;

  if (avatar && hill.active && hill.frame(dt, t)) { // гость едет или играет: камера у аттракциона
    if ((sent += dt) > 0.1) {
      sent = 0;
      send({ t: 'move', ...self });
    }
  } else if (avatar && flat.fitting) { // примеряем мебель: камера показывает вещь
    avatar.root.visible = false;
    flat.stage(dt);
  } else if (avatar) {
    const down = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    let side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
    let fwd = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - stick.y;
    if (side || fwd) side += drunk.stagger(t);
    const len = Math.hypot(side, fwd);
    const pushing = len > 0.15;
    const skating = onRink(self.x, self.z) && !self.sit;
    if (pushing) {
      standUp();
      if (len > 1) { side /= len; fwd /= len; }
    } else side = fwd = 0;
    // yaw = 0: камера смотрит в сторону -z
    const wantX = (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) * 7;
    const wantZ = (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) * 7;
    if (skating) {
      // разгоняемся сильнее, а тормозим плавно
      const grip = 1 - Math.exp(-dt * (pushing ? 1.6 : 0.5));
      speed.x += (wantX * 1.5 - speed.x) * grip;
      speed.z += (wantZ * 1.5 - speed.z) * grip;
    } else {
      speed.x = wantX;
      speed.z = wantZ;
    }
    if (halls.training) speed.x = speed.z = 0; // на тренажёре стоят на месте
    const dx = speed.x * dt, dz = speed.z * dt;
    if (!blocked(self.x + dx, self.z, self.y)) self.x += dx;
    else speed.x = 0;
    if (!blocked(self.x, self.z + dz, self.y)) self.z += dz;
    else speed.z = 0;
    if (inside && !self.sit && !inRoom(inside.room, self, 1.2)) leave(); // вышли за дверь
    const moving = Math.hypot(speed.x, speed.z) > 0.6;
    if (moving) self.ry = Math.atan2(speed.x, speed.z);
    if (!self.sit) self.y = floorUnder(self.x, self.z, self.y);
    avatar.root.position.set(self.x, self.y, self.z);
    avatar.root.rotation.y = self.ry;
    avatar.root.visible = !first;
    if (!halls.training) animate(avatar, t, dt, moving, self.sit, skating);
    if (skating && moving) {
      skateFx(avatar, Math.hypot(speed.x, speed.z), self.ry, dt);
      daily.did('skate');
    }

    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const head = new THREE.Vector3(self.x, self.y + (self.sit ? 1.55 : 2.05), self.z);
    if (first) {
      camera.position.copy(head);
      camera.lookAt(head.clone().add(dir));
    } else {
      head.y += 0.3;
      // не даём камере уйти в стену или под землю
      let dist = 0.5;
      const far = metro.open ? metro.far : flat.open || college.open || halls.open ? 4.2 : onRink(self.x, self.z) ? 4.4 : 8; // на льду камера ближе, чтобы видеть коньки
      for (let d = 0.5; d <= far; d += 0.25) {
        const x = head.x - dir.x * d, y = head.y - dir.y * d, z = head.z - dir.z * d;
        if (metro.open ? metro.solid(x, z, y) : onHill(x) ? hill.solid(x, z, y) : y < 0.3 || blocked(x, z, y) || y > (flat.open ? flat.ceiling : college.open ? HIGH : halls.open ? halls.ceiling : ceilingAt(x, z, self.y))) break;
        if (inside && inside.id !== 'park' && !inRoom(inside.room, { x, z }, -0.4) && inRoom(inside.room, self)) break; // не за дверь
        dist = d;
      }
      camera.position.copy(head).addScaledVector(dir, -dist);
      camera.lookAt(head);
    }

    if ((sent += dt) > 0.1) {
      sent = 0;
      send({ t: 'move', ...self });
    }
    $('sit').hidden = !self.sit && !nearBench();
    $('sit').textContent = self.sit ? 'Встать' : 'Сесть';
    $('order').hidden = !serves(self.x, self.z) && !inBar(self.x, self.z) && !(Math.abs(self.x - CLUB.x) < CLUB.w / 2 && Math.abs(self.z - CLUB.z) < CLUB.d / 2);
    if ($('order').hidden) $('menu').hidden = true;
    $('toi').hidden = toiOn || !inHall(self);
    $('mic').hidden = !inHall(self);
    if (voice.live() && !phone.talking && !inHall(self)) voice.stop();
    $('gift').hidden = !toiOn;
    $('read').hidden = !nearBook();
    $('watch').hidden = !inCinema() && !nearTv();
    $('flat-piano').hidden = !nearPiano();
    const table = tableNear(self);
    $('play').hidden = !table || games.playing();
    if (table) $('play').textContent = `Играть: ${TABLES[table].title}`;
  } else {
    // предпросмотр: персонаж в свободной от формы части экрана
    const tall = innerHeight > innerWidth;
    camera.position.set(0, PREVIEW.y + 1.3, PREVIEW.z + (tall ? 4.4 : 2.75));
    camera.lookAt(0, PREVIEW.y + 0.93, PREVIEW.z);
    camera.far = 9;
    camera.setViewOffset(innerWidth, innerHeight, tall ? 0 : 190, tall ? innerHeight * 0.27 : 0, innerWidth, innerHeight);
    if (preview) {
      preview.root.rotation.y = Math.sin(t * 0.6) * 0.7;
      animate(preview, t, dt, false, false);
    }
  }

  for (const { a, p } of others.values()) {
    const pos = a.root.position, k = Math.min(1, dt * 12);
    const moving = Math.hypot(p.x - pos.x, p.z - pos.z) > 0.08;
    pos.x += (p.x - pos.x) * k;
    // метро: другой поезд или уезжающий зал сдвигает человека вдоль пути
    const apart = metro.open ? metro.apart(p.at) : 0;
    if (metro.open) a.root.visible = apart !== null && !p.drive;
    pos.z += (p.z - pos.z + (a.apart ?? 0)) * k + (apart ?? 0) - (a.apart ?? 0);
    a.apart = apart ?? 0;
    a.root.rotation.y = p.ry;
    pos.y += ((p.y ?? 0) - pos.y) * k;
    animate(a, t, dt, moving, p.sit, onRink(pos.x, pos.z) && !p.sit);
    if (moving && onRink(pos.x, pos.z) && !p.sit) skateFx(a, 7, p.ry, dt);
  }
  if (tamada) animate(tamada, t, dt, false, false);

  for (let i = particles.length - 1; i >= 0; i--) {
    const { m, v } = particles[i];
    v.y -= 9 * dt;
    m.position.addScaledVector(v, dt);
    m.rotation.x += dt * 8;
    if (m.position.y < (particles[i].floor ?? 0.1)) {
      scene.remove(m);
      particles.splice(i, 1);
    }
  }
  fadeFx(dt);
  games.tick(dt);
  camera.up.set(0, 1, 0);
  if (avatar && games.atPool()) {
    avatar.root.visible = false;
    poolCamera();
  }
  const people = avatar ? [self, ...[...others.values()].map((o) => o.p)] : [];
  world.update(dt, t, camera, people);
  if (actor && avatar) momentCamera(t, dt);
  if (t - clockShown > 1 && !feed.isOpen()) {
    clockShown = t;
    const date = astanaNow();
    const [day, dusk] = world.setTime(date);
    hill.setTime(day, dusk);
    flat.setTime(day);
    college.setTime(day);
    $('clock').textContent = `Астана ${astanaClock(date)}`;
  }
  if (hill.active) hill.after();
  flat.frame(dt);
  college.frame(dt, t);
  eventbar.frame(dt, t, camera);
  halls.frame(dt, t, camera, avatar);
  heist.frame(dt, t);
  metro.frame(dt);
  drunk.apply(camera, t);
  townNight.update(camera, Boolean(avatar));
  if (!me) scene.background.set(0x202227);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

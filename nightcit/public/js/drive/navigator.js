// Навигатор на экране: линия и стрелки на дороге, подсказки, голос, поиск и большая карта с вариантами пути
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createNav, cue, lanes, meters, stretches } from './nav.js';
import { goKey, match, startKey, streetTitle } from './say.js';
import { color as heat, jam, score, slower } from './jams.js';
import { SERVICES, nearest } from './services.js';
import { TOWN, near as reachable } from './towns.js';

const $ = (id) => document.getElementById(id);
export const ARROWS = { left: 'M30 40V22H14M20 13l-9 9 9 9', right: 'M18 40V22h16M28 13l9 9-9 9', back: 'M32 40V20a9 9 0 0 0-18 0v14M7 27l7 8 7-8', straight: 'M24 41V9M14 18 24 8l10 10', arrive: 'M24 42S38 28 38 18a14 14 0 1 0-28 0c0 10 14 24 14 24ZM24 22a4 4 0 1 0 0-8 4 4 0 0 0 0 8' };

const HEAT = ['#2f8bff', '#ffb01c', '#ff3d32'];
const DO = { left: 'Налево', right: 'Направо', back: 'Разворот', straight: 'Прямо', arrive: 'Вы на месте' };
const TRIPS = `nightcit-trips${TOWN === 'almaty' ? '' : `-${TOWN}`}`;
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const arrow = (kind) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.ariaHidden = 'true';
  path.setAttribute('d', ARROWS[kind]);
  svg.append(path);
  return svg;
};
// полоска загрузки пути, как лента: синий, жёлтый, красный
const ribbon = (r, busy, from = 0) => `linear-gradient(90deg, ${stretches(r, busy).filter((p) => p.to > from).map((p) => `${HEAT[p.level]} ${((Math.max(from, p.from) - from) / (r.len - from) * 100).toFixed(1)}% ${((p.to - from) / (r.len - from) * 100).toFixed(1)}%`).join(', ')})`;

export function createNavigator({ scene, city, view, places, streets, hour, day, settings, note, voice, position, drivers, cams, teleport, leave, onArrive, onOpen, onVoice }) {
  const nav = createNav(city);
  let route = null, target = null, at = { s: 0, i: 0, off: 0 }, memo = {}, pending = [], jams = [], lost = 0, asked = 0, mesh = null;
  const slow = (road) => slower(jam(road, hour()));
  const busy = (road) => jam(road, hour());
  const minutes = (r) => Math.max(1, Math.round(r.time / 60));
  const lasts = (m) => (m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`);
  // во сколько приедем, по Астане
  const clock = (seconds) => {
    const m = Math.round(hour() * 60 + seconds / 60);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };

  // ---------- голубая лента на дороге, в пробке жёлтая и красная ----------
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  function paint(r) {
    erase();
    let y = position().y ?? 0;
    // высота вдоль пути: этаж меняется только плавно
    r.y ??= r.x.map((x, i) => (y = city.decks.at(x, r.z[i], y, Math.atan2(r.x[Math.min(r.x.length - 1, i + 1)] - r.x[Math.max(0, i - 1)], r.z[Math.min(r.x.length - 1, i + 1)] - r.z[Math.max(0, i - 1)]))));
    const n = r.x.length, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), index = [], tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len, side = r.side[i]; // вправо по ходу
      pos.set([r.x[i] + nx * (side - 0.9), r.y[i] + 0.14, r.z[i] + nz * (side - 0.9), r.x[i] + nx * (side + 0.9), r.y[i] + 0.14, r.z[i] + nz * (side + 0.9)], i * 6);
      const busy = jam(r.road[i], hour());
      tint.set(busy > 0.38 ? heat(busy) : '#2f8bff');
      col.set([tint.r, tint.g, tint.b, tint.r, tint.g, tint.b], i * 6);
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3)).setIndex(index);
    mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    material.side = THREE.DoubleSide;
    scene.add(mesh);
  }
  function erase() {
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  }

  // ---------- стрелки и метка финиша, сделаны в Blender ----------
  const signs = new THREE.Group(), WAVES = 9, spot = new THREE.Object3D();
  let models = null, flow = null, sign = null;
  signs.visible = false;
  scene.add(signs);
  new GLTFLoader().loadAsync('models/nav.glb').then(({ scene: file }) => {
    models = {};
    for (const name of ['nav_turn', 'nav_back', 'nav_pin', 'nav_ring']) {
      models[name] = new THREE.Group().add(file.getObjectByName(name));
      models[name].visible = false;
      signs.add(models[name]);
    }
    const flat = file.getObjectByName('nav_road');
    let mesh1 = null;
    flat.traverse((o) => (mesh1 ??= o.isMesh ? o : null));
    flat.updateWorldMatrix(true, true);
    flow = new THREE.InstancedMesh(mesh1.geometry, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }), WAVES);
    flow.userData.own = mesh1.matrixWorld.clone(); // сжатая модель хранит размер в узле
    flow.frustumCulled = false;
    signs.add(flow);
  }).catch(() => {}); // без объёмных стрелок останутся лента и подсказки
  // точка на пути в s метрах от начала
  function along(s) {
    let i = at.i;
    while (i < route.x.length - 2 && route.at[i + 1] < s) i++;
    const dx = route.x[i + 1] - route.x[i], dz = route.z[i + 1] - route.z[i], len = Math.hypot(dx, dz) || 1, k = Math.min(1, Math.max(0, (s - route.at[i]) / len)), side = route.side[i];
    return { y: route.y ? route.y[i] + (route.y[i + 1] - route.y[i]) * k : 0, x: route.x[i] + dx * k - (dz / len) * side, z: route.z[i] + dz * k + (dx / len) * side, h: Math.atan2(dx, dz) };
  }
  // каждый кадр: стрелки бегут по дороге, знак поворота качается, метка крутится
  function frame(time) {
    signs.visible = !!(route && models);
    if (!signs.visible) return;
    const step = 13, first = Math.ceil((at.s + 9 - time * 9) / step) * step + time * 9;
    for (let i = 0; i < WAVES; i++) {
      const s = first + i * step, p = along(Math.min(s, route.len)), k = s > route.len - 3 ? 0 : Math.min(1, (s - at.s - 7) / 8, (WAVES - i) / 3);
      spot.position.set(p.x, p.y + 0.2, p.z);
      spot.rotation.y = p.h;
      spot.scale.setScalar(Math.max(0.001, k));
      spot.updateMatrix();
      flow.setMatrixAt(i, spot.matrix.multiply(flow.userData.own));
    }
    flow.instanceMatrix.needsUpdate = true;
    const me = position(), away = sign ? sign.s - at.s : Infinity, turn = models.nav_turn, back = models.nav_back;
    turn.visible = away < 190 && (sign.kind === 'left' || sign.kind === 'right');
    back.visible = away < 190 && sign.kind === 'back';
    const board = turn.visible ? turn : back;
    const wide = innerWidth > innerHeight || document.body.classList.contains('turned'); // лёжа верх экрана занят подсказкой
    if (board.visible) {
      const aside = turn.visible ? (wide ? 10 : 4) : 0; // в сторону поворота, чтобы не закрывала своя машина
      board.position.set(sign.x + Math.sin(sign.h) * aside, (wide ? 2.6 : 5) + Math.sin(time * 3) * 0.18, sign.z + Math.cos(sign.h) * aside);
      board.rotation.y = turn.visible ? sign.h : Math.atan2(me.x - sign.x, me.z - sign.z);
      board.scale.setScalar(Math.min(2, 0.85 + Math.max(0, away) / 110));
    }
    const far = Math.hypot(me.x - target.x, me.z - target.z);
    models.nav_pin.visible = models.nav_ring.visible = far < 420;
    models.nav_pin.position.set(target.x, 2.2 + Math.sin(time * 2.2) * 0.4, target.z);
    models.nav_pin.rotation.y = Math.atan2(me.x - target.x, me.z - target.z) + Math.sin(time * 1.3) * 0.35;
    models.nav_pin.scale.setScalar(Math.min(3, 1 + far / 160));
    models.nav_ring.position.set(target.x, 0.16, target.z);
    models.nav_ring.scale.setScalar(0.9 + (time * 0.45) % 0.35);
  }

  // ---------- едем ----------
  function begin(place, r, hello) {
    target = place;
    route = r;
    at = nav.follow(r, position().x, position().z);
    memo = {};
    pending = hello;
    lost = 0;
    jams = stretches(r, busy).filter((p) => p.level === 2 && p.to - p.from > 160);
    paint(r);
    $('nav-strip').style.background = ribbon(r, busy);
    $('d-nav').hidden = false;
    voice.ready(hello);
  }
  function go(place, r = nav.route(position(), place, slow)) {
    if (!r) return note('До этого места не доехать по дорогам'), false;
    begin(place, r, [startKey(minutes(r))]);
    if (!place.job) remember(place);
    return true;
  }
  // сколько метров по дорогам; Infinity — не проехать
  const reach = (from, to) => nav.route(from, to, slow)?.len ?? Infinity;
  function stop() {
    route = target = sign = null;
    erase();
    signs.visible = false;
    $('d-nav').hidden = true;
    voice.hush();
  }
  $('nav-stop').onclick = stop;
  $('nav-list').onclick = () => onOpen(true);
  // голос: русский → казахский → без голоса
  const shown = { ru: 'РУС', kk: 'ҚАЗ', off: 'ТИХО' };
  const showVoice = () => {
    $('nav-voice').textContent = shown[settings.voice];
    $('nav-voice').ariaLabel = `Голос навигатора: ${{ ru: 'русский', kk: 'казахский', off: 'выключен' }[settings.voice]}`;
    $('nav-voice').classList.toggle('quiet', settings.voice === 'off');
  };
  $('nav-voice').onclick = () => onVoice({ ru: 'kk', kk: 'off', off: 'ru' }[settings.voice]);
  function hello() {
    showVoice();
    voice.hush();
    voice.say(['hello']);
  }
  showVoice();

  // камера «Сергек» впереди, а мы быстрее знака: предупреждаем и без маршрута
  let warned = null, rushed = -99, heavy = null;
  function watch(time, eye, limit, speed) {
    const kmh = Math.abs(speed) * 3.6;
    if (!eye) warned = null;
    else if (warned !== eye.cam && kmh > eye.cam.limit + 2 && voice.say([`cam-${eye.cam.limit}`], { soft: true })) warned = eye.cam;
    if (route && limit && kmh > limit + 25 && time - rushed > 90 && !eye && voice.say(['fast'], { soft: true })) rushed = time;
  }

  // раз в пятую долю секунды: где мы, что впереди
  function update(time, { eye = null, limit = 0 } = {}) {
    const me = position();
    watch(time, eye, limit, me.speed ?? 0);
    if (!route) return;
    at = nav.follow(route, me.x, me.z, at.i);
    const left = route.len - at.s;
    if (left < 40 || Math.hypot(me.x - target.x, me.z - target.z) < 45) {
      const place = target;
      stop();
      voice.say([place.venue ? 'park' : 'arrive']);
      if (!place.job) note(place.venue ? `Вы приехали: ${place.title}. Заезжайте на парковку у входа` : `Вы приехали: ${place.title}`);
      return onArrive?.(place);
    }
    // съехали с пути — строим новый
    if (at.off > 38) lost ||= time;
    else lost = 0;
    if (lost && time - lost > 1.5 && time - asked > 4) {
      asked = time;
      const r = nav.route(me, target, slow);
      if (r) begin(target, r, ['again']);
    }
    mesh?.geometry.setDrawRange(Math.max(0, at.i) * 6, Infinity);
    const ahead = route.steps.filter((s) => s.s > at.s + 4 && s.kind !== 'straight'), step = ahead[0] ?? route.steps.at(-1), next = ahead[1], away = step.s - at.s;
    sign = step;
    show(step, next, away, left);

    const fresh = memo.step !== step, words = cue(memo, step, next, away, Math.abs(me.speed ?? 0));
    if (words || pending.length) {
      voice.say([...pending, ...(words ?? [])]);
      pending = [];
    }
    if (fresh && step.kind !== 'arrive') voice.ready([goKey(step.kind, 200), goKey(step.kind, 300), `now-${step.kind}`, step.road]);
    const wait = jams.find((p) => p.to > at.s && p.from - at.s < 350);
    if (wait && wait !== heavy && voice.say(['jam'], { soft: true })) heavy = wait;
    else if (heavy && at.s > heavy.to + 25) {
      if (!wait) voice.say(['free'], { soft: true });
      heavy = null;
    }
  }
  let drawn = '', hint = null; // hint — то же самое для телефона в салоне
  function show(step, next, away, left) {
    const name = city.names[step.road.name] ?? '', use = away < 420 ? lanes(step) : [], then = next && next.s - step.s < 180 ? next : null, rest = (route.time * left) / route.len;
    $('nav-left').textContent = meters(away);
    $('nav-clock').textContent = clock(rest);
    $('nav-eta').textContent = `${lasts(Math.max(1, Math.round(rest / 60)))} · ${meters(left)}`;
    hint = { kind: step.kind, away: meters(away), name: step.kind === 'arrive' ? target.title : name || DO[step.kind], clock: clock(rest), left: `${lasts(Math.max(1, Math.round(rest / 60)))} · ${meters(left)}` };
    $('nav-dot').style.left = `${Math.min(100, (at.s / route.len) * 100)}%`;
    const key = `${step.s}:${use.length}:${then?.s}`;
    if (key === drawn) return;
    drawn = key;
    $('nav-arrow').setAttribute('d', ARROWS[step.kind]);
    $('nav-text').textContent = step.kind === 'arrive' ? target.title : name || DO[step.kind];
    $('nav-lanes').hidden = !use.length;
    $('nav-lanes').replaceChildren(...use.map((on) => {
      const lane = arrow(on ? step.kind : 'straight');
      lane.classList.toggle('on', on);
      return lane;
    }));
    $('nav-then').hidden = !then;
    if (then) $('nav-then').replaceChildren('затем', arrow(then.kind));
  }

  // ---------- большая карта: тянуть, приближать, выбрать место ----------
  const big = $('map-big'), look = { x: 0, z: 0, span: 9000 };
  let choice = null, planned = null, options = [];
  const names = streets.map((title, i) => {
    const spot = city.place(title, ((i % 3) - 1) * 2500, ((i % 4) - 1.5) * 1500);
    return spot && { x: spot.x, z: spot.z, title: title.replace(/ (даңғылы|көшесі)$/, '') };
  }).filter(Boolean);
  function draw() {
    if ($('citymap').hidden) return;
    const w = big.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    const W = Math.round(w * dpr), H = Math.round(big.clientHeight * dpr);
    if (big.width !== W || big.height !== H) Object.assign(big, { width: W, height: H });
    const pins = places.map((p) => ({ x: p.x, z: p.z, title: p.title, tint: p.tint ?? (p.venue ? '#ff6ec7' : '#ffb347'), small: p.small, id: p.id })).filter((p) => !p.small || look.span < 9000 || /^metro-/.test(p.id ?? ''));
    if (choice && !choice.id) pins.push({ x: choice.x, z: choice.z, title: '', tint: '#4aa3ff' });
    const middle = (r) => {
      const s = r.len * (0.35 + 0.15 * options.indexOf(r)), i = Math.max(0, r.at.findIndex((v) => v > s));
      return { x: r.x[i], z: r.z[i], title: lasts(minutes(r)), main: r === planned };
    };
    view.draw(big, { ...look, unit: dpr, hour: hour(), day: day(), route: planned ?? route, others: options.filter((r) => r !== planned), tags: [...options].sort((a) => (a === planned ? -1 : 1)).map(middle), from: planned ? 0 : at.i, me: position(), pins, names, cams: look.span < 7000 ? cams : [], drivers: drivers() });
  }
  function open() {
    const me = position();
    Object.assign(look, { x: me.x, z: me.z, span: 6500 });
    $('map-q').value = '';
    search();
    if (route) choose(target, [{ ...nav.route(me, target, slow) ?? route, tag: 'Ваш маршрут' }]);
    else choose(null);
    $('map-jams').textContent = `Пробки ${score(hour())}`;
    $('map-jams').dataset.level = score(hour()) > 6 ? 'high' : score(hour()) > 3 ? 'mid' : 'low';
    for (const b of $('map-places').children) b.lastElementChild.textContent = meters(Math.hypot(b.place.x - me.x, b.place.z - me.z));
    showTrips();
    showNear();
    draw();
  }
  function choose(place, ready = null) {
    choice = place;
    options = ready ?? (place ? nav.routes(position(), place, slow) : []);
    $('map-choice').hidden = !place;
    $('citymap').classList.toggle('picked', !!place);
    if (!place) {
      planned = null;
      return draw();
    }
    $('map-photo').hidden = !place.id;
    if (place.id) $('map-photo').src = `img/places/${place.img ?? place.id}.webp`;
    $('map-title').textContent = place.title;
    $('map-about').textContent = options.length ? place.about ?? '' : 'Дорог рядом нет';
    $('map-go').disabled = !options.length;
    $('map-go').textContent = ready ? 'Продолжить' : 'Поехали';
    $('map-drop').hidden = !ready;
    $('map-routes').hidden = $('map-steps').hidden = !options.length;
    $('map-routes').replaceChildren(...options.map((r) => {
      const line = make('i');
      line.style.background = ribbon(r, busy);
      return make('button', { type: 'button', role: 'radio', onclick: () => take(r) }, make('small', { textContent: r.tag }), make('b', { textContent: lasts(minutes(r)) }), make('span', { textContent: meters(r.len) }), make('span', { textContent: `в ${clock(r.time)}` }), line, make('small', { textContent: city.names[r.via] ?? '' }));
    }));
    if (options.length) {
      const xs = options.flatMap((r) => r.x), zs = options.flatMap((r) => r.z), [x1, x2, z1, z2] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      Object.assign(look, { x: (x1 + x2) / 2, z: (z1 + z2) / 2, span: Math.min(15600, Math.max(900, (x2 - x1) * 1.35, (z2 - z1) * 1.35 * (big.clientWidth / big.clientHeight || 1))) });
      take(options[0]);
    } else {
      planned = null;
      Object.assign(look, { x: place.x, z: place.z });
      draw();
    }
    $('citymap').scrollTo({ top: 0 });
  }
  // выбрали один из путей
  function take(r) {
    planned = r;
    [...$('map-routes').children].forEach((b, i) => (b.ariaChecked = String(options[i] === r)));
    let before = 0;
    $('map-list').replaceChildren(...r.steps.map((s) => {
      const name = city.names[s.road.name], li = make('li', {}, arrow(s.kind), make('b', { textContent: s.kind === 'arrive' ? choice.title : `${DO[s.kind]}${name ? `, ${streetTitle(name)}` : ''}` }), make('small', { textContent: meters(s.s - before) }));
      before = s.s;
      return li;
    }));
    draw();
  }
  $('map-go').onclick = () => {
    if (!(route && options[0]?.tag === 'Ваш маршрут')) go(choice, planned);
    onOpen(false);
  };
  $('map-drop').onclick = () => {
    stop();
    choose(null);
  };
  $('map-jump').onclick = () => {
    const { id, title, x, z } = choice;
    onOpen(false);
    teleport(x, z, id, title);
  };

  // ---------- поиск: места и все улицы города, по-русски и по-казахски ----------
  let roads = null;
  const near = (list) => {
    const me = position();
    let best = list[0], d = Infinity;
    for (const s of list) {
      const k = Math.hypot((s.ax + s.bx) / 2 - me.x, (s.az + s.bz) / 2 - me.z);
      if (k < d) [best, d] = [s, k];
    }
    return { x: (best.ax + best.bx) / 2, z: (best.az + best.bz) / 2, away: d };
  };
  function streetList() {
    if (roads) return roads;
    const all = new Map(); // «Абай даңғылы» и «проспект Абая» — одна улица
    for (const s of city.segments) {
      const name = city.names[s.name];
      if (!name || s.len < 12) continue;
      const title = streetTitle(name), key = title.toLowerCase();
      if (!all.has(key)) all.set(key, { title, name, parts: [], len: 0 });
      const o = all.get(key);
      if (/көшесі|даңғылы/.test(name)) o.name = name;
      o.parts.push(s);
      o.len += s.len;
    }
    return (roads = [...all.values()]);
  }
  function find(text) {
    const me = position(), hits = [];
    for (const p of places) if (match(text, p.title)) hits.push({ rank: match(text, p.title) + 5, away: Math.hypot(p.x - me.x, p.z - me.z), place: p, kind: p.venue ? 'Заведение' : 'Место' });
    for (const p of nearest(city.data.services, me)) {
      const rank = Math.max(match(text, p.title), ...SERVICES[p.kind][1].split(' ').map((w) => match(text, w) - 0.5));
      if (rank >= 2) hits.push({ rank: rank + 2, away: p.away, place: nearby(p), kind: 'Ближе всего' });
    }
    for (const o of streetList()) {
      const rank = Math.max(match(text, o.name), match(text, o.title));
      if (rank) hits.push({ rank: rank + Math.min(0.9, o.len / 12000), street: o });
    }
    hits.sort((a, b) => b.rank - a.rank);
    return hits.filter((h) => h.rank >= 2 || hits[0].rank < 3).slice(0, 8).map((h) => {
      if (h.place) return h;
      const spot = near(h.street.parts);
      return { kind: h.street.title, away: spot.away, place: { x: spot.x, z: spot.z, title: h.street.name, about: h.street.title } };
    });
  }
  function search() {
    const text = $('map-q').value.trim(), hits = text ? find(text) : [];
    $('map-clear').hidden = !text;
    $('map-hits').hidden = !text;
    $('citymap').classList.toggle('finding', !!text);
    $('map-hits').replaceChildren(...(hits.length || !text ? hits.map((h) => make('button', { type: 'button', onclick: () => pick(h.place) }, make('i', { className: h.place.venue ? 'venue' : h.place.id ? 'place' : 'street' }), make('b', { textContent: h.place.title }), make('small', { textContent: `${h.kind} · ${meters(h.away)}` }))) : [make('p', { textContent: 'Ничего не нашлось. Попробуйте короче: «Абая», «Саина», «клуб»' })]));
    return hits;
  }
  function pick(place) {
    $('map-q').value = '';
    $('map-q').blur();
    search();
    choose(place);
  }
  $('map-q').oninput = search;
  $('map-find').onsubmit = (e) => {
    e.preventDefault();
    const [first] = search();
    if (first) pick(first.place);
  };
  $('map-clear').onclick = () => {
    $('map-q').value = '';
    search();
    $('map-q').focus();
  };
  // больница, ЦОН, аптека: сразу путь до ближайших
  const nearby = ({ title, x, z }) => ({ title, x, z, about: city.roadAt(x, z).name || 'Рядом с дорогой' });
  function showNear() {
    $('map-near').replaceChildren(...nearest(city.data.services, position()).map((p) => make('button', { type: 'button', onclick: () => choose(nearby(p)) }, p.title, make('small', { textContent: meters(p.away) }))));
  }
  // последние поездки
  function trips() {
    try { return JSON.parse(localStorage.getItem(TRIPS)).filter((t) => t && typeof t.title === 'string' && Number.isFinite(t.x) && Number.isFinite(t.z)).slice(0, 5); } catch { return []; }
  }
  function remember({ id, x, z, title, about }) {
    try { localStorage.setItem(TRIPS, JSON.stringify([{ id, x, z, title, about }, ...trips().filter((t) => t.title !== title)].slice(0, 5))); } catch { /* закрытый режим */ }
  }
  function showTrips() {
    const list = trips();
    $('map-trips').hidden = !list.length;
    $('map-trips').replaceChildren(...list.map((t) => make('button', { type: 'button', textContent: t.title, onclick: () => choose(places.find((p) => p.id && p.id === t.id) ?? t) })));
  }

  const fingers = new Map();
  let moved = 0, pinch = 0;
  const zoom = (k) => {
    look.span = Math.max(500, Math.min(15600, look.span * k));
    draw();
  };
  big.addEventListener('pointerdown', (e) => {
    big.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (fingers.size === 1) moved = 0;
    pinch = 0;
  });
  big.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom(pinch / d);
      pinch = d;
      moved = 99;
      return;
    }
    const dx = e.offsetX - was[0], dy = e.offsetY - was[1], k = look.span / big.clientWidth;
    moved += Math.hypot(dx, dy);
    if (moved < 6) return;
    look.x -= dx * k;
    look.z -= dy * k;
    draw();
  });
  for (const type of ['pointerup', 'pointercancel']) big.addEventListener(type, (e) => {
    if (!fingers.delete(e.pointerId) || moved > 6 || type === 'pointercancel') return;
    // offsetX считается внутри холста, поэтому верен и на повёрнутом экране
    const k = look.span / big.clientWidth, x = look.x + (e.offsetX - big.clientWidth / 2) * k, z = look.z + (e.offsetY - big.clientHeight / 2) * k;
    const near = places.map((p) => [Math.hypot(p.x - x, p.z - z) / k, p]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] < 24) return choose(near[1]);
    // нажали на серую линию — берём этот путь
    const other = options.find((r) => r !== planned && r.x.some((v, i) => Math.hypot(v - x, r.z[i] - z) < 20 * k || (i && nav.follow({ x: r.x.slice(i - 1, i + 1), z: r.z.slice(i - 1, i + 1), at: [0, 0] }, x, z).off < 14 * k)));
    if (other) return take(other);
    const road = city.roadAt(x, z);
    choose({ x, z, title: road.name || 'Точка на карте', about: road.name ? streetTitle(road.name) : '' });
  });
  big.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.18 : 0.85);
  }, { passive: false });
  $('map-in').onclick = () => zoom(0.66);
  $('map-out').onclick = () => zoom(1.5);

  $('map-places').replaceChildren(...places.map((place) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', onclick: () => choose(place) });
    b.place = place;
    b.classList.toggle('venue', !!place.venue);
    b.append(Object.assign(document.createElement('img'), { src: `img/places/${place.img ?? place.id}.webp`, alt: '', loading: 'lazy', width: 320, height: 200 }), Object.assign(document.createElement('b'), { textContent: place.title }), document.createElement('small'));
    return b;
  }));
  // разделы: «Вузы», «Культура» и так далее
  $('map-groups').replaceChildren(...['Все', ...new Set(places.map((p) => p.group))].map((name, i) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: name, ariaPressed: String(!i), onclick: (e) => {
      for (const b of $('map-groups').children) b.ariaPressed = String(b === e.currentTarget);
      for (const b of $('map-places').children) b.hidden = !!i && b.place.group !== name;
    },
  })));
  $('map-towns').replaceChildren(...reachable().map(([id, t]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', ariaPressed: String(id === TOWN), onclick: () => leave(id) });
    b.append(Object.assign(document.createElement('b'), { textContent: t.title }), Object.assign(document.createElement('small'), { textContent: id === TOWN ? 'вы здесь' : t.about }));
    return b;
  }));
  $('map-streets').replaceChildren(...streets.map((title) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: title, onclick: () => {
      const me = position(), spot = city.place(title, me.x, me.z);
      if (spot) choose({ x: spot.x, z: spot.z, title, about: streetTitle(title) });
    },
  })));

  return {
    reach,
    path: (from, to) => nav.route(from, to),
    go, stop, update, frame, open, draw, choose, hello,
    get options() { return options; },
    get route() { return route; },
    get from() { return at.i; },
    get target() { return target; },
    get hint() { return route ? hint : null; },
  };
}

// Навигатор на экране: линия на дороге, подсказки, голос и большая карта с картинками мест
import * as THREE from 'three';
import { createNav, meters, phrase } from './nav.js';
import { color as heat, jam, score, slower } from './jams.js';

const $ = (id) => document.getElementById(id);
const ARROWS = { left: 'M30 40V22H14M20 13l-9 9 9 9', right: 'M18 40V22h16M28 13l9 9-9 9', back: 'M32 40V20a9 9 0 0 0-18 0v14M7 27l7 8 7-8', straight: 'M24 41V9M14 18 24 8l10 10', arrive: 'M24 42S38 28 38 18a14 14 0 1 0-28 0c0 10 14 24 14 24ZM24 22a4 4 0 1 0 0-8 4 4 0 0 0 0 8' };

export function createNavigator({ scene, city, view, places, streets, hour, settings, note, position, drivers, cams, teleport, onArrive, onOpen }) {
  const nav = createNav(city);
  let route = null, target = null, at = { s: 0, i: 0, off: 0 }, said = '', lost = 0, asked = 0, mesh = null;
  const slow = (road) => slower(jam(road, hour()));
  const minutes = (r) => Math.max(1, Math.round(r.time / 60));

  // ---------- голубая лента на дороге, в пробке жёлтая и красная ----------
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  function paint(r) {
    erase();
    const n = r.x.length, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), index = [], tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len, side = r.side[i]; // вправо по ходу
      pos.set([r.x[i] + nx * (side - 0.9), 0.14, r.z[i] + nz * (side - 0.9), r.x[i] + nx * (side + 0.9), 0.14, r.z[i] + nz * (side + 0.9)], i * 6);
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

  function speak(text) {
    if (settings.voice !== 'on' || !window.speechSynthesis) return;
    const voices = speechSynthesis.getVoices(), u = new SpeechSynthesisUtterance(text.replace(' м ', ' метров ').replace(/ м$/, ' метров').replace(' км', ' километра'));
    u.voice = voices.find((v) => v.lang.toLowerCase().startsWith('ru')) ?? null;
    u.lang = 'ru-RU';
    u.rate = 1.05;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  function begin(place, r) {
    target = place;
    route = r;
    at = nav.follow(r, position().x, position().z);
    said = '';
    lost = 0;
    paint(r);
    $('d-nav').hidden = false;
  }
  function go(place) {
    const me = position(), r = nav.route(me, place, slow);
    if (!r) return note('До этого места не доехать по дорогам'), false;
    begin(place, r);
    speak(`Маршрут построен: ${meters(r.len)}, ${minutes(r)} мин`);
    return true;
  }
  function stop() {
    route = target = null;
    erase();
    $('d-nav').hidden = true;
    window.speechSynthesis?.cancel();
  }
  $('nav-stop').onclick = stop;

  // раз в пятую долю секунды: где мы, что впереди
  function update(time) {
    if (!route) return;
    const me = position();
    at = nav.follow(route, me.x, me.z, at.i);
    const left = route.len - at.s;
    if (left < 40 || Math.hypot(me.x - target.x, me.z - target.z) < 45) {
      const place = target;
      stop();
      speak('Вы приехали');
      note(place.venue ? `Вы приехали: ${place.title}. Заезжайте на парковку у входа` : `Вы приехали: ${place.title}`);
      return onArrive?.(place);
    }
    // съехали с пути — строим новый
    if (at.off > 38) lost ||= time;
    else lost = 0;
    if (lost && time - lost > 1.5 && time - asked > 4) {
      asked = time;
      const r = nav.route(me, target, slow);
      if (r) begin(target, r);
    }
    mesh?.geometry.setDrawRange(Math.max(0, at.i) * 6, Infinity);
    const step = route.steps.find((s) => s.s > at.s + 4) ?? route.steps.at(-1), away = step.s - at.s, name = city.names[step.road.name] ?? '', text = phrase(step, away, step.kind === 'arrive' ? '' : name);
    $('nav-arrow').setAttribute('d', ARROWS[step.kind]);
    $('nav-left').textContent = meters(away);
    $('nav-text').textContent = step.kind === 'arrive' ? target.title : name || { left: 'Налево', right: 'Направо', back: 'Разворот', straight: 'Прямо' }[step.kind];
    $('nav-eta').textContent = `${meters(left)} · ${Math.max(1, Math.round((route.time * left) / route.len / 60))} мин`;
    const stage = away < 70 ? 'near' : away < 330 ? 'far' : '';
    const key = `${step.s}:${stage}`;
    if (stage && said !== key) {
      const first = !said.startsWith(`${step.s}:`);
      said = key;
      if (stage === 'near' || first) speak(stage === 'near' ? phrase(step, 0, '') : text);
    }
  }

  // ---------- большая карта: тянуть, приближать, выбрать место ----------
  const big = $('map-big'), look = { x: 0, z: 0, span: 9000 };
  let choice = null, planned = null;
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
    const pins = places.map((p) => ({ x: p.x, z: p.z, title: p.title, tint: p.venue ? '#ff6ec7' : '#ffb347' }));
    if (choice && !choice.id) pins.push({ x: choice.x, z: choice.z, title: '', tint: '#4aa3ff' });
    view.draw(big, { ...look, unit: dpr, hour: hour(), route: planned ?? route, from: planned ? 0 : at.i, me: position(), pins, names, cams: look.span < 7000 ? cams : [], drivers: drivers() });
  }
  function open() {
    const me = position();
    Object.assign(look, { x: me.x, z: me.z, span: 6500 });
    choose(null);
    $('map-jams').textContent = `Пробки ${score(hour())}`;
    $('map-jams').dataset.level = score(hour()) > 6 ? 'high' : score(hour()) > 3 ? 'mid' : 'low';
    for (const b of $('map-places').children) b.lastElementChild.textContent = meters(Math.hypot(b.place.x - me.x, b.place.z - me.z));
    draw();
  }
  function choose(place) {
    choice = place;
    planned = place ? nav.route(position(), place, slow) : null;
    $('map-choice').hidden = !place;
    if (!place) return draw();
    $('map-photo').hidden = !place.id;
    if (place.id) $('map-photo').src = `img/places/${place.id}.webp`;
    $('map-title').textContent = place.title;
    $('map-about').textContent = planned ? `${meters(planned.len)} · ${minutes(planned)} мин` : 'Дорог рядом нет';
    $('map-go').disabled = !planned;
    if (planned) {
      const xs = planned.x, zs = planned.z, x1 = Math.min(...xs), x2 = Math.max(...xs), z1 = Math.min(...zs), z2 = Math.max(...zs);
      Object.assign(look, { x: (x1 + x2) / 2, z: (z1 + z2) / 2, span: Math.min(15600, Math.max(900, (x2 - x1) * 1.3, (z2 - z1) * 1.3 * (big.clientWidth / big.clientHeight || 1))) });
    }
    $('map-choice').scrollIntoView({ block: 'nearest' });
    draw();
  }
  $('map-go').onclick = () => {
    begin(choice, planned);
    speak(`Маршрут построен: ${meters(planned.len)}, ${minutes(planned)} мин`);
    onOpen(false);
  };
  $('map-jump').onclick = () => {
    const { id, title, x, z } = choice;
    onOpen(false);
    teleport(x, z, id, title);
  };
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
    const road = city.roadAt(x, z);
    choose({ x, z, title: road.name || 'Точка на карте' });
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
    b.append(Object.assign(document.createElement('img'), { src: `img/places/${place.id}.webp`, alt: '', loading: 'lazy', width: 320, height: 200 }), Object.assign(document.createElement('b'), { textContent: place.title }), document.createElement('small'));
    return b;
  }));
  $('map-streets').replaceChildren(...streets.map((title) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: title, onclick: () => {
      const me = position(), spot = city.place(title, me.x, me.z);
      if (spot) choose({ x: spot.x, z: spot.z, title });
    },
  })));

  return {
    go, stop, update, open, draw, choose,
    get route() { return route; },
    get from() { return at.i; },
    get target() { return target; },
  };
}

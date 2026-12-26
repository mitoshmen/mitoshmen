// Режим езды по Алматы: своя сцена, машина, камеры, приборы, карта и другие водители
import * as THREE from 'three';
import { daylight, now } from '../astana.js';
import { prop } from '../props.js';
import { CARS, createCar, step } from './physics.js';
import { createStreets, loadCity, night, WIDTH } from './city.js';
import { createDash } from './dash.js';

const $ = (id) => document.getElementById(id);
const STREETS = ['Әл-Фараби даңғылы', 'Төле би көшесі', 'Рысқұлов даңғылы', 'Розыбакиев көшесі', 'Абай даңғылы', 'Достық даңғылы', 'Саин көшесі', 'Райымбек даңғылы', 'Назарбаев даңғылы', 'Сейфуллин даңғылы', 'Жандосов көшесі', 'Тимирязев көшесі'];
const WHEELS = { bmw: { x: 0.85, front: 1.52, rear: -1.46, eye: [0.38, 1.3, -0.15] }, toyota: { x: 0.9, front: 1.45, rear: -1.45, eye: [0.4, 1.72, -0.1] } };
const geo = (lat, lon, city) => [(lon - city.data.lon) * 111320 * Math.cos((city.data.lat * Math.PI) / 180), (city.data.lat - lat) * 111132];

function makeCar(kind, color) {
  const root = new THREE.Group(), body = new THREE.Group(), w = WHEELS[kind];
  prop(body, CARS[kind].model, 0, 0, 0);
  const paint = new Map();
  body.traverse((o) => {
    if (!o.isMesh || o.material.name !== 'paint') return;
    if (!paint.has(o.material)) paint.set(o.material, Object.assign(o.material.clone(), { color: new THREE.Color(color) }));
    o.material = paint.get(o.material);
  });
  root.add(body);
  const wheels = [[1, w.front], [-1, w.front], [1, w.rear], [-1, w.rear]].map(([side, z]) => {
    const hub = new THREE.Group();
    hub.position.set(side * w.x, 0.37, z);
    const spin = prop(hub, 'wheel', 0, 0, 0);
    root.add(hub);
    return { hub, spin, front: z > 0 };
  });
  return { root, body, wheels, paint: [...paint.values()][0] };
}

function roll(car, speed, steer, dt) {
  for (const w of car.wheels) {
    w.spin.rotation.x += (speed * dt) / 0.36;
    if (w.front) w.hub.rotation.y = -steer * 0.5;
  }
}

export function createDrive({ renderer, send, note, onExit, others }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 6000);
  scene.fog = new THREE.Fog(0x9fc4ee, 160, 430);
  scene.background = new THREE.Color(0x9fc4ee);
  const hemi = new THREE.HemisphereLight(0xeaf4ff, 0x8a90a8, 1.4), sun = new THREE.DirectionalLight(0xffe6b0, 1.6);
  sun.position.set(40, 60, 20);
  scene.add(hemi, sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe4ecfa }));
  ground.position.y = -0.03;
  scene.add(ground);

  let city = null, streets, me, rig, cockpit, wheelView, headlights, loading = false, active = false;
  let cam = 0, sound = null, sent = 0, street = '', checked = 0, dayFactor = 1, clock = -100;
  const backdrop = new THREE.Group(), traffic = new Map(), held = new Set();
  const dash = createDash($('dash'));
  const choice = { kind: 'bmw', color: CARS.bmw.color };

  // горы на юге всегда на горизонте, башни — на настоящих местах
  function scenery() {
    const unfogged = (node, scale) => {
      node.scale.setScalar(scale);
      node.traverse((o) => o.isMesh && (o.material = Object.assign(o.material.clone(), { fog: false })));
      return node;
    };
    for (const [x, z] of [[-1500, 0], [0, 250], [1500, 0]]) unfogged(prop(backdrop, 'mountain', x, -5, z), 4);
    scene.add(backdrop);
    const [tx, tz] = geo(43.2333, 76.9756, city);
    unfogged(prop(scene, 'tv_tower', tx, 0, tz), 1);
    const [hx, hz] = geo(43.2431, 76.9574, city);
    prop(scene, 'hotel_kz', hx, 0, hz);
  }

  const snowPos = new Float32Array(1200 * 3).map((_, i) => (i % 3 === 1 ? Math.random() * 16 : (Math.random() - 0.5) * 50));
  const snowGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);

  function setCar() {
    if (rig) scene.remove(rig.root);
    rig = makeCar(choice.kind, choice.color);
    scene.add(rig.root);
    // салон для вида от водителя
    const eye = WHEELS[choice.kind].eye;
    cockpit = new THREE.Group();
    prop(cockpit, 'cockpit', 0, 0, 0);
    cockpit.traverse((o) => o.isMesh && o.material.name === 'paint' && (o.material = rig.paint));
    wheelView = prop(cockpit, 'steering', 0, -0.42, 0.55);
    cockpit.position.set(...eye);
    rig.root.add(cockpit);
    headlights = new THREE.SpotLight(0xfff0cc, 0, 70, 0.55, 0.6, 1);
    headlights.position.set(0, 0.9, 2.3);
    headlights.target.position.set(0, 0, 18);
    rig.root.add(headlights, headlights.target);
    camMode(cam);
  }

  function camMode(n) {
    cam = n % 3;
    if (!rig) return;
    cockpit.visible = cam === 1;
    rig.body.visible = cam !== 1;
    for (const w of rig.wheels) w.hub.visible = cam !== 1;
    $('d-cam').textContent = `📷 ${['Сзади', 'Из салона', 'Спереди'][cam]}`;
  }

  function teleport(x, z, name) {
    const spot = city.place(name, x, z);
    if (!spot) return;
    Object.assign(me, spot, { speed: 0, gear: 1, steer: 0 });
    streets.update(me.x, me.z, true);
    rig.root.position.set(me.x, 0, me.z);
  }

  async function start() {
    if (loading) return;
    loading = true;
    $('garage-go').textContent = 'Загружаем улицы…';
    try {
      if (!city) {
        city = await loadCity();
        streets = createStreets(scene, city);
        scenery();
      }
    } catch {
      note('Не получилось загрузить карту, проверьте интернет');
      return;
    } finally {
      loading = false;
      $('garage-go').textContent = 'Поехали';
    }
    const keep = me ?? { x: 0, z: 0 };
    me = createCar(choice.kind, keep.x, keep.z, keep.heading ?? 0);
    active = true;
    setCar();
    if (!keep.heading) teleport(...geo(43.2185, 76.9275, city), 'Әл-Фараби даңғылы');
    else streets.update(me.x, me.z, true);
    $('garage').hidden = true;
    $('drive').hidden = false;
    document.body.classList.add('driving');
    engine(true);
  }

  function exit() {
    active = false;
    held.clear();
    engine(false);
    send({ t: 'drive', off: true });
    $('drive').hidden = true;
    $('citymap').hidden = true;
    document.body.classList.remove('driving');
    onExit();
  }

  // звук мотора: два генератора, высота тона следует за оборотами
  function engine(on) {
    if (!on) return sound?.ctx.suspend();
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
  function horn() {
    if (!sound || sound.muted) return;
    for (const f of [415, 520]) {
      const osc = sound.ctx.createOscillator(), gain = sound.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = f;
      gain.gain.value = 0.06;
      osc.connect(gain).connect(sound.ctx.destination);
      osc.start();
      osc.stop(sound.ctx.currentTime + 0.45);
    }
  }

  // ---------- карта ----------
  function drawMap(canvas, cx, cz, span, turn) {
    const g = canvas.getContext('2d'), size = canvas.width, k = size / span;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#10182e';
    g.fillRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.rotate(turn);
    g.scale(k, k);
    g.translate(-cx, -cz);
    const list = span > 2000 ? city.segments.filter((s) => s.level < 3) : [...city.around(cx, cz, 2)].flatMap(([, t]) => t.roads);
    for (const level of [3, 2, 1, 0]) {
      g.strokeStyle = ['#ffb347', '#ffd479', '#c9d4f0', '#5b6890'][level];
      g.lineWidth = span > 2000 ? [3.4, 2.4, 1.4, 1][level] / k : WIDTH[level];
      g.lineCap = 'round';
      g.beginPath();
      for (const s of list) if (s.level === level) {
        g.moveTo(s.ax, s.az);
        g.lineTo(s.bx, s.bz);
      }
      g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function bigMap() {
    const canvas = $('map-big'), span = 15600;
    drawMap(canvas, 0, 0, span, 0);
    const g = canvas.getContext('2d'), k = canvas.width / span;
    const px = (x, z) => [canvas.width / 2 + x * k, canvas.height / 2 + z * k];
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'center';
    for (const [i, name] of STREETS.entries()) {
      const spot = city.place(name, ((i % 3) - 1) * 2500, ((i % 4) - 1.5) * 1500);
      if (!spot) continue;
      const [x, y] = px(spot.x, spot.z);
      g.lineWidth = 4;
      g.strokeStyle = '#000c';
      g.strokeText(name.replace(/ (даңғылы|көшесі)$/, ''), x, y);
      g.fillStyle = '#fff';
      g.fillText(name.replace(/ (даңғылы|көшесі)$/, ''), x, y);
    }
    const [x, y] = px(me.x, me.z);
    g.fillStyle = '#ff2f7a';
    g.beginPath();
    g.arc(x, y, 9, 0, 7);
    g.fill();
  }

  $('d-map').onclick = () => {
    const panel = $('citymap');
    panel.hidden = !panel.hidden;
    if (!panel.hidden) bigMap();
  };
  $('map-close').onclick = () => ($('citymap').hidden = true);
  $('map-big').onclick = (e) => {
    const box = e.target.getBoundingClientRect(), span = 15600;
    teleport(((e.clientX - box.left) / box.width - 0.5) * span, ((e.clientY - box.top) / box.height - 0.5) * span);
    $('citymap').hidden = true;
  };
  $('map-streets').replaceChildren(...STREETS.map((name) => Object.assign(document.createElement('button'), {
    type: 'button', textContent: name, onclick: () => {
      teleport(me.x, me.z, name);
      $('citymap').hidden = true;
    },
  })));

  // ---------- гараж ----------
  for (const b of $('garage-cars').children) b.onclick = () => {
    choice.kind = b.dataset.car;
    choice.color = CARS[choice.kind].color;
    for (const x of $('garage-cars').children) x.ariaChecked = String(x === b);
  };
  for (const b of $('garage-colors').children) {
    b.style.background = b.dataset.color;
    b.onclick = () => {
      choice.color = Number.parseInt(b.dataset.color.slice(1), 16);
      for (const x of $('garage-colors').children) x.ariaChecked = String(x === b);
    };
  }
  $('garage-go').onclick = start;
  $('garage-close').onclick = () => ($('garage').hidden = true);

  // ---------- управление ----------
  $('d-cam').onclick = () => camMode(cam + 1);
  $('d-exit').onclick = exit;
  $('d-horn').onclick = horn;
  $('d-sound').onclick = () => {
    sound.muted = !sound.muted;
    $('d-sound').textContent = sound.muted ? '🔇' : '🔊';
  };
  for (const b of $('drive').querySelectorAll('[data-key]')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.add(b.dataset.key);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => held.delete(b.dataset.key));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const KEYS = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand' };
  addEventListener('keydown', (e) => {
    if (!active) return;
    if (KEYS[e.code]) held.add(KEYS[e.code]);
    else if (e.code === 'KeyC') camMode(cam + 1);
    else if (e.code === 'KeyH') horn();
    else if (e.code === 'KeyM') $('d-map').click();
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => held.clear());

  // другие водители в Алматы
  function showTraffic(dt) {
    const seen = new Set();
    for (const p of others()) {
      const d = p.drive;
      if (!d) continue;
      seen.add(p.id);
      let t = traffic.get(p.id);
      if (t && t.kind !== d.car) {
        scene.remove(t.root);
        t = null;
      }
      if (!t) {
        t = { ...makeCar(d.car, d.color), kind: d.car };
        t.root.position.set(d.x, 0, d.z);
        scene.add(t.root);
        traffic.set(p.id, t);
      }
      const before = t.root.position.clone();
      t.root.position.lerp(new THREE.Vector3(d.x, 0, d.z), Math.min(1, dt * 10));
      t.root.rotation.y += Math.atan2(Math.sin(d.h - t.root.rotation.y), Math.cos(d.h - t.root.rotation.y)) * Math.min(1, dt * 10);
      roll(t, before.distanceTo(t.root.position) / Math.max(dt, 0.001), 0, dt);
    }
    for (const [id, t] of traffic) if (!seen.has(id)) {
      scene.remove(t.root);
      traffic.delete(id);
    }
  }

  function sky(t) {
    if (t - clock < 5) return;
    clock = t;
    dayFactor = daylight(now());
    night.value = 1 - dayFactor;
    scene.background.setHex(0x0d1233).lerp(new THREE.Color(0x8fc4f5), dayFactor);
    scene.fog.color.copy(scene.background);
    hemi.intensity = 0.55 + dayFactor * 0.9;
    sun.intensity = 0.25 + dayFactor * 1.5;
  }

  const look = new THREE.Vector3(), want = new THREE.Vector3();
  let chase = null;
  function frame(dt, t) {
    const input = { gas: held.has('gas') ? 1 : 0, brake: held.has('brake') ? 1 : 0, steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), hand: held.has('hand') ? 1 : 0 };
    const before = { x: me.x, z: me.z };
    const road = city.roadAt(me.x, me.z);
    step(me, input, dt, { offroad: road.gap > 4 });
    // удар о дом: нос или корма внутри стен
    const fx = Math.sin(me.heading) * 2.4, fz = Math.cos(me.heading) * 2.4;
    if (city.blocked(me.x + fx, me.z + fz) || city.blocked(me.x - fx, me.z - fz)) {
      Object.assign(me, before);
      me.speed *= -0.25;
    }
    rig.root.position.set(me.x, 0, me.z);
    rig.root.rotation.y = me.heading;
    roll(rig, me.speed, me.steer, dt);
    wheelView.rotation.z = me.steer * 2.4;
    streets.update(me.x, me.z);
    showTraffic(dt);
    sky(t);

    const sin = Math.sin(me.heading), cos = Math.cos(me.heading);
    if (cam === 0) {
      chase = chase === null ? me.heading : chase + Math.atan2(Math.sin(me.heading - chase), Math.cos(me.heading - chase)) * Math.min(1, dt * 4);
      const back = camera.aspect < 1 ? 10.5 : 8.5;
      camera.position.set(me.x - Math.sin(chase) * back, 3.8, me.z - Math.cos(chase) * back);
      camera.lookAt(me.x + sin * 3, 0.4, me.z + cos * 3);
    } else {
      const [ex, ey, ez] = cam === 1 ? WHEELS[me.kind].eye : [0, 0.85, 2.6];
      camera.position.set(me.x + ex * cos + ez * sin, ey, me.z - ex * sin + ez * cos);
      camera.lookAt(look.set(me.x + ex * cos + sin * 30, ey - 1.6, me.z - ex * sin + cos * 30));
    }
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 82 : 68;
    camera.updateProjectionMatrix();
    backdrop.position.set(me.x, 0, me.z + 2400);
    ground.position.set(me.x, -0.03, me.z);
    for (let i = 0; i < snowPos.length; i += 3) {
      snowPos[i + 1] -= dt * (1.1 + (i % 5) * 0.2);
      if (snowPos[i + 1] < 0) snowPos[i + 1] += 16;
    }
    snowGeo.attributes.position.needsUpdate = true;
    snow.position.set(me.x + sin * 12, 0, me.z + cos * 12);
    headlights.intensity = (1 - dayFactor) * 90;

    if (sound) {
      const hz = me.rpm / 34;
      for (const { osc, mul } of sound.tones) osc.frequency.setTargetAtTime(hz * mul, sound.ctx.currentTime, 0.05);
      sound.filter.frequency.setTargetAtTime(300 + me.rpm / 8, sound.ctx.currentTime, 0.05);
      sound.gain.gain.value = sound.muted ? 0 : 0.035 + input.gas * 0.035;
    }
    if (t - checked > 0.2) {
      checked = t;
      const name = road.name || 'Дворы';
      if (name !== street) $('d-street').textContent = street = name;
      drawMap($('minimap'), me.x, me.z, 420, me.heading - Math.PI);
      const g = $('minimap').getContext('2d'), c = $('minimap').width / 2;
      g.fillStyle = '#ff2f7a';
      g.beginPath();
      g.moveTo(c, c - 10);
      g.lineTo(c + 7, c + 8);
      g.lineTo(c - 7, c + 8);
      g.fill();
    }
    dash(me, CARS[me.kind]);
    if (t - sent > 0.1) {
      sent = t;
      send({ t: 'drive', x: me.x, z: me.z, h: me.heading, car: me.kind, color: choice.color });
    }
    renderer.render(scene, camera);
  }

  return {
    get active() { return active; },
    open: () => ($('garage').hidden = false),
    frame,
  };
}

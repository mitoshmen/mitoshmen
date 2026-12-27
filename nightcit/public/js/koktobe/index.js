// Көк-Төбе: вершина над городом, куда поднимаются на канатке. Модели — tools/build_koktobe.py, план — tools/koktobe_plan.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { benches, canvasTexture, merge } from '../kit.js';
import { prop, reflections } from '../props.js';
import { animate, makeAvatar } from '../avatar.js';
import { DECK, HILL, SPOTS, X0, createGround } from './plan.js';
import { createPanorama } from './view.js';
import { createCable, createCoaster, createWheel, liftRide, scope } from './rides.js';
import { createBumpers, createClimb, createFarm, createShoot } from './games.js';
import { createSound } from './sound.js';
import { createTower } from '../drive/tower.js';
import { astanaClock, now } from '../astana.js';

const $ = (id) => document.getElementById(id), KEY = 'nightcit-koktobe';
const SHINY = /^(steel|gold|bronze|pane|glass|water|tint)$/;
const WISHES = ['Загадали. Говорят, у яблочного фонтана сбывается до весны', 'Монета легла на дно. Теперь никому не рассказывайте', 'Тіліңіз қабыл болсын! Пусть сбудется', 'Фонтан принял желание. Осталось подождать'];

export function createHill({ scene, camera, renderer, note, self, keys, stick, view, sparks, avatar, world, did, exit, refit }) {
  const root = new THREE.Group(), glows = [], sound = createSound();
  root.position.x = X0;
  root.visible = false;
  let loading = null, plan, ground, models, panorama, tower, ride = null, riding = null, parts = [], cable, coaster, wheel, day = 1, dusk = 0, near = null, cup = null, coins = [];
  let records = {};
  try { records = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch {}

  // ---------- материалы ----------
  const looks = new Map();
  function look(m, tint) {
    const id = m.name + (tint ?? '');
    if (looks.has(id)) return looks.get(id);
    let out;
    if (m.name.startsWith('glow_')) {
      out = new THREE.MeshLambertMaterial({ color: m.color, emissive: m.color, emissiveIntensity: 1 });
      glows.push({ out, dayless: m.name === 'glow_window' ? 0.25 : 0.55, night: m.name === 'glow_window' ? 0.85 : 1.5 });
    } else if (SHINY.test(m.name)) {
      out = m.clone();
      Object.assign(out, { envMap: reflections, envMapIntensity: 0.6 });
      if (m.name === 'steel') out.roughness = 0.62;
      if (m.transparent) Object.assign(out, { depthWrite: false, side: THREE.DoubleSide });
      if (tint !== undefined) out.color.setHex(tint);
    } else {
      out = new THREE.MeshLambertMaterial({ color: m.color, side: THREE.DoubleSide });
      if (PAINT[m.name]) {
        out.map = PAINT[m.name]();
        out.color.set(m.name === 'ground' ? 0xdfe8ff : 0xffffff);
        if (m.name === 'ground') out.vertexColors = true;
      }
    }
    out.name = m.name;
    looks.set(id, out);
    return out;
  }
  const speckle = (c, n, colors, size) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(Math.random() * 256, Math.random() * 256, size, size);
    }
  };
  const tiled = (draw) => {
    const map = canvasTexture(256, 256, draw);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    return map;
  };
  const PAINT = {
    ground: () => tiled((c) => {
      c.fillStyle = '#e6ecf6';
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) {
        const x = (i * 83) % 256, y = (i * 149) % 256, r = 8 + (i % 7) * 5, grad = c.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, i % 2 ? '#ffffffaa' : '#c1cde655');
        grad.addColorStop(1, '#ffffff00');
        c.fillStyle = grad;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      speckle(c, 500, ['#ffffff', '#cbd6ea'], 2);
    }),
    plaza: () => tiled((c) => { // брусчатка, в швах снег
      c.fillStyle = '#d9dfe9';
      c.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) for (let i = -1; i < 5; i++) {
        const v = 146 + ((row * 37 + i * 53) % 5) * 7;
        c.fillStyle = `rgb(${v + 6}, ${v}, ${v - 2})`;
        c.fillRect(i * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
      }
      speckle(c, 700, ['#ffffff66', '#ffffff99', '#7d7a7833'], 3);
    }),
    planks: () => tiled((c) => {
      for (let row = 0; row < 8; row++) {
        const v = (row * 29) % 24;
        c.fillStyle = `rgb(${150 - v}, ${112 - v}, ${78 - v})`;
        c.fillRect(0, row * 32, 256, 30);
        c.fillStyle = '#3a2a1e';
        c.fillRect(0, row * 32 + 30, 256, 2);
        c.fillRect((row * 97) % 256, row * 32, 2, 30);
      }
      speckle(c, 500, ['#ffffff44', '#2a1c1033'], 3);
    }),
  };
  function dress(node, tint) {
    node.traverse((o) => {
      if (!o.isMesh) return;
      const { name } = o.material, geo = o.geometry;
      if (PAINT[name] && !geo.attributes.uv) {
        const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3), p = new THREE.Vector3();
        const size = { ground: 7, plaza: 3.2, planks: 2 }[name];
        o.updateMatrixWorld();
        for (let i = 0; i < n; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(o.matrix);
          uv.set([p.x / size, p.z / size], i * 2);
          // на крутом склоне проступает трава
          const bare = name === 'ground' ? Math.max(0, Math.min(1, (0.955 - nor.getY(i)) * 7 + Math.sin(p.x * 0.31) * Math.sin(p.z * 0.27) * 0.35)) * 0.55 : 0;
          col.set([1 - bare * 0.5, 1 - bare * 0.52, 1 - bare * 0.68], i * 3);
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        if (name === 'ground') geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      o.material = look(o.material, name === 'tint' ? tint : undefined);
    });
    return node;
  }

  // ---------- кнопки поездки ----------
  let held = false;
  const ui = {
    open(title, { hold, off, stick: keep }) {
      $('ride').hidden = false;
      $('ride-title').textContent = title;
      ui.info('');
      $('ride-hold').hidden = !hold;
      $('ride-hold').textContent = hold ?? '';
      $('ride-off').hidden = !off;
      $('ride-off').textContent = off ?? '';
      document.body.classList.add('riding');
      document.body.classList.toggle('with-stick', !!keep);
      held = false;
    },
    info(text, bar = null) {
      if ($('ride-info').textContent !== text) $('ride-info').textContent = text;
      $('ride-bar').hidden = bar === null;
      if (bar !== null) $('ride-bar').firstElementChild.style.width = `${Math.max(0, Math.min(1, bar)) * 100}%`;
    },
    held: () => held,
    veil: (on) => $('lift-veil').classList.toggle('on', on),
  };
  $('ride-hold').onpointerdown = () => (held = true);
  for (const e of ['onpointerup', 'onpointercancel', 'onpointerleave']) $('ride-hold')[e] = () => (held = false);
  $('ride-off').onclick = () => stop();

  // ---------- то, чем пользуются поездки и игры ----------
  const dir = new THREE.Vector3(), aim = new THREE.Vector3();
  const k = {
    root, camera, keys, stick, self, note, ui, sound, animate, prop: (name, x, y, z, ry = 0, scale = 1) => prop(new THREE.Group(), name, x, y, z, ry, scale),
    get plan() { return plan; }, get ground() { return ground; }, get panorama() { return panorama; },
    // в сжатом файле у модели свой сдвиг и размер, поэтому двигаем обёртку, а не её саму
    model: (name, tint) => new THREE.Group().add(dress(models.get(name).clone(), tint)),
    person: (o) => makeAvatar('', o),
    sparks: (x, y, z, color, n) => sparks(X0 + x, y, z, color, n),
    place(x, y, z, ry = null, sit = false, moving = false) {
      Object.assign(self, { x: X0 + x, y: Math.max(-90, y), z, sit });
      const a = avatar();
      if (ry !== null) self.ry = ry;
      a.root.position.set(self.x, y, z);
      a.root.rotation.y = self.ry;
      a.root.visible = ry !== null && !(riding === 'coaster' && view.first);
      animate(a, performance.now() / 1000, k.dt, moving, sit);
    },
    look: (yaw, pitch) => Object.assign(view, { yaw, pitch }),
    view: () => [view.yaw, view.pitch],
    limit: (a, b) => (view.pitch = Math.max(a, Math.min(b, view.pitch))),
    calm: (f) => (view.calm = f),
    first: () => view.first,
    center(dt) {
      if (view.dragging) return;
      const back = Math.min(1, dt * 1.4);
      view.yaw -= view.yaw * back;
      view.pitch += (0.1 - view.pitch) * back;
    },
    hide: () => (avatar().root.visible = false),
    lens: refit,
    aimed(base, rise) {
      const yaw = base + view.yaw, pitch = view.pitch - rise;
      return dir.set(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    },
    eyes(x, y, z, base, rise = 0, bank = 0) {
      camera.position.set(X0 + x, y, z);
      camera.lookAt(aim.copy(camera.position).add(k.aimed(base, rise)));
      if (bank) camera.rotateZ(bank);
    },
    behind(x, y, z, base, far, rise) {
      const d = k.aimed(base, rise * 0.6);
      camera.position.set(X0 + x - d.x * far, y + 0.9 - d.y * far, z - d.z * far);
      camera.lookAt(X0 + x, y + 0.5, z);
    },
    stand(id) {
      const s = SPOTS.find((q) => q.id === id), [x, z] = s.stand ?? [s.x, s.z];
      Object.assign(self, { x: X0 + x, z, y: s.high ? ground.top : ground.walk(z), sit: false, ry: s.look + Math.PI });
      k.look(s.look, 0.16);
    },
    best: (id) => records[id],
    record(id, value, less = false) {
      const old = records[id];
      if (!value) return false;
      if (old !== undefined && (less ? value >= old : value <= old)) return false;
      records[id] = value;
      try { localStorage.setItem(KEY, JSON.stringify(records)); } catch {}
      return true;
    },
    dt: 0,
    stands: [], // бинокли на стойках
  };

  // ---------- загрузка и сборка ----------
  async function build() {
    const [file, gltf, tv] = await Promise.all([fetch('koktobe/plan.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))), new GLTFLoader().loadAsync('models/koktobe.glb'), createTower()]);
    plan = file;
    ground = createGround(plan);
    tower = tv;
    tower.root.position.set(plan.tower[0], ground.walk(plan.tower[1]), plan.tower[1]);
    root.add(tower.root);
    models = new Map([...gltf.scene.children].map((o) => [o.name, o]));
    panorama = createPanorama(root);
    for (const name of ['terrain', 'paving', 'deck', 'fence', 'north', 'middle', 'rails']) {
      const node = dress(models.get(name));
      node.traverse((o) => o.isMesh && ((o.receiveShadow = true), (o.castShadow = !/terrain|paving|deck/.test(name))));
      root.add(node);
    }
    // фонари и скамейки — те же, что в городе
    const small = new THREE.Group(), part = new THREE.Group();
    for (const [x, z] of plan.lamps) prop(small, 'streetlamp', x, ground.walk(z), z, x > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (const [x, z, side] of plan.benches) {
      prop(small, 'bench', x, ground.walk(z), z, side * Math.PI / 2);
      for (const d of [-0.55, 0.55]) benches.push({ x: X0 + x + side * 0.12, z: z + d, y: ground.walk(z), ry: side * Math.PI / 2 });
    }
    for (const x of [13.5, 14.6]) benches.push({ x: X0 + x, z: -10.45, y: 0.1, ry: 0 });
    for (const [x, z] of [[34, -12.2], [34, -5.2]]) prop(small, 'kiosk', x, 0, z, -Math.PI / 2, 0.9);
    prop(small, 'light_arch', 0, 0, 76, 0, 1.3);
    merge(small, part);
    root.add(part);
    for (const s of SPOTS) if (s.id.startsWith('look')) {
      const node = k.model('binocular');
      node.position.set(s.x + Math.sin(s.turn) * 0.75, s.high ? ground.top : 0.04, s.z + Math.cos(s.turn) * 0.75);
      node.rotation.y = s.turn;
      root.add(node);
      k.stands.push(node);
    }
    woods();
    cable = createCable(k);
    wheel = createWheel(k);
    coaster = createCoaster(k);
    const [shoot, climb, bump, farm] = [createShoot(k), createClimb(k), createBumpers(k), createFarm(k)];
    parts = { cable, wheel, coaster, shoot, climb, bump, farm };
    root.traverse((o) => o.isLight || (o.isMesh && !o.material.transparent && !o.isInstancedMesh && o.castShadow !== true && !/ground|plaza|planks/.test(o.material.name) && (o.receiveShadow = true)));
    scene.add(root);
    light();
  }

  // лес на склонах: по восьми сторонам, чтобы рисовать только то, что перед глазами
  function woods() {
    const spare = matchMedia('(pointer: coarse)').matches ? 2 : 1, spot = new THREE.Object3D(), color = new THREE.Color();
    const near = plan.trees.slice(0, plan.near), group = new THREE.Group(), close = new THREE.Group();
    for (const [x, z, y, size, kind] of near) prop(group, kind ? 'tree_winter' : 'fir', x, y - 0.05, z, x * 3, kind ? size : size * 1.1);
    merge(group, close);
    close.traverse((o) => o.isMesh && (o.castShadow = true));
    root.add(close);
    const bins = new Map();
    plan.trees.slice(plan.near).forEach((t, i) => {
      if (i % spare) return;
      const key = `${t[4]}:${Math.floor(((Math.atan2(t[0], t[1] - 30) + Math.PI) / (2 * Math.PI)) * 7.999)}`;
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(t);
    });
    for (const [key, list] of bins) for (const src of dress(models.get(key[0] === '0' ? 'fir_far' : 'tree_far')).children.length ? models.get(key[0] === '0' ? 'fir_far' : 'tree_far').children : [models.get(key[0] === '0' ? 'fir_far' : 'tree_far')]) {
      const m = new THREE.InstancedMesh(src.geometry, src.material, list.length);
      list.forEach(([x, z, y, size], i) => {
        spot.position.set(x, y, z);
        spot.rotation.set(0, x * 7.3, 0);
        spot.scale.setScalar(size);
        spot.updateMatrix();
        m.setMatrixAt(i, src.matrix.elements[0] === 1 && src.matrix.elements[5] === 1 ? spot.matrix : spot.matrix.clone().multiply(src.matrix));
        m.setColorAt(i, color.setScalar(0.82 + ((i * 37) % 10) * 0.03));
      });
      m.computeBoundingSphere();
      root.add(m);
    }
  }

  const load = () => (loading ??= build().catch((e) => {
    console.error(e);
    loading = null;
    throw e;
  }));

  function light() {
    panorama?.setTime(day, dusk);
    for (const g of glows) g.out.emissiveIntensity = g.dayless + (g.night - g.dayless) * (1 - day);
  }

  // ---------- вход, выход, поездки ----------
  function show(on) {
    root.visible = on;
    world.away(on ? root.position : null);
    renderer.shadowMap.needsUpdate = true;
  }
  function stop() {
    const old = ride;
    ride = riding = null;
    $('ride').hidden = true;
    document.body.classList.remove('riding', 'with-stick');
    ui.veil(false);
    old?.end();
    refit();
  }
  function begin(id, made) {
    if (ride) return;
    keys.clear();
    self.sit = false;
    $('hill-list').hidden = true;
    riding = id;
    ride = made();
  }
  async function enter() {
    $('hill-load').hidden = false;
    try {
      await load();
    } finally {
      $('hill-load').hidden = true;
    }
    show(true);
    k.stand('down');
    begin('cable', () => cable.ride(true, () => {
      k.stand('down');
      k.look(HILL.yaw, 0.12);
      self.ry = HILL.yaw + Math.PI;
      note('Көк-Төбе. Кнопка «Что здесь есть» покажет все места', 6000);
    }));
  }
  const ACTS = {
    down: () => begin('cable', () => cable.ride(false, exit)),
    wheel: () => begin('wheel', () => wheel.ride()),
    coaster: () => begin('coaster', () => coaster.ride()),
    shoot: () => begin('shoot', () => parts.shoot.ride()),
    climb: () => begin('climb', () => parts.climb.ride()),
    bump: () => begin('bump', () => parts.bump.ride()),
    farm: () => parts.farm.feed(),
    up: () => begin('lift', () => liftRide(k, true)),
    back: () => begin('lift', () => liftRide(k, false)),
    wish() {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), look({ name: 'coin', color: new THREE.Color(0xf2c14e) }));
      m.position.set(self.x - X0, self.y + 1.5, self.z);
      root.add(m);
      const dx = 2 - m.position.x, dz = -24 - m.position.z, d = Math.hypot(dx, dz), far = d - 2.4;
      coins.push({ m, vx: (dx / d) * far / 0.9, vz: (dz / d) * far / 0.9, vy: 3.4 });
      sound.ding(1200, 0.05);
      setTimeout(() => note(WISHES[Math.floor(Math.random() * WISHES.length)], 5000), 1100);
    },
    cafe() {
      if (cup) return note('Кружка уже у вас. Пейте, пока горячее');
      cup = { node: k.model('mug'), left: 60, puff: 0 };
      cup.node.position.set(-0.36, 1.32, 0.42);
      avatar().root.add(cup.node);
      sound.ding(880, 0.06);
      note('Горячее какао за счёт кафе. С ним хорошо у перил на закате', 5000);
    },
  };
  for (const s of SPOTS) if (s.id.startsWith('look')) ACTS[s.id] = () => begin('scope', () => scope(k, s));
  const act = () => {
    if (!near || ride) return;
    did(near.id === 'cafe' ? 'read' : 'hill');
    ACTS[near.id]?.();
  };
  $('act').onclick = act;
  $('hill-open').onclick = () => ($('hill-list').hidden = !$('hill-list').hidden);
  $('hill-close').onclick = () => ($('hill-list').hidden = true);
  const RECORD = { coaster: (v) => `лучший ${v.toFixed(1)} с`, shoot: (v) => `рекорд ${v}`, climb: (v) => `рекорд ${v.toFixed(1)} с`, bump: (v) => `рекорд ${v}` };
  const buttons = SPOTS.filter((s) => s.title).map((s) => {
    const b = document.createElement('button'), small = document.createElement('small');
    b.type = 'button';
    b.append(s.title, small);
    b.onclick = () => {
      $('hill-list').hidden = true;
      k.stand(s.id);
    };
    $('hill-places').append(b);
    return [s.id, small];
  });

  return {
    load, enter, act, stop, show,
    get active() { return root.visible; },
    get ready() { return !!ground; },
    busy: () => !!ride,
    blocked: (x, z, y) => ground.blocked(x - X0, z, y),
    solid: (x, z, y) => ground.solid(x - X0, z, y),
    floorAt: (x, z, y) => ground.floorAt(x - X0, z, y),
    tap(x, y) {
      if (!ride?.tap) return false;
      ride.tap(x, y);
      return true;
    },
    setTime(d, evening) {
      day = d;
      dusk = evening;
      light();
    },
    leave() {
      if (ride) stop();
      cup?.node.removeFromParent();
      cup = null;
      $('hill-list').hidden = $('act').hidden = $('hill-open').hidden = true;
      show(false);
    },
    // true — камерой и гостем управляет поездка
    frame(dt, t) {
      k.dt = dt;
      const x = self.x - X0, by = (a, b, r) => Math.hypot(x - a, self.z - b) < r;
      cable.tick(t);
      if (riding !== 'cable') wheel.tick(dt);
      parts.shoot.tick(dt);
      parts.bump.tick(dt, t, riding === 'bump' || by(2, 52, 45));
      parts.farm.tick(dt, t, by(32, 60, 60));
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i], p = c.m.position;
        c.vy -= 9.8 * dt;
        p.x += c.vx * dt;
        p.y += c.vy * dt;
        p.z += c.vz * dt;
        c.m.rotation.x += dt * 14;
        if (p.y < 0.45) {
          k.sparks(p.x, 0.55, p.z, 0x9fd8f2, 8);
          root.remove(c.m);
          coins.splice(i, 1);
        }
      }
      if (cup) {
        if ((cup.left -= dt) < 0) {
          cup.node.removeFromParent();
          cup = null;
          note('Какао выпито');
        } else if ((cup.puff -= dt) < 0) {
          cup.puff = 0.5;
          sound.quiet();
        }
      }
      tower.light(1 - day, +astanaClock(now()).slice(0, 2), t);
      if (ride && !ride.frame(dt, t)) stop();
      const busy = !!ride;
      if (!busy) {
        const high = self.y > 60;
        near = SPOTS.filter((s) => s.text && !!s.high === high && Math.hypot(x - s.x, self.z - s.z) < s.r).sort((a, b) => Math.hypot(x - a.x, self.z - a.z) - Math.hypot(x - b.x, self.z - b.z))[0] ?? null;
      } else near = null;
      $('act').hidden = !near;
      if (near && $('act').textContent !== near.text) $('act').textContent = near.text;
      $('hill-open').hidden = busy;
      if (!$('hill-list').hidden) for (const [id, el] of buttons) {
        const text = RECORD[id] && records[id] !== undefined ? RECORD[id](records[id]) : '';
        if (el.textContent !== text) el.textContent = text;
      }
      return busy;
    },
    after: () => panorama.follow(camera.position),
    HIGH: DECK,
  };
}

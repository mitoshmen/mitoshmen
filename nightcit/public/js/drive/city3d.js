// Объёмная карта всего города: дома, улицы, парки, здания из almaty-3d и поверх всего — линии метро и трамвая со станциями.
// Рисует тем же рендером, что и игра: второй холст телефон не потянет.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { blockMaterial, createBlocks } from './blocks.js';
import { light } from './houses.js';

const $ = (id) => document.getElementById(id);
const CELL = 2400; // метров в куске: что за краем экрана, видеочип пропускает
const ROADS = [[30, 0.9], [22, 0.7], [15, 0.5], [9, 0.3]]; // ширина на карте и высота полосы, чтобы широкие лежали сверху
const METRO = 0xff3b30, TRAM = 0x1fb5bd;

export function unpack(packed) {
  const out = [];
  for (let i = 0, x = 0, z = 0; i < packed.length; i += 2) out.push((x += packed[i]) / 2, (z += packed[i + 1]) / 2);
  return out;
}

// полоса по ломаной: два треугольника на отрезок и стык
export function ribbon(pts, wide, high, pos, index) {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], len = Math.hypot(bx - ax, bz - az);
    if (!len) continue;
    const ux = ((bx - ax) / len) * wide / 2, uz = ((bz - az) / len) * wide / 2, n = pos.length / 3;
    pos.push(ax - uz - ux * 0.4, high, az + ux - uz * 0.4, ax + uz - ux * 0.4, high, az - ux - uz * 0.4, bx - uz + ux * 0.4, high, bz + ux + uz * 0.4, bx + uz + ux * 0.4, high, bz - ux + uz * 0.4);
    index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
  }
}

export const mesh = (pos, index, material) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
  return new THREE.Mesh(g, material);
};

// дом по контуру: стены с окнами и крыша
export class Houses {
  constructor() {
    Object.assign(this, { pos: [], color: [], index: [] });
  }
  add(pts, h, seed) {
    const n = pts.length / 2, from = this.pos.length / 3, tint = [[214, 206, 194], [198, 192, 184], [222, 216, 208], [188, 178, 168], [206, 200, 196]][seed % 5], roof = [[150, 148, 146], [132, 130, 130], [158, 142, 130], [140, 146, 146], [166, 160, 152], [146, 122, 112]][seed % 6];
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      this.pos.push(pts[i * 2], k ? h : 0, pts[i * 2 + 1]);
      if (k < 2) this.color.push(...tint, 240);
      else this.color.push(...roof, 160);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.index.push(from + i, from + j, from + n + i, from + j, from + n + j, from + n + i);
    }
    const ring = Array.from({ length: n }, (_, i) => new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) this.index.push(...t.map((i) => from + n * 2 + i));
  }
  build(material) {
    const m = mesh(this.pos, this.index, material);
    m.geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.color), 4, true));
    return m;
  }
}

const rest = () => new Promise((ok) => setTimeout(ok));

export function createCity3d({ renderer, city, places, position, onPick, quality }) {
  const root = $('city3d'), pad = $('city3d-pad'), tags = $('city3d-tags'), info = $('city3d-info');
  let scene = null, camera, controls, blocks, stand = [], pins = [], on = false, built = null, chosen = null, trains = [], line = null, arrow, sun, sky, ground, paints, at = 0;

  async function build() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, 2, 10, 40000);
    controls = new MapControls(camera, pad);
    Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 160, maxDistance: 15000, maxPolarAngle: 1.36, zoomSpeed: 1.4, screenSpacePanning: false });
    sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-0.5, 0.9, 0.45);
    sky = new THREE.HemisphereLight(0xdfe9f7, 0x8a8880, 1.5);
    scene.add(sun, sky);
    paints = { ground: new THREE.MeshBasicMaterial(), park: new THREE.MeshBasicMaterial(), water: new THREE.MeshBasicMaterial(), road: [0, 1, 2, 3].map(() => new THREE.MeshBasicMaterial()), house: blockMaterial({ value: 0 }) }; // без снега: сверху он рябит
    for (const m of [paints.park, paints.water, ...paints.road]) Object.assign(m, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    ground = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), paints.ground);
    ground.position.y = -3;
    scene.add(ground);
    const strong = quality().rich > 0.6, least = strong ? 6 : quality().rich > 0.3 ? 9 : 15;
    for (const [name, list, high] of [['park', city.data.parks, -1], ['water', city.data.water, -0.6]]) {
      const pos = [], index = [];
      for (const packed of list ?? []) {
        const pts = unpack(packed), from = pos.length / 3, ring = Array.from({ length: pts.length / 2 }, (_, i) => new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
        for (const p of ring) pos.push(p.x, high, p.y);
        for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) index.push(...t.map((i) => from + i));
      }
      if (index.length) scene.add(mesh(pos, index, paints[name]));
    }
    for (const level of strong ? [3, 2, 1, 0] : [2, 1, 0]) {
      const pos = [], index = [];
      for (const r of city.roads) if (r.level === level) ribbon(r.pts, ROADS[level][0], ROADS[level][1], pos, index);
      if (index.length) scene.add(mesh(pos, index, paints.road[level]));
    }
    await rest();
    // дома кусками; на месте зданий из almaty-3d, пока те не загрузились, стоят простые
    const cells = new Map(), list = city.data.blocks?.at ?? [], spare = list.map(() => new Houses());
    let n = 0;
    for (const [h, packed, kind, was] of city.data.buildings) {
      const high = h || was || 16;
      if (high < least) continue;
      const pts = unpack(packed), x = pts[0], z = pts[1];
      if (pts.length < 6) continue;
      let home = null;
      if (kind === 9) {
        let best = Infinity;
        list.forEach(([bx, bz, reach], i) => {
          const d = Math.hypot(bx - x, bz - z) - reach;
          if (d < best) [best, home] = [d, spare[i]];
        });
      } else {
        const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
        home = cells.get(k) ?? cells.set(k, new Houses()).get(k);
      }
      home.add(pts, high, n++);
      if (n % 3000 === 0) await rest(); // карта строится понемногу, экран не замирает
    }
    for (const c of cells.values()) scene.add(c.build(paints.house));
    stand = spare.map((s) => s.index.length ? s.build(paints.house) : null);
    for (const s of stand) if (s) scene.add(s);
    if (list.length) blocks = createBlocks(scene, list, async () => {}, paints.house);
    // линии поверх домов: их видно отовсюду
    const over = (pts, color, r, order) => {
      const path = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 14, z)), false, 'centripetal');
      for (const [wide, tint, k] of [[r * 1.7, 0xffffff, 0], [r, color, 1]]) {
        const paint = new THREE.MeshBasicMaterial({ color: tint, depthTest: false, transparent: true, opacity: k ? 1 : 0.9 });
        paint.customProgramCacheKey = () => `city3d-line-${wide.toFixed(2)}`;
        paint.onBeforeCompile = (shader) => { // толщина на экране почти не меняется, как бы далеко мы ни были
          shader.uniforms.uWide = wideness;
          shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWide;').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${wide.toFixed(2)} * (uWide - 1.0);`);
        };
        const tube = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 5, wide, 6), paint);
        tube.renderOrder = order + k;
        tube.userData.line = true;
        scene.add(tube);
      }
      return path;
    };
    const t = city.transit, metro = city.data.transit?.line;
    if (t) {
      over(Array.from({ length: Math.ceil(t.len / 120) + 1 }, (_, i) => t.on(Math.min(t.len, i * 120))).map((p) => [p.x, p.z]), TRAM, 9, 10);
      const pts = metro ? Array.from({ length: metro.length / 2 }, (_, i) => [metro[i * 2], metro[i * 2 + 1]]) : t.metro.map((m) => [m[1], m[2]]);
      line = over(pts, METRO, 16, 20);
      const look = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
      trains = [0, 0.25, 0.5, 0.75].map((from) => {
        const train = Object.assign(new THREE.Mesh(new THREE.SphereGeometry(20, 10, 8), look), { renderOrder: 23 });
        scene.add(train);
        return Object.assign(train, { from });
      });
    }
    arrow = new THREE.Mesh(new THREE.ConeGeometry(26, 70, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2f7a, depthTest: false }));
    arrow.renderOrder = 30;
    scene.add(arrow);
    // подписи — обычные кнопки поверх картинки: чёткие и нажимаются
    const calm = new Set(['Школы', 'Жилые комплексы']);
    pins = places.filter((p) => p.x !== undefined).map((p) => {
      const kind = /^metro-/.test(p.id ?? '') ? 'metro' : /^lrt-/.test(p.id ?? '') ? 'tram' : p.venue ? 'own' : 'sight', el = document.createElement('button');
      el.type = 'button';
      el.className = kind;
      el.textContent = p.title.replace(/^ЛРТ /, '');
      el.hidden = true;
      el.onclick = () => pick(p);
      return { place: p, el, kind, y: kind === 'sight' ? 46 : 14, near: { metro: Infinity, tram: 3400, own: 3000, sight: calm.has(p.group) ? 1100 : 2600 }[kind], rank: ['metro', 'own', 'sight', 'tram'].indexOf(kind) };
    }).sort((a, b) => a.rank - b.rank);
    tags.replaceChildren(...pins.map((p) => p.el));
  }

  function pick(place) {
    chosen = place;
    info.hidden = !place;
    if (!place) return;
    const me = position(), away = Math.hypot(place.x - me.x, place.z - me.z);
    $('city3d-name').textContent = place.title;
    $('city3d-about').textContent = `${place.about ?? ''}${place.about ? ' · ' : ''}${away < 1000 ? `${Math.round(away / 10) * 10} м` : `${(away / 1000).toFixed(1)} км`}`;
    aim(place.x, place.z, Math.min(1500, camera.position.distanceTo(controls.target)));
  }
  const wideness = { value: 1 };
  let fly = null; // плавный перелёт
  function aim(x, z, far, now = false) {
    const way = camera.position.clone().sub(controls.target).normalize();
    way.y = Math.max(0.45, way.y);
    const to = new THREE.Vector3(x, 0, z), eye = way.normalize().multiplyScalar(far).add(to);
    if (now) {
      controls.target.copy(to);
      camera.position.copy(eye);
    } else fly = { k: 0, a: controls.target.clone(), b: to, c: camera.position.clone(), d: eye };
  }
  function dress() {
    const night = light.night.value, mix = (day, dark) => new THREE.Color(day).lerp(new THREE.Color(dark), night);
    paints.ground.color = mix(0xe3e6ea, 0x2a3242);
    paints.park.color = mix(0xbfd8b8, 0x25492f);
    paints.water.color = mix(0x9cc8e6, 0x1f5480);
    [[0x8f98a6, 0xe2a24a], [0xa3abb8, 0xb98a4c], [0xb7bec9, 0x6d6a66], [0xc9cfd8, 0x4b5364]].forEach(([d, n], i) => (paints.road[i].color = mix(d, n)));
    scene.background = mix(0xc9d8e8, 0x1a2133);
    scene.fog = new THREE.Fog(scene.background, 9000, 26000);
    sun.intensity = 2.2 - 1.75 * night;
    sky.intensity = 1.5 - 0.9 * night;
  }

  const spot = new THREE.Vector3();
  function label(w, h, far) {
    const taken = [];
    for (const p of pins) {
      const { el, place } = p;
      spot.set(place.x, p.y, place.z);
      const away = spot.distanceTo(camera.position);
      spot.project(camera);
      const x = (spot.x * 0.5 + 0.5) * w, wide = (p.wide ??= 16 + el.textContent.length * 7.2) / 2;
      let y = (0.5 - spot.y * 0.5) * h;
      const free = (to) => !taken.some((b) => Math.abs(b[0] - x) < b[2] + wide && Math.abs(b[1] - to) < 22);
      if (p.kind === 'metro' && !free(y) && free(y + 30)) y += 30; // станции показываем все: не влезла сверху — ставим под точкой
      const show = place === chosen || (spot.z < 1 && away < p.near + far * 0.2 && x > wide && x < w - wide && y > 46 && y < h - 12 && free(y));
      if (el.hidden === show) el.hidden = !show;
      if (!show) continue;
      taken.push([x, y, wide]);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.classList.toggle('on', place === chosen);
    }
  }

  async function open() {
    on = true;
    root.hidden = false;
    document.body.classList.add('in3d');
    root.classList.add('wait');
    try {
      await (built ??= build());
    } catch {
      built = null;
      close();
      return;
    }
    root.classList.remove('wait');
    const me = position();
    camera.position.set(me.x + 700, 1500, me.z + 2100);
    controls.target.set(me.x, 0, me.z);
    controls.enabled = true;
    pick(null);
    dress();
  }
  function close() {
    on = false;
    root.hidden = true;
    document.body.classList.remove('in3d');
    if (controls) controls.enabled = false;
    blocks?.clear();
  }
  function draw(dt, t) {
    const ready = on && arrow;
    if (!ready || root.classList.contains('wait')) return;
    const size = renderer.getSize(new THREE.Vector2()), q = quality().rich;
    if (fly) {
      fly.k = Math.min(1, fly.k + dt / 0.9);
      const k = fly.k * fly.k * (3 - 2 * fly.k);
      controls.target.lerpVectors(fly.a, fly.b, k);
      camera.position.lerpVectors(fly.c, fly.d, k);
      if (fly.k === 1) fly = null;
    }
    controls.target.x = Math.max(-16000, Math.min(16000, controls.target.x));
    controls.target.z = Math.max(-16000, Math.min(16000, controls.target.z));
    controls.update(dt);
    const far = camera.position.distanceTo(controls.target), thick = Math.max(0.5, Math.min(7, far / 2200));
    Object.assign(camera, { aspect: size.x / size.y, near: Math.max(4, far / 120), far: far + 32000 });
    wideness.value = Math.max(0.3, Math.min(3.2, far / 2600));
    camera.updateProjectionMatrix();
    if (t - at > 1) {
      at = t;
      dress();
    }
    // здания из almaty-3d — вокруг середины экрана, издалека хватает простых
    blocks?.(controls.target.x, controls.target.z, far > 6500 ? 0 : q > 0.6 ? 2600 : q > 0.3 ? 1500 : 800, q > 0.6 ? 0.5 : 0.25);
    stand.forEach((s, i) => s && (s.visible = !blocks.list[i].holder?.visible));
    for (const train of trains) {
      const k = (t / 420 + train.from) % 1;
      line.getPoint(k < 0.5 ? k * 2 : 2 - k * 2, train.position);
      train.scale.setScalar(thick * 0.9);
    }
    const me = position();
    arrow.position.set(me.x, 40, me.z);
    arrow.rotation.y = me.heading;
    arrow.scale.setScalar(thick * 1.3);
    const was = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    renderer.shadowMap.enabled = was;
    label(root.clientWidth, root.clientHeight, far);
  }

  $('city3d-close').onclick = close;
  $('city3d-go').onclick = () => {
    const place = chosen;
    close();
    onPick(place);
  };
  $('city3d-metro').onclick = () => { // вся линия метро целиком
    const all = pins.filter((p) => p.kind === 'metro').map((p) => p.place);
    if (!all.length) return;
    pick(null);
    const [x1, x2, z1, z2] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x)), Math.min(...all.map((p) => p.z)), Math.max(...all.map((p) => p.z))];
    aim((x1 + x2) / 2, (z1 + z2) / 2, Math.max(x2 - x1, (z2 - z1) * 1.6) * 0.95);
  };
  $('city3d-me').onclick = () => {
    const me = position();
    pick(null);
    aim(me.x, me.z, 1500);
  };
  $('city3d-metro').hidden = !city.transit?.metro?.length;
  return { open, close, draw, get on() { return on; }, get view() { return { camera, controls }; } };
}

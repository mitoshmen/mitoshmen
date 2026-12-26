// Машина на экране: кузов из Blender, колёса, фары, поворотники, номер и тень
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS } from './physics.js';
import { glowTexture } from './streets.js';

export const LEFT = 1, RIGHT = 2, HEAD = 4, BRAKE = 8, BACK = 16, HORN = 32; // огни одним числом: так они уходят по сети
export const FIT = {
  barys: { x: 0.8, front: 1.5, rear: -1.45, wheel: 1, tyre: 'wheel_sport', eye: [0.38, 1.1, 0.12], nose: 2.42, tail: -2.42, lampY: 0.63, lampX: 0.66, backY: 0.84, backX: 0.72 },
  tulpar: { x: 0.84, front: 1.46, rear: -1.42, wheel: 1.12, tyre: 'wheel_suv', eye: [0.4, 1.5, 0.1], nose: 2.42, tail: -2.42, lampY: 0.92, lampX: 0.79, backY: 1.03, backX: 0.84 },
  sunqar: { x: 0.725, front: 1.38, rear: -1.32, wheel: 0.935, tyre: 'wheel_classic', eye: [0.35, 1.08, 0.08], nose: 2.3, tail: -2.3, lampY: 0.645, lampX: 0.66, backY: 0.77, backX: 0.66 },
  samal: { x: 0.75, front: 1.25, rear: -1.22, wheel: 0.935, tyre: 'wheel_sport', eye: [0.35, 1.18, 0.1], nose: 2.0, tail: -1.98, lampY: 0.69, lampX: 0.66, backY: 0.93, backX: 0.62 },
  qyran: { x: 0.975, front: 1.486, rear: -1.314, wheel: 1.09, tyre: 'wheel_qyran', eye: [0.38, 0.98, 0.05], nose: 2.42, tail: -1.94, lampY: 0.655, lampX: 0.66, backY: 0.96, backX: 0.5 },
};

const GLOW = { headlight: [HEAD, 0xf4f8ff, 2.4], taillight: [BRAKE, 0xff1a1a, 2.6], indicator_l: [LEFT, 0xff8a14, 3], indicator_r: [RIGHT, 0xff8a14, 3], reverse_light: [BACK, 0xffffff, 2] };
const cache = new Map();
// погашенная, горящая и (для красных фонарей) вполнакала — по одному материалу на всех
function lampMaterial(source, power) {
  const k = `${source.name}:${power}`;
  if (!cache.has(k)) {
    const m = source.clone();
    const [, color, bright] = GLOW[source.name];
    m.emissive.setHex(color);
    m.emissiveIntensity = power * bright;
    cache.set(k, m);
  }
  return cache.get(k);
}
// краска: цветной металлик под слоем лака; в потоке — попроще
function paintMaterial(color, rich) {
  const k = `paint:${color}:${rich}`;
  if (!cache.has(k)) {
    const look = { color: new THREE.Color(color), vertexColors: true, metalness: 0.5, roughness: rich ? 0.42 : 0.26, envMapIntensity: 1.25 };
    cache.set(k, rich ? new THREE.MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshStandardMaterial(look));
  }
  return cache.get(k);
}

// ---------- номер: белая табличка, флаг, KZ, регион в рамке ----------
export function drawPlate(canvas, text) {
  Object.assign(canvas, { width: 520, height: 112 });
  const g = canvas.getContext('2d'), [digits, letters, region] = text.split(' ');
  g.fillStyle = '#f8f8f4';
  g.fillRect(0, 0, 520, 112);
  g.strokeStyle = g.fillStyle = '#14151b';
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(5, 5, 510, 102, 12);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(414, 6);
  g.lineTo(414, 106);
  g.stroke();
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.font = 'bold 78px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  g.fillText(digits, 144, 61, 122);
  g.fillText(letters, 308, 61, 184);
  g.font = 'bold 70px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  g.fillText(region, 464, 61, 84);
  g.fillStyle = '#17a3b5';
  g.fillRect(18, 22, 50, 30);
  g.fillStyle = '#ffd23c';
  g.beginPath();
  g.arc(44, 34, 7, 0, 7);
  g.fill();
  g.fillRect(21, 24, 3, 26);
  g.beginPath();
  g.ellipse(44, 45, 13, 3, 0, 0, 7);
  g.fill();
  g.fillStyle = '#14151b';
  g.font = 'bold 26px Arial, sans-serif';
  g.fillText('KZ', 43, 77);
}
const plates = new Map();
function plateMaterial(text) {
  if (!plates.has(text)) {
    const canvas = document.createElement('canvas');
    drawPlate(canvas, text);
    const map = new THREE.CanvasTexture(canvas);
    Object.assign(map, { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 4 });
    plates.set(text, new THREE.MeshStandardMaterial({ map, roughness: 0.5, envMapIntensity: 0.4 }));
  }
  return plates.get(text);
}

// ---------- модели (tools/build_cars.py) ----------
const kits = new Map();
export async function loadCars() {
  if (kits.size) return;
  const { scene } = await new GLTFLoader().loadAsync('models/cars.glb');
  scene.updateMatrixWorld(true);
  for (const node of [...scene.children]) kits.set(node.name, /_lo$/.test(node.name) ? melt(node) : node);
  scene.traverse((o) => {
    const m = o.isMesh && o.material;
    if (!m) return;
    m.envMapIntensity = { car_glass: 1.5, chrome: 1.3, gloss: 1.2, lens: 1.6 }[m.name] ?? 1;
    if (m.transparent) m.depthWrite = false;
  });
}
// для потока: всё, что не краска, огни и номер, сливается в два куска — матовый и глянцевый
function melt(node) {
  const parts = new Map();
  node.traverse((o) => {
    if (!o.isMesh || o.material.name === 'lens') return;
    const { name, color, roughness } = o.material, own = name === 'paint' || GLOW[name];
    const kind = own ? name : /^plate/.test(name) ? 'plate' : roughness < 0.3 ? 'gloss' : 'matte';
    const from = o.geometry.attributes, n = from.position.count, geo = new THREE.BufferGeometry();
    const copy = (src, size, tint) => {
      const out = new Float32Array(n * size);
      for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = (src ? src.getComponent(i, c) : 1) * (tint ? tint[c] : 1);
      return new THREE.BufferAttribute(out, size);
    };
    geo.setAttribute('position', copy(from.position, 3));
    geo.setAttribute('normal', copy(from.normal, 3));
    if (kind === 'plate') geo.setAttribute('uv', copy(from.uv, 2));
    else geo.setAttribute('color', copy(from.color, 3, own ? null : color.toArray()));
    geo.setIndex(o.geometry.index.clone());
    geo.applyMatrix4(o.matrixWorld);
    if (!parts.has(kind)) parts.set(kind, { source: o.material, list: [] });
    parts.get(kind).list.push(geo);
  });
  const root = new THREE.Group();
  for (const [kind, { source, list }] of parts) {
    const material = kind === 'gloss' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.3 })
      : kind === 'matte' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }) : source;
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    if (kind === 'plate') mesh.name = 'plate';
    root.add(mesh);
  }
  return root;
}

let shared = null;
function common() {
  if (shared) return shared;
  const glow = glowTexture();
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 128 });
  const g = canvas.getContext('2d');
  g.filter = 'blur(7px)';
  g.fillStyle = '#000';
  g.fillRect(14, 16, 36, 96);
  const sprite = (color) => new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  return (shared = {
    shadow: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.6, depthWrite: false }),
    shadowGeo: new THREE.PlaneGeometry(3.2, 6.6).rotateX(-Math.PI / 2),
    beam: new THREE.MeshBasicMaterial({ map: glow, color: 0x8d8468, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    beamGeo: new THREE.PlaneGeometry(7, 17).rotateX(-Math.PI / 2),
    head: sprite(0xdfe9ff), tail: sprite(0xb00a0a), stop: sprite(0xff2a2a), turn: sprite(0xff8a14),
  });
}

export function makeCar(kind, color, { full = false, plate = '777 KZT 02', rich = full } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), fit = FIT[kind], use = common();
  body.add(kits.get(full ? CARS[kind].model : `${CARS[kind].model}_lo`).clone());
  const lamps = [], signs = [];
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const { name } = o.material;
    if (name === 'paint') o.material = paintMaterial(color, rich);
    else if (GLOW[name]) lamps.push({ mesh: o, source: o.material, power: -1 });
    else if (o.name === 'plate' || /^plate/.test(name)) signs.push(o);
  });
  const sign = (text) => { for (const o of signs) o.material = plateMaterial(text); };
  sign(plate);
  root.add(body);
  const shadow = new THREE.Mesh(use.shadowGeo, use.shadow);
  shadow.position.y = 0.1;
  root.add(shadow);
  const beam = new THREE.Mesh(use.beamGeo, use.beam);
  beam.position.set(0, 0.12, fit.nose + 7.5);
  beam.visible = false;
  if (!full) root.add(beam);

  const wheels = [[1, fit.front], [-1, fit.front], [1, fit.rear], [-1, fit.rear]].map(([side, z]) => {
    const hub = new THREE.Group(), turn = new THREE.Group(), spin = new THREE.Group();
    hub.position.set(side * fit.x, 0.352 * fit.wheel, z);
    turn.rotation.y = side > 0 ? 0 : Math.PI; // диск смотрит наружу
    spin.add(kits.get(full ? fit.tyre : 'wheel_lo').clone());
    spin.scale.setScalar(fit.wheel);
    spin.traverse((o) => (o.castShadow = true));
    root.add(hub.add(turn.add(spin)));
    return { hub, spin, side, front: z > 0 };
  });

  // сияние вокруг ламп
  const halo = (material, x, y, z, size) => {
    const s = new THREE.Sprite(material);
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    s.visible = false;
    body.add(s);
    return s;
  };
  const both = (material, y, z, size, x = fit.lampX) => [-1, 1].map((s) => halo(material, s * x, y, z, size));
  const halos = { head: both(use.head, fit.lampY, fit.nose + 0.12, 1.1), tail: both(use.tail, fit.backY, fit.tail - 0.12, 0.9, fit.backX), stop: both(use.stop, fit.backY, fit.tail - 0.14, 0.9, fit.backX) };
  const turns = [LEFT, RIGHT].map((bit, i) => [bit, [halo(use.turn, (i ? -1 : 1) * (fit.lampX + 0.12), fit.lampY, fit.nose, 0.5), halo(use.turn, (i ? -1 : 1) * (fit.backX + 0.1), fit.backY - 0.06, fit.tail - 0.14, 0.5)]]);

  return {
    root, body, wheels, kind, plate: sign,
    // mask — что включено; blink — сейчас ли фаза, когда поворотники горят
    lights(mask, blink, night) {
      for (const l of lamps) {
        const [bit] = GLOW[l.source.name];
        const turn = bit === LEFT || bit === RIGHT;
        let power = mask & bit && (!turn || blink) ? 1 : 0;
        if (bit === BRAKE && !power && mask & HEAD) power = 0.3;
        if (l.power !== power) l.mesh.material = lampMaterial(l.source, (l.power = power));
      }
      const on = (list, v) => list.forEach((s) => (s.visible = v));
      const lit = !!(mask & HEAD);
      on(halos.head, lit && night > 0.15);
      on(halos.tail, lit && night > 0.15 && !(mask & BRAKE));
      on(halos.stop, !!(mask & BRAKE));
      for (const [bit, list] of turns) on(list, !!(mask & bit) && blink);
      beam.visible = lit && night > 0.3;
    },
    roll(distance, steer) {
      for (const w of wheels) {
        w.spin.rotation.x += (w.side * distance) / (0.352 * fit.wheel);
        if (w.front) w.hub.rotation.y = -steer * 0.5;
      }
    },
  };
}

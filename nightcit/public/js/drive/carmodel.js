// Машина на экране: кузов из Blender, колёса, фары, поворотники, номер и тень
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS } from './physics.js';
import { bulbs, glow, plan, winkMaterial } from './lamps.js';
import { glowTexture } from './streets.js';

export const LEFT = 1, RIGHT = 2, HEAD = 4, BRAKE = 8, BACK = 16, HORN = 32; // огни одним числом: так они уходят по сети
export const FIT = {
  kuzet: { cowl: 1.0, x: 0.8, front: 1.48, rear: -1.345, wheel: 1, tyre: 'wheel_steel', eye: [0.37, 1.15, 0.08], nose: 2.44, tail: -2.44, lampY: 0.68, lampX: 0.7, backY: 0.9, backX: 0.72, pipe: 0.6 },
  arlan: { cowl: 1.0, x: 0.8, front: 1.48, rear: -1.345, wheel: 1, tyre: 'wheel_wing', eye: [0.37, 1.15, 0.08], nose: 2.44, tail: -2.44, lampY: 0.68, lampX: 0.7, backY: 0.9, backX: 0.72, pipe: 0.6 },
  sultan: { cowl: 0.98, x: 0.83, front: 1.7, rear: -1.47, wheel: 1.05, tyre: 'wheel_blade', eye: [0.38, 1.17, -0.3], nose: 2.6, tail: -2.6, lampY: 0.7, lampX: 0.72, backY: 0.9, backX: 0.75, pipe: 0.62 },
  altai: { cowl: 1.38, x: 0.89, front: 1.72, rear: -1.35, wheel: 1.225, tyre: 'wheel_mono', eye: [0.41, 1.62, 0], nose: 2.69, tail: -2.69, lampY: 1.04, lampX: 0.82, backY: 1.05, backX: 0.9, pipe: 0.66 },
  dauyl: { cowl: 0.58, x: 0.845, front: 1.41, rear: -1.37, wheel: 1.02, tyre: 'wheel_six', eye: [0.38, 1.07, -0.34], nose: 2.345, tail: -2.345, lampY: 0.64, lampX: 0.72, backY: 0.8, backX: 0.75, pipe: 0.5 },
  barys: { cowl: 0.98, x: 0.8, front: 1.5, rear: -1.45, wheel: 1, tyre: 'wheel_sport', eye: [0.38, 1.13, 0.12], nose: 2.42, tail: -2.42, lampY: 0.63, lampX: 0.66, backY: 0.84, backX: 0.72 },
  tulpar: { cowl: 0.98, x: 0.84, front: 1.46, rear: -1.42, wheel: 1.12, tyre: 'wheel_suv', eye: [0.4, 1.55, 0.1], nose: 2.42, tail: -2.42, lampY: 0.92, lampX: 0.79, backY: 1.03, backX: 0.84 },
  qaisar: { cowl: 0.88, x: 0.8, front: 1.47, rear: -1.42, wheel: 1.2, tyre: 'wheel_block', eye: [0.39, 1.6, 0.02], nose: 2.4, tail: -2.46, lampY: 0.99, lampX: 0.69, backY: 0.88, backX: 0.73, pipe: 0.92 },
  jorga: { cowl: 0.96, x: 0.8, front: 1.345, rear: -1.345, wheel: 1.05, tyre: 'wheel_fork', eye: [0.38, 1.36, 0.08], nose: 2.3, tail: -2.35, lampY: 0.87, lampX: 0.75, backY: 1.0, backX: 0.72, pipe: 0.6 },
  naizagai: { cowl: 1.01, x: 0.79, front: 1.4375, rear: -1.4375, wheel: 1.0, tyre: 'wheel_aero', eye: [0.37, 1.12, 0.05], nose: 2.32, tail: -2.44, lampY: 0.64, lampX: 0.72, backY: 0.88, backX: 0.74 },
  tarlan: { cowl: 0.81, x: 0.685, front: 1.36, rear: -1.064, wheel: 0.853, tyre: 'wheel_steel', eye: [0.33, 1.13, 0.08], nose: 2.14, tail: -2.14, lampY: 0.665, lampX: 0.49, backY: 0.73, backX: 0.52, pipe: 0.42 },
  sunqar: { cowl: 0.78, x: 0.725, front: 1.38, rear: -1.32, wheel: 0.935, tyre: 'wheel_classic', eye: [0.35, 1.08, 0.08], nose: 2.3, tail: -2.3, lampY: 0.645, lampX: 0.66, backY: 0.77, backX: 0.66 },
  samal: { cowl: 0.98, x: 0.75, front: 1.25, rear: -1.22, wheel: 0.935, tyre: 'wheel_sport', eye: [0.35, 1.18, 0.1], nose: 2.0, tail: -1.98, lampY: 0.69, lampX: 0.66, backY: 0.93, backX: 0.62 },
  qyran: { cowl: 1.72, x: 0.975, front: 1.486, rear: -1.314, wheel: 1.09, tyre: 'wheel_qyran', eye: [0.38, 0.98, 0.05], nose: 2.42, tail: -1.94, lampY: 0.655, lampX: 0.66, backY: 0.96, backX: 0.5 },
};

const GLOW = { headlight: [HEAD, 0xf4f8ff, 2.4], taillight: [BRAKE, 0xff0a04, 1.9], indicator_l: [LEFT, 0xff8a14, 3], indicator_r: [RIGHT, 0xff8a14, 3], reverse_light: [BACK, 0xffffff, 2] };
const BEACON = { beacon_r: 0xff1408, beacon_b: 0x1238ff }; // маячки патруля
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
function beaconMaterial(source, on) {
  const k = `${source.name}:${on}`;
  if (!cache.has(k)) cache.set(k, Object.assign(source.clone(), { emissive: new THREE.Color(BEACON[source.name]), emissiveIntensity: on ? 7 : 0.12 }));
  return cache.get(k);
}
function wink(source, kind, mine) {
  const k = `${source.name}:wink:${bulbs(kind)}:${mine}`;
  if (!cache.has(k)) cache.set(k, winkMaterial(source, kind, mine));
  return cache.get(k);
}
// краска: цветной металлик под слоем лака; в потоке — попроще
function paintMaterial(color, rich) {
  const k = `paint:${color}:${rich}`;
  if (!cache.has(k)) {
    const look = { color: new THREE.Color(color), vertexColors: true, metalness: 0.5, roughness: rich ? 0.2 : 0.18, envMapIntensity: 1.35 };
    cache.set(k, rich ? new THREE.MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.015 }) : new THREE.MeshStandardMaterial(look));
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
const kits = new Map(), asked = new Map();
const GLASS = new THREE.MeshStandardMaterial({ name: 'car_glass', color: 0x0b0f14, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 1.6 });
// каждый файл скачивается один раз и только тогда, когда понадобился
function load(file, melted = false) {
  if (!asked.has(file)) {
    const job = new GLTFLoader().loadAsync(`models/cars/${file}.glb`).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      for (const node of [...scene.children]) if (!kits.has(node.name)) kits.set(node.name, melted && node.name.startsWith('car_') ? melt(node) : node);
      scene.traverse((o) => {
        const m = o.isMesh && o.material;
        if (!m) return;
        m.envMapIntensity = { car_glass: 1.5, chrome: 1.3, gloss: 1.2, lens: 1.6, lining: 0.4, seat: 0.5, leather: 0.6, dash_soft: 0.5, dash_low: 0.4, piano: 0.8 }[m.name] ?? 1;
        if (m.transparent) m.depthWrite = false;
      });
    });
    job.catch(() => asked.delete(file)); // сеть пропала — в следующий раз спросим снова
    asked.set(file, job);
  }
  return asked.get(file);
}
export const loadCars = () => Promise.all([load('flow', true), load('patrol', true)]); // простые модели для потока, все сразу
export const loadCar = (kind) => load(kind); // подробная модель своей машины
export const hasCar = (kind) => kits.has(CARS[kind].model) && kits.has(FIT[kind].tyre);

// салон: приборы и карта — живые холсты, цвет кожи — как у машины
const HIDES = { qaisar: 0x2a2522, jorga: 0x232327, naizagai: 0xa8794c, tarlan: 0x7a4a2c, arlan: 0x8a5a34, sultan: 0xa8733f, dauyl: 0x7d1015, altai: 0x17171a, qyran: 0x1b1b1f, barys: 0x1c1c20, tulpar: 0x4a4038, sunqar: 0x3b3b40, samal: 0x2b3038 };
export async function makeCockpit(kind, dials, map, mirrors) {
  await load('cockpit');
  const root = new THREE.Group(), wheel = new THREE.Group(), tilt = new THREE.Group();
  root.add(kits.get('cockpit').clone());
  wheel.add(kits.get('steering').clone());
  tilt.position.set(0, -0.425, 0.52);
  tilt.rotation.x = -0.36;
  root.add(tilt.add(wheel));
  root.traverse((o) => {
    if (!o.isMesh) return;
    const { name } = o.material;
    if (name === 'seat') o.material = Object.assign(o.material.clone(), { color: new THREE.Color(HIDES[kind] ?? 0x222226) });
    if (o.material.emissive && o.material.color.g < 0.4 && !/^screen_/.test(name)) { // мягкая подсветка: ночью салон не должен пропадать
      o.material = o.material.clone();
      o.material.emissive.copy(o.material.color);
      o.material.emissiveIntensity = 0.8;
    }
    if (name === 'screen_dash') o.material = new THREE.MeshBasicMaterial({ map: dials, toneMapped: false });
    if (name === 'screen_map') o.material = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  });
  mirrors.hang(root, { left: kits.get('mirror_left').clone(), right: kits.get('mirror_right').clone(), mid: kits.get('mirror_mid').clone() });
  return { root, wheel };
}

// Вид из салона: от кузова остаётся то, что перед стеклом, — капот, крылья, кромки, эмблемы. Срез ровный, под ним тёмный желоб.
const SKIRT = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9, side: THREE.DoubleSide });
function bonnet(body, fit, paint, cut, lean) {
  const root = new THREE.Group(), away = new THREE.Matrix4(), tops = new Map();
  body.updateWorldMatrix(true, true);
  away.copy(body.matrixWorld).invert();
  body.traverse((o) => {
    const name = o.isMesh && !o.isInstancedMesh ? o.material.name : '';
    if (!o.isMesh || o.userData.cut || GLOW[name] || /glass|lens|cabin|leather|plate/.test(name) || !o.geometry.index || !o.geometry.attributes.normal) return;
    const m = new THREE.Matrix4().multiplyMatrices(away, o.matrixWorld), turn = new THREE.Matrix3().getNormalMatrix(m), a = o.geometry.attributes, idx = o.geometry.index;
    const v = new THREE.Vector3(), all = [], out = [], own = o.material === paint;
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(m);
      const row = [v.x, v.y, v.z];
      v.fromBufferAttribute(a.normal, i).applyMatrix3(turn).normalize();
      row.push(v.x, v.y, v.z, a.color?.getX(i) ?? 1, a.color?.getY(i) ?? 1, a.color?.getZ(i) ?? 1);
      all.push(row);
    }
    for (let t = 0; t < idx.count; t += 3) {
      const tri = [all[idx.getX(t)], all[idx.getX(t + 1)], all[idx.getX(t + 2)]];
      if (Math.max(...tri.map((q) => q[2])) <= cut || tri.some((q) => Math.abs(q[0]) > fit.x + 0.17)) continue; // зеркала снаружи не нужны
      const kept = []; // отрезаем по линии стекла
      for (let i = 0; i < 3; i++) {
        const p = tri[i], q = tri[(i + 1) % 3];
        if (p[2] > cut) kept.push(p);
        if (p[2] > cut !== q[2] > cut) kept.push(p.map((k, c) => k + ((q[c] - k) * (cut - p[2])) / (q[2] - p[2])));
      }
      for (let i = 2; i < kept.length; i++) out.push(kept[0], kept[i - 1], kept[i]);
    }
    if (!out.length) return;
    const geo = new THREE.BufferGeometry(), take = (from) => new THREE.BufferAttribute(new Float32Array(out.flatMap((q) => [q[from], q[from + 1], q[from + 2]])), 3);
    geo.setAttribute('position', take(0));
    geo.setAttribute('normal', take(3));
    geo.setAttribute('color', take(6));
    if (own) for (const q of out) if (q[2] < cut + 0.12) {
      const k = Math.round(q[0] / 0.05);
      tops.set(k, Math.max(tops.get(k) ?? 0, q[1]));
    }
    // краску приглушаем: вскользь лак отражает одно небо, и капот кажется прозрачным
    root.add(new THREE.Mesh(geo, own ? Object.assign(o.material.clone(), { envMapIntensity: 0.95, clearcoatRoughness: 0.3 }) : o.material));
  });
  const cols = [...tops].sort((a, b) => a[0] - b[0]), wall = [];
  for (let i = 1; i < cols.length; i++) {
    const [[k0, y0], [k1, y1]] = [cols[i - 1], cols[i]], x0 = k0 * 0.05, x1 = k1 * 0.05;
    for (const [ya, yb, z0, z1] of [[0.002, -0.05, cut, cut - 0.09], [-0.05, -0.6, cut - 0.09, cut - 0.09]])
      wall.push(x0, y0 + ya, z0, x1, y1 + ya, z0, x1, y1 + yb, z1, x0, y0 + ya, z0, x1, y1 + yb, z1, x0, y0 + yb, z1);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(wall), 3));
  geo.computeVertexNormals();
  for (const o of root.children) o.userData.cut = true;
  if (!lean) return root;
  root.add(new THREE.Mesh(geo, SKIRT));
  // С места водителя капот виден почти с ребра. Чуть наклоняем его: дальний край выше, ближний у самой панели
  const mid = (at) => Math.max(...cols.filter(([k]) => Math.abs(k * 0.05 - fit.eye[0]) < 0.12).map((c) => c[1]), 0) || at;
  const eye = fit.eye[1] + RISE, near = mid(eye - 0.3), far = fit.nose - 0.2, slope = (z, a) => eye - Math.tan(a) * (z - fit.eye[2]);
  const tip = peak(root, far, fit.eye[0]), low = Math.min(0, slope(cut, 0.243) - near), high = Math.max(0, slope(far, 0.142) - tip), k = (high - low) / (far - cut);
  root.matrix.set(1, 0, 0, 0, 0, 1, k, low - k * cut, 0, 0, 1, 0, 0, 0, 0, 1);
  root.matrixAutoUpdate = false;
  return root;
}
export const RISE = 0.06; // глаза в игре чуть выше, чем в настоящей машине
function peak(root, z, x) { // высота капота в этом месте
  let top = 0;
  for (const { geometry: { attributes: { position: p } } } of root.children) for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 0.12 && Math.abs(p.getX(i) - x) < 0.12) top = Math.max(top, p.getY(i));
  return top;
}
// для потока: всё, что не краска, огни и номер, сливается в два куска — матовый и глянцевый
function melt(node) {
  const parts = new Map();
  node.traverse((o) => {
    if (!o.isMesh || o.material.name === 'lens') return;
    const { name, color, roughness } = o.material, own = name === 'paint' || GLOW[name] || BEACON[name];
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
  const spot = glowTexture();
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 128 });
  const g = canvas.getContext('2d');
  g.filter = 'blur(7px)';
  g.fillStyle = '#000';
  g.fillRect(14, 16, 36, 96);
  return (shared = {
    shadow: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.6, depthWrite: false }),
    shadowGeo: new THREE.PlaneGeometry(3.2, 6.6).rotateX(-Math.PI / 2),
    beam: new THREE.MeshBasicMaterial({ map: spot, color: 0x8d8468, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    beamGeo: new THREE.PlaneGeometry(7, 17).rotateX(-Math.PI / 2),
    amber: new THREE.MeshBasicMaterial({ map: spot, color: 0x8a3c04, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    amberGeo: new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
  });
}

// колёса всех чужих машин одним махом: вместо двенадцати вызовов на машину — три на весь поток
export function createWheels(scene, limit = 240) {
  const parts = [], at = new THREE.Matrix4();
  kits.get('wheel_lo').traverse((o) => {
    if (!o.isMesh) return;
    const mesh = Object.assign(new THREE.InstancedMesh(o.geometry, o.material, limit), { frustumCulled: false, count: 0, castShadow: true });
    parts.push({ mesh, own: new THREE.Matrix4().copy(kits.get('wheel_lo').matrixWorld).invert().multiply(o.matrixWorld).premultiply(kits.get('wheel_lo').matrix) });
    scene.add(mesh);
  });
  let n = 0;
  return {
    begin() { n = 0; },
    add({ root, wheels }) {
      if (!root.visible) return;
      root.updateMatrixWorld();
      for (const w of wheels) {
        if (n >= limit) return;
        for (const { mesh, own } of parts) mesh.setMatrixAt(n, at.multiplyMatrices(w.spin.matrixWorld, own));
        n++;
      }
    },
    end() {
      for (const { mesh } of parts) {
        mesh.count = n;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// высота крыши над водителем: сюда ставится фонарь такси
const roofs = new Map();
export function roofOf(kind) {
  if (!roofs.has(kind)) {
    const z = FIT[kind].eye[2] - 0.3, v = new THREE.Vector3();
    let top = 1.2;
    const kit = kits.get(`${CARS[kind].model}_lo`);
    kit.updateMatrixWorld(true);
    kit.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (Math.abs(v.x) < 0.5 && Math.abs(v.z - z) < 0.5) top = Math.max(top, v.y);
      }
    });
    roofs.set(kind, [top, z]);
  }
  return roofs.get(kind);
}

export function makeCar(kind, color, { full = false, plate = '777 KZT 02', rich = full, pooled = false } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), fit = FIT[kind], use = common();
  const kit = full ? CARS[kind].model : `${CARS[kind].model}_lo`, lit = plan(kit, kits.get(kit));
  body.add(kits.get(kit).clone());
  const front = {};
  const lamps = [], signs = [], beacons = [], skin = [], rest = [], glowing = new THREE.Group();
  body.add(glowing);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const { name } = o.material;
    (name === 'paint' ? skin : rest).push(o);
    if (name === 'paint') o.material = paintMaterial(color, rich);
    else if (name === 'car_glass' && full && kind !== 'qyran') {
      o.material = GLASS; // за стеклом виден салон
      o.castShadow = false;
    }
    else if (GLOW[name]) lamps.push({ mesh: o, source: o.material, power: -1 });
    else if (BEACON[name]) beacons.push([o, o.material, name === 'beacon_r']);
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
    if (!pooled) spin.add(kits.get(full ? fit.tyre : 'wheel_lo').clone()); // у потока колёса общие: createWheels
    spin.scale.setScalar(fit.wheel);
    spin.traverse((o) => (o.castShadow = true));
    root.add(hub.add(turn.add(spin)));
    return { hub, spin, side, front: z > 0 };
  });

  // сияние на каждой лампе; ночью поворотник ещё и подсвечивает дорогу рядом
  const shine = Object.fromEntries(['head', 'tail', 'stop', 'back', 'left', 'right'].filter((k) => lit[k]).map((k) => {
    const o = glow(k === 'left' || k === 'right' ? 'turn' : k, lit[k], { bulb: bulbs(kind), mine: full });
    glowing.add(o);
    return [k, o];
  }));
  const pools = !full ? [] : [LEFT, RIGHT].flatMap((bit) => [fit.nose - 0.1, fit.tail + 0.1].map((z) => {
    const o = new THREE.Mesh(use.amberGeo, use.amber);
    o.position.set((bit === LEFT ? 1 : -1) * (fit.x + 0.35), 0.13, z);
    o.visible = false;
    root.add(o);
    return [bit, o];
  }));

  return {
    root, body, wheels, kind, plate: sign, full,
    // из салона и с капота виден только капот
    inner(on, seat = true) {
      const which = seat ? 'seat' : 'hood';
      // из салона срез — не ближе дальнего края панели, с капота — у самого стекла
      if (on && !front[which]) body.add((front[which] = bonnet(body, fit, skin[0]?.material, seat ? Math.max(fit.cowl, fit.eye[2] + 1.16) : fit.cowl, seat)));
      for (const k in front) front[k].visible = on && k === which;
      for (const o of rest) o.visible = !on;
      for (const o of skin) o.visible = !on;
      glowing.visible = !on;
      for (const w of wheels) w.hub.visible = !on;
    },
    // для бокового зеркала: только свой борт с окнами, без салона, колёс и огней
    flank(on) {
      for (const o of skin) o.visible = on;
      for (const o of rest) if (o.material.name === 'car_glass') o.visible = on;
      if (front.seat) front.seat.visible = !on;
    },
    // mask — что включено; мигание идёт само (lamps.js), blink нужен только пятну света на дороге
    lights(mask, night, blink = false) {
      for (const l of lamps) {
        const [bit] = GLOW[l.source.name], turn = bit === LEFT || bit === RIGHT;
        let power = mask & bit ? 1 : 0;
        if (bit === BRAKE && !power && mask & HEAD) power = 0.3;
        if (l.power !== power) l.mesh.material = turn && power ? wink(l.source, kind, full) : lampMaterial(l.source, power);
        l.power = power;
      }
      const lit = !!(mask & HEAD), show = (k, v) => shine[k] && (shine[k].visible = !!v);
      show('head', lit && night > 0.15);
      show('tail', lit && night > 0.15 && !(mask & BRAKE));
      show('stop', mask & BRAKE);
      show('back', mask & BACK);
      show('left', mask & LEFT);
      show('right', mask & RIGHT);
      for (const [bit, o] of pools) o.visible = blink && !!(mask & bit) && night > 0.3;
      beam.visible = lit && night > 0.3;
    },
    // маячки: красный и синий вспыхивают по очереди двойными вспышками; null — выключены. Возвращает, какой горит
    beacon(t) {
      const p = t === null ? -1 : (t % 0.72) / 0.72, red = p >= 0 && p < 0.5, flash = p >= 0 && (p % 0.5) % 0.17 < 0.1 && p % 0.5 < 0.34;
      for (const [o, source, isRed] of beacons) o.material = beaconMaterial(source, flash && isRed === red);
      return flash ? (red ? 'red' : 'blue') : null;
    },
    roll(distance, steer) {
      for (const w of wheels) {
        w.spin.rotation.x += (w.side * distance) / (0.352 * fit.wheel);
        if (w.front) w.hub.rotation.y = -steer * 0.5;
      }
    },
  };
}

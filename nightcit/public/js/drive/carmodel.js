// Машина на экране: кузов из Blender, колёса, фары, поворотники, номер и тень
import { createDriver } from './driver.js';
import { dayInside, upholster } from './upholstery.js';
import * as THREE from 'three';
import { crumple, dimCards } from './crumple.js';
import { CRACK } from './glass.js';
import { press } from './dents.js';
import { pane } from './lacquer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CABINS } from './cabins.js';
import { CARS } from './physics.js';
import { hasLids, hinge, lined, room, slice, well } from './lids.js';
import { bulbs, glow, plan, rays, winkMaterial } from './lamps.js';
import { glowTexture } from './streets.js';
import { DROP, GLASS as SHADES, RAINBOW, SLOTS, STOCK, TYRES } from './tuning.js';

export const LEFT = 1, RIGHT = 2, HEAD = 4, BRAKE = 8, BACK = 16, HORN = 32, HIGH = 64, HOODUP = 128, BOOTUP = 256, DOORUP = 512; // огни одним числом: так они уходят по сети
// где у водителя таз: от глаз вниз и чуть назад
export const HIP = ({ eye: [x, y, z] }) => [x, y - 0.7, z - 0.1];
export const FIT = {
  kuzet: { cowl: 1.06, x: 0.811, front: 1.418, rear: -1.418, wheel: 0.924, tyre: 'wheel_oktasha', eye: [0.37, 1.14, 0.12], nose: 2.42, tail: -2.5, lampY: 0.77, pipe: 0.55 },
  kuzetk: { cowl: 1.06, x: 0.811, front: 1.418, rear: -1.418, wheel: 0.924, tyre: 'wheel_oktasha', eye: [0.37, 1.14, 0.12], nose: 2.42, tail: -2.5, lampY: 0.75, pipe: 0.6 },
  medik: { cowl: 1.5, x: 0.83, front: 1.835, rear: -1.835, wheel: 1.017, tyre: 'wheel_medik', eye: [0.5, 1.78, 0.42], nose: 2.84, tail: -3.07, lampY: 0.88, pipe: 0.6 },
  bestik: { cowl: 1.06, x: 0.811, front: 1.418, rear: -1.418, wheel: 0.924, tyre: 'wheel_bestik', eye: [0.37, 1.14, 0.12], nose: 2.42, tail: -2.5, lampY: 0.75, pipe: 0.6 },
  // свои кузова: tools/build_gelik.py, build_trehsotka.py, build_cars.py
  tulpar: { cowl: 1.09, x: 0.779, front: 1.418, rear: -1.418, wheel: 1.115, tyre: 'wheel_tulpar', eye: [0.44, 1.54, 0.05], nose: 2.37, tail: -2.54, lampY: 1.0, pipe: 0.6 },
  qaisar: { cowl: 0.85, x: 0.815, front: 1.443, rear: -1.443, wheel: 1.108, tyre: 'wheel_qaisar', eye: [0.38, 1.6, 0], nose: 2.29, tail: -2.55, lampY: 0.91, pipe: 0.95 },
  altai: { cowl: 1.38, x: 0.89, front: 1.72, rear: -1.35, wheel: 1.225, tyre: 'wheel_mono', eye: [0.41, 1.62, 0], nose: 2.69, tail: -2.69, lampY: 1.04, pipe: 0.66 },
  // из открытых моделей: tools/build_open.py печатает эти числа
  qulan: { cowl: 1.08, x: 0.786, front: 1.391, rear: -1.391, wheel: 0.897, tyre: 'wheel_qulan', eye: [0.38, 1.2, 0.16], nose: 2.26, tail: -2.48, lampY: 0.74, pipe: 0.5 },
  dvadtsatka: { cowl: 1.04, x: 0.715, front: 1.34, rear: -1.34, wheel: 0.956, tyre: 'wheel_dvadtsatka', eye: [0.34, 1.11, 0.1], nose: 2.28, tail: -2.49, lampY: 0.67, pipe: 0.5 },
  sorokovka: { cowl: 1.18, x: 0.774, front: 1.377, rear: -1.377, wheel: 1.047, tyre: 'wheel_sorokovka', eye: [0.37, 1.19, 0.2], nose: 2.36, tail: -2.46, lampY: 0.74, pipe: 0.55 },
  korolla: { cowl: 1.34, x: 0.76, front: 1.354, rear: -1.354, wheel: 0.935, tyre: 'wheel_korolla', eye: [0.38, 1.27, 0.07], nose: 2.34, tail: -2.29, lampY: 0.74, pipe: 0.5 },
  rafik: { cowl: 1.21, x: 0.78, front: 1.344, rear: -1.344, wheel: 1.059, tyre: 'wheel_rafik', eye: [0.41, 1.44, -0.09], nose: 2.28, tail: -2.32, lampY: 0.85, pipe: 0.55 },
  kruzak: { cowl: 1.09, x: 0.773, front: 1.408, rear: -1.408, wheel: 1.107, tyre: 'wheel_kruzak', eye: [0.44, 1.54, 0.05], nose: 2.36, tail: -2.59, lampY: 0.95, pipe: 0.6 },
  kobalt: { cowl: 1.26, x: 0.728, front: 1.358, rear: -1.358, wheel: 0.913, tyre: 'wheel_kobalt', eye: [0.29, 1.17, 0.15], nose: 2.22, tail: -2.27, lampY: 0.66, pipe: 0.5 },
  onix: { cowl: 1.19, x: 0.761, front: 1.291, rear: -1.291, wheel: 0.895, tyre: 'wheel_onix', eye: [0.37, 1.29, 0.02], nose: 2.15, tail: -2.31, lampY: 0.72, pipe: 0.5 },
  malibu: { cowl: 1.16, x: 0.804, front: 1.427, rear: -1.427, wheel: 0.94, tyre: 'wheel_malibu', eye: [0.39, 1.15, 0.2], nose: 2.45, tail: -2.49, lampY: 0.65, pipe: 0.6 },
  jetpis: { cowl: 1.16, x: 0.766, front: 1.41, rear: -1.41, wheel: 0.95, tyre: 'wheel_jetpis', eye: [0.39, 1.15, 0.2], nose: 2.41, tail: -2.5, lampY: 0.72, pipe: 0.63 },
  sonata: { cowl: 1.14, x: 0.823, front: 1.424, rear: -1.424, wheel: 0.924, tyre: 'wheel_sonata', eye: [0.38, 1.14, 0.17], nose: 2.42, tail: -2.53, lampY: 0.53, pipe: 0.65 },
  lexa: { cowl: 1.18, x: 0.781, front: 1.436, rear: -1.436, wheel: 0.967, tyre: 'wheel_lexa', eye: [0.39, 1.15, 0.2], nose: 2.42, tail: -2.56, lampY: 0.72, pipe: 0.64 },
  nexia: { cowl: 0.88, x: 0.716, front: 1.25, rear: -1.25, wheel: 0.863, tyre: 'wheel_nexia', eye: [0.35, 1.13, 0], nose: 2.2, tail: -2.34, lampY: 0.63, pipe: 0.45 },
  matiz: { cowl: 1.08, x: 0.639, front: 1.173, rear: -1.173, wheel: 0.776, tyre: 'wheel_matiz', eye: [0.35, 1.21, -0.1], nose: 1.84, tail: -1.67, lampY: 0.7, pipe: 0.4 },
  akcent: { cowl: 0.86, x: 0.72, front: 1.208, rear: -1.208, wheel: 0.851, tyre: 'wheel_akcent', eye: [0.34, 1.1, -0.02], nose: 2.04, tail: -2.21, lampY: 0.65, pipe: 0.45 },
  zhiga: { cowl: 0.77, x: 0.696, front: 1.214, rear: -1.214, wheel: 0.81, tyre: 'wheel_zhiga', eye: [0.32, 1.2, 0.05], nose: 1.87, tail: -2.3, lampY: 0.66, pipe: 0.42 },
  semerka: { cowl: 1.04, x: 0.834, front: 1.612, rear: -1.612, wheel: 0.97, tyre: 'wheel_semerka', eye: [0.39, 1.28, 0.04], nose: 2.46, tail: -2.76, lampY: 0.68, pipe: 0.62 },
  ikspyat: { cowl: 0.98, x: 0.756, front: 1.416, rear: -1.416, wheel: 1.057, tyre: 'wheel_ikspyat', eye: [0.39, 1.38, 0.06], nose: 2.29, tail: -2.38, lampY: 0.83, pipe: 0.55 },
  eshka: { cowl: 0.87, x: 0.803, front: 1.435, rear: -1.435, wheel: 0.937, tyre: 'wheel_eshka', eye: [0.38, 1.25, 0.03], nose: 2.3, tail: -2.58, lampY: 0.66, pipe: 0.6 },
  tseshka: { cowl: 0.95, x: 0.739, front: 1.363, rear: -1.363, wheel: 0.911, tyre: 'wheel_tseshka', eye: [0.36, 1.17, 0.02], nose: 2.13, tail: -2.41, lampY: 0.65, pipe: 0.5 },
  oktasha: { cowl: 1.06, x: 0.703, front: 1.281, rear: -1.281, wheel: 0.865, tyre: 'wheel_oktasha', eye: [0.35, 1.13, 0.12], nose: 2.25, tail: -2.34, lampY: 0.65, pipe: 0.45 },
  chetverka: { cowl: 1.04, x: 0.741, front: 1.312, rear: -1.312, wheel: 0.922, tyre: 'wheel_chetverka', eye: [0.36, 1.1, 0.1], nose: 2.21, tail: -2.28, lampY: 0.64, pipe: 0.45 },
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
// краска: цветной металлик под слоем лака; в потоке — попроще. film — плёнка поверх: 1 мат, 2 перламутр, 3 хром
const FILM = [{}, { metalness: 0.2, roughness: 0.62, envMapIntensity: 0.9 }, {}, { metalness: 1, roughness: 0.05, envMapIntensity: 1.7 }];
// Своя машина пачкается и бьётся: грязь ложится снизу вверх, царапины и вмятины — ближе к носу и корме.
// home переводит точку мира в координаты машины, поэтому узор едет вместе с ней
export const GRIME = { home: { value: new THREE.Matrix4() }, dirt: { value: 0 }, harm: { value: 0 }, snow: { value: new THREE.Vector2() }, crack: { value: new THREE.Vector4() } };
// стекло своей машины: после сильного удара по нему идут трещины
function shatterGlass(shader) {
  Object.assign(shader.uniforms, { uHome: GRIME.home, uCrack: GRIME.crack });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uHome; varying vec3 vOwn;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = (uHome * modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uCrack; varying vec3 vOwn;\n${CRACK}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  if (uCrack.z > 0.0 && vOwn.z * sign(uCrack.w) > 0.0) { float c = cracks((vOwn.xy - uCrack.xy) * vec2(1.0, 1.5), abs(uCrack.w)) * uCrack.z; diffuseColor = mix(diffuseColor, vec4(0.86, 0.92, 0.96, 0.95), c); }`);
}
function soil(shader) {
  Object.assign(shader.uniforms, { uHome: GRIME.home, uDirt: GRIME.dirt, uHarm: GRIME.harm, uSnow: GRIME.snow });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uHome; varying vec3 vOwn;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvOwn = (uHome * modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float uDirt, uHarm; uniform vec2 uSnow; varying vec3 vOwn;
float grain1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 side = vec2(vOwn.z + vOwn.x * 0.37, vOwn.y);
  float mud = grain1(side * vec2(4.0, 5.0)) * 0.5 + grain1(side * vec2(15.0, 12.0)) * 0.3 + grain1(side * 46.0) * 0.2, ends = smoothstep(0.9, 2.1, abs(vOwn.z));
  float cover = clamp(uDirt * (1.75 - 1.25 * smoothstep(0.2, 1.15, vOwn.y)) + (mud - 0.62) * (0.35 + uDirt) , 0.0, 1.0) * smoothstep(0.08, 0.45, uDirt) * 0.94;
  float scar = smoothstep(0.7, 0.78, grain1(vec2(side.x * 2.2 + side.y * 9.0, side.y * 58.0 - side.x * 6.0))) * smoothstep(0.55 - 0.3 * uHarm, 0.75 - 0.3 * uHarm, grain1(side * vec2(1.7, 2.6) + 5.0)) * smoothstep(0.05, 0.5, uHarm) * (0.3 + 0.7 * ends);
  scar = max(scar, smoothstep(0.66, 0.74, grain1(side * vec2(3.4, 7.0) + 31.0) * 0.72 + grain1(side * 38.0) * 0.28) * smoothstep(0.3, 1.0, uHarm) * ends);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33)) > 0.22 ? 0.09 : 0.45), scar * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.24, 0.205) * (0.75 + mud * 0.6), cover);
  vec3 dent = (vec3(grain1(side * 2.6), grain1(side * 2.6 + 9.0), grain1(side * 2.6 + 19.0)) - 0.5) * uHarm * (0.3 + 1.3 * ends) + (vec3(grain1(side * 7.0), grain1(side * 7.0 + 5.0), grain1(side * 7.0 + 15.0)) - 0.5) * uHarm * uHarm * ends * 0.7;`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, max(cover, scar * 0.6));')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - cover;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  // снег: сверху лежит шапкой с рваным краем (uSnow.x), снизу набит из-под колёс и налип на корму (uSnow.y)
  float up = inverseTransformDirection(normal, viewMatrix).y, fleck = grain1(vOwn.xz * 9.0) * 0.45 + grain1(vOwn.xz * 27.0) * 0.35 + grain1(vOwn.xz * 71.0 + vOwn.y * 60.0) * 0.2;
  float cap = smoothstep(0.0, 0.16, uSnow.x * 1.25 - fleck * 0.75 - (1.0 - smoothstep(0.35, 0.92, up)) * 0.9) * step(0.55, vOwn.y);
  float pack = smoothstep(0.0, 0.2, uSnow.y * (1.45 - 1.5 * smoothstep(0.12, 0.95, vOwn.y) + 0.35 * smoothstep(1.7, 2.2, -vOwn.z)) - 0.25 - (grain1(side * vec2(7.0, 11.0)) * 0.6 + grain1(side * 31.0) * 0.4) * 0.8);
  float white = max(cap, pack * 0.94);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), white);
  roughnessFactor = mix(roughnessFactor, 0.92, white); metalnessFactor *= 1.0 - white; cover = max(cover, white);
  normal = normalize(normal + dent * (1.0 - white) + (vec3(grain1(vOwn.xz * 40.0), grain1(vOwn.zy * 40.0), grain1(vOwn.xy * 40.0)) - 0.5) * 0.5 * white);`)
    .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n  clearcoatNormal = normalize(clearcoatNormal + dent);\n#endif')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n  material.clearcoat *= 1.0 - cover;\n#endif');
}
function paintMaterial(color, rich, film = 0, mine = false) {
  const k = `paint:${color}:${rich}:${film}:${mine}`;
  if (!cache.has(k)) {
    const look = { color: new THREE.Color(color), vertexColors: true, metalness: 0.5, roughness: rich ? 0.2 : 0.18, envMapIntensity: 1.35, ...FILM[film] };
    const m = rich && film % 2 === 0 ? new THREE.MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.015 }) : new THREE.MeshStandardMaterial(look);
    if (film === 2) { // перламутр: чем сильнее поверхность отвёрнута, тем дальше уходит цвет
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float away = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.gbr, vec3(0.42, 0.12, 0.9), 0.5), smoothstep(0.12, 0.62, away));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.62, 0.6), smoothstep(0.6, 0.98, away) * 0.8);`);
      };
      m.customProgramCacheKey = () => 'pearl';
    }
    if (mine) {
      const pearl = film === 2 && m.onBeforeCompile;
      m.onBeforeCompile = (shader) => {
        soil(shader);
        if (pearl) pearl(shader);
      };
      m.customProgramCacheKey = () => `mine${film}`;
    }
    cache.set(k, m);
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
const GLASS = pane(new THREE.MeshStandardMaterial({ name: 'car_glass', color: 0x0b0f14, roughness: 0.03, metalness: 0, transparent: true, opacity: SHADES[0], depthWrite: false, envMapIntensity: 1.6 }));
// каждый файл скачивается один раз и только тогда, когда понадобился
function load(file, melted = false) {
  if (!asked.has(file)) {
    const job = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/cars/${file}.glb`).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      for (const node of [...scene.children]) if (!kits.has(node.name)) kits.set(node.name, melted && node.name.startsWith('car_') ? melt(node) : node);
      scene.traverse((o) => {
        const m = o.isMesh && o.material;
        if (!m) return;
        m.name = m.name.replace(/\.\d+$/, '');
        m.envMapIntensity = { car_glass: 1.5, chrome: 1.3, gloss: 1.2, lens: 1.6, lining: 0.4, seat: 0.5, leather: 0.6, dash_soft: 0.5, dash_low: 0.4, piano: 0.8, rest_seat: 0.5, rest_door: 0.5, rest_lining: 0.4 }[m.name] ?? 1;
        if (m.transparent) Object.assign(m, { depthWrite: false, forceSinglePass: true }); // без второго прохода по изнанке
      });
    });
    job.catch(() => asked.delete(file)); // сеть пропала — в следующий раз спросим снова
    asked.set(file, job);
  }
  return asked.get(file);
}
// Простые модели для потока лежат по одной на машину. Сначала скачиваются самые частые, остальные — когда машина уже едет.
const OFTEN = ['sorokovka', 'oktasha', 'kobalt', 'korolla', 'kruzak', 'zhiga', 'nexia', 'eshka'], light = (kind) => `${CARS[kind].model}_lo`;
export const loadFlow = (kind) => load(`flow/${kind}`, true);
export const loadCars = () => Promise.all([load('patrol', true), ...OFTEN.map(loadFlow)]);
export async function loadRest(pause) {
  for (const kind of Object.keys(CARS)) if (!kits.has(light(kind))) {
    await pause();
    await loadFlow(kind).catch(() => {}); // нет сети: вместо неё поедет похожая
  }
}
// какой машиной показать чужую: если её модели ещё нет — одной из частых
export function standIn(kind) {
  if (!CARS[kind]) return OFTEN[0];
  return kits.has(light(kind)) ? kind : OFTEN[[...kind].reduce((a, c) => a + c.charCodeAt(0), 0) % OFTEN.length];
}
export const loadCar = (kind, simple = false) => Promise.all([loadFlow(kind), simple ? null : load(kind)]); // своя машина: подробная — для вида, простая — чтобы мерить крепления
export const hasCar = (kind) => kits.has(CARS[kind].model) && kits.has(FIT[kind].tyre);

// салон: приборы и карта — живые холсты, цвет кожи — как у машины
const HIDES = { qulan: 0x2b2b30, qaisar: 0x2a2522, altai: 0x17171a, tulpar: 0x6b4a34, malibu: 0x8a5a34, jetpis: 0x6a4e38, sonata: 0xa9abb0, lexa: 0xb39a7c, bestik: 0x2a1416, ikspyat: 0x8a6a48, dvadtsatka: 0x6a675f, nexia: 0x55585c, akcent: 0x4a4d52, sorokovka: 0x80786c, oktasha: 0x2c2f35, chetverka: 0x3a3a3f };
const AMBER = { glow_amber: [0xff7426, 2.2], glow_red: [0xff2410, 2.4] };
// Деталь салона готовится один раз: сжатые координаты → метры, по ним ложится рисунок обивки.
// empty — убрать обрезки кресла там, где сидит сам водитель: они торчали бы перед глазами
function settled(name, empty = false, cut = null) {
  const kit = kits.get(name);
  if (kit.userData.settled) return kit.clone();
  const p = new THREE.Vector3(), turn = new THREE.Matrix3(), meshes = [];
  kit.updateMatrixWorld(true);
  kit.traverse((o) => o.isMesh && meshes.push(o));
  for (const o of meshes) {
    const { position, normal } = o.geometry.attributes, n = position.count, at = new Float32Array(n * 3), way = new Float32Array(n * 3), inside = new Uint8Array(n);
    turn.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3);
      inside[i] = Math.abs(p.x) < 0.29 && (p.z < 0 ? p.y < 0.1 && p.y > -0.8 && p.z > -1.05 : p.y < -0.12 && p.z < 0.33 && p.y > -0.6);
      p.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(way, i * 3);
    }
    o.geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    o.geometry.setAttribute('normal', new THREE.BufferAttribute(way, 3));
    if (cut?.[0]) { // обрывки задних дверей, стоек и дивана: на их место встаёт целый зад из tools/build_rest.py
      const [side, left, right] = cut, idx = o.geometry.index.array, keep = [];
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], x = (at[a] + at[b] + at[c]) / 3, z = -Math.max(at[a + 2], at[b + 2], at[c + 2]), glass = Math.min(at[a + 1], at[b + 1], at[c + 1]) > -0.3 && Math.max(at[a + 1], at[b + 1], at[c + 1]) < 0.16;
        if (z < (glass ? Math.min(side, 0.02) : side) || (z < 0.56 && x < left - 0.16 && x > right + 0.16)) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      if (keep.length < idx.length) o.geometry.setIndex(keep);
    }
    if (empty && !/^(screen_|seat$)/.test(o.material.name)) {
      const idx = o.geometry.index.array, keep = [];
      for (let i = 0; i < idx.length; i += 3) if (!inside[idx[i]] && !inside[idx[i + 1]] && !inside[idx[i + 2]]) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      if (keep.length < idx.length) o.geometry.setIndex(keep);
    }
    o.geometry.computeBoundingBox();
    o.geometry.computeBoundingSphere();
  }
  kit.traverse((o) => {
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    o.scale.setScalar(1);
  });
  kit.userData.settled = true;
  return kit.clone();
}
export async function makeCockpit(kind, { dials, media, radio, phone }, mirrors, tints) {
  const { cabin } = CARS[kind], { drop, tilt: lean, tree: hung, phone: hold, lift, wheel: helm, pod, dials: look, rear } = CABINS[cabin], classic = cabin === 'classic', name = { modern: 'cockpit' }[cabin] ?? `cockpit_${cabin}`, lights = [], back = rear ? `rest_${cabin}` : 'rest_own';
  await Promise.all([load(`cabins/${cabin}`), load('cabins/mirrors'), load('cabins/gauges'), load(`cabins/${back}`), load('cabins/driver')]);
  const root = new THREE.Group(), wheel = new THREE.Group(), tilt = new THREE.Group();
  const panelry = settled(name, true, rear), rings = kits.has(`gauge_${look}`) && settled(`gauge_${look}`);
  root.add(panelry);
  const seats = settled(back); // пол, стойки и задний диван
  let cloth = null;
  panelry.traverse((o) => { if (o.isMesh && o.material.name.startsWith('lining')) cloth = o.material; });
  seats.traverse((o) => { if (cloth && o.isMesh && o.material.name === 'lining') o.material = cloth; });
  root.add(seats);
  wheel.add(settled(helm ? `wheel_${helm}` : name.replace('cockpit', 'steering')));
  let old = null;
  panelry.traverse((o) => { if (o.isMesh && o.material.name === 'screen_dash') old = o; });
  if (pod) { // свой щиток: родной проём модели закрывал бы половину шкал
    const [y, z, back, size] = pod, panel = new THREE.Group().add(settled('gauge_pod'), settled('gauge_screen'));
    if (rings) panel.add(rings);
    panel.position.set(0, y, z);
    panel.rotation.x = back;
    panel.scale.setScalar(size);
    old?.removeFromParent();
    root.add(panel);
  } else if (rings && old) { // кольца встают на нарисованные шкалы
    old.geometry.boundingBox.getCenter(rings.position);
    rings.rotation.x = Math.asin(old.geometry.attributes.normal.getY(0));
    root.add(rings);
  }
  tilt.position.set(0, lift - drop, 0.52);
  tilt.rotation.x = lean; // верх обода дальше от водителя, чем низ
  root.add(tilt.add(wheel));
  const driver = createDriver({ kit: (n) => settled(n), root, tilt, steering: wheel, ...tints });
  // телефон в держателе справа от руля, экраном к водителю; где есть свой экран с картой, он не нужен
  if (!CABINS[cabin].screen) {
    const mount = new THREE.Group().add(settled('phone'));
    mount.position.set(...(hold ?? [-0.285, -0.235, 0.6]));
    mount.lookAt(0, 0, 0);
    mount.rotateY(Math.PI);
    root.add(mount);
  }
  const looks = new Map(); // одна отделка на всё, что ею обтянуто
  root.traverse((o) => {
    if (!o.isMesh) return;
    const { name } = o.material;
    if (looks.has(name)) return void (o.material = looks.get(name));
    if (AMBER[name] || /^screen_/.test(name) || !o.material.emissive || o.userData.person) return dressUp(o, name);
    const m = Object.assign(o.material.clone(), /^cab_/.test(name) ? { side: THREE.DoubleSide, forceSinglePass: true } : {});
    if (name === 'seat') m.color.set(HIDES[kind] ?? 0x222226);
    if (classic && /^(dash_|lining_black|button|piano|under)/.test(name)) m.color.multiplyScalar(0.5); // пластик почти чёрный
    looks.set(name, (o.material = upholster(m, name)));
  });
  function dressUp(o, name) {
    if (AMBER[name]) {
      o.material = o.material.clone();
      o.material.emissive.set(AMBER[name][0]);
      lights.push([o.material, AMBER[name][1]]);
    }
    if (name === 'screen_dash') o.material = new THREE.MeshBasicMaterial({ map: dials, toneMapped: false });
    if (name === 'screen_radio') o.material = new THREE.MeshBasicMaterial({ map: radio, toneMapped: false });
    if (name === 'screen_map') o.material = new THREE.MeshBasicMaterial({ map: media, toneMapped: false });
    if (name === 'screen_phone') o.material = new THREE.MeshBasicMaterial({ map: phone, toneMapped: false });
  }
  mirrors.hang(root, { left: kits.get('mirror_left').clone(), right: kits.get('mirror_right').clone(), mid: kits.get('mirror_mid').clone() });
  // ёлочка качается: x — вперёд-назад, z — вбок
  const tree = hung ? new THREE.Group().add(kits.get('freshener').clone()) : null, sway = { x: 0, z: 0, vx: 0, vz: 0 };
  if (tree) {
    tree.position.set(0, -0.036, -0.004);
    mirrors.pin(tree);
  }
  return {
    root, wheel, driver,
    // lit — горит подсветка; ahead, aside — ускорение машины в м/с²
    live(dt, lit, ahead = 0, aside = 0) {
      for (const [m, power] of lights) m.emissiveIntensity = lit ? power : 0;
      dayInside.value = lit ? 0.22 : 1;
      if (!tree) return;
      const k = Math.min(dt, 0.05);
      sway.vx += ((ahead / 9.8) * 60 - sway.x * 60 - sway.vx * 1.6) * k;
      sway.vz += ((aside / 9.8) * 60 - sway.z * 60 - sway.vz * 1.6) * k;
      sway.x = Math.max(-0.7, Math.min(0.7, sway.x + sway.vx * k));
      sway.z = Math.max(-0.7, Math.min(0.7, sway.z + sway.vz * k));
      tree.rotation.set(sway.x, Math.sin(performance.now() / 2300) * 0.35, sway.z);
    },
  };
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
  const looks = new Map(), look = (m) => looks.get(m) ?? looks.set(m, m.clone()).get(m); // свои копии: общий материал заставлял каждый кадр подбирать программу заново
  kits.get('wheel_lo').traverse((o) => {
    if (!o.isMesh) return;
    const mesh = Object.assign(new THREE.InstancedMesh(o.geometry, look(o.material), limit), { frustumCulled: false, count: 0, castShadow: true });
    parts.push({ mesh, own: new THREE.Matrix4().copy(kits.get('wheel_lo').matrixWorld).invert().multiply(o.matrixWorld).premultiply(kits.get('wheel_lo').matrix) });
    scene.add(mesh);
  });
  let n = 0;
  return {
    begin() { n = 0; },
    add({ root, wheels, custom }) {
      if (!root.visible || custom) return; // у тюнингованных свои колёса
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

// где луч из точки (x, y, z) встретит кузов; всё в осях машины, null — мимо
const beam = { ray: new THREE.Raycaster(), from: new THREE.Vector3(), way: new THREE.Vector3() };
export function skin(kind, x, y, z, dx, dy, dz) {
  const kit = kits.get(`${CARS[kind].model}_lo`);
  kit.updateMatrixWorld(true);
  beam.ray.set(beam.from.set(x, y, z), beam.way.set(dx, dy, dz));
  return beam.ray.intersectObject(kit, true)[0]?.point ?? null;
}

// ---------- тюнинг (tools/build_tuning.py): куда крепить детали, меряем лучами по кузову ----------
const RIMS = ['', 'rim_tor', 'rim_dish', 'rim_turbo', 'rim_split', 'rim_shanyraq'];
export const loadTuning = () => load('tuning');
const loadBay = () => load('bay'); // мотор и вещи в багажнике: tools/build_bay.py
const mounts = new Map();
function mount(kind) {
  if (mounts.has(kind)) return mounts.get(kind);
  const fit = FIT[kind], kit = kits.get(`${CARS[kind].model}_lo`), ray = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3();
  kit.updateMatrixWorld(true);
  const hit = (x, y, z, dx, dy, dz) => {
    ray.set(from.set(x, y, z), way.set(dx, dy, dz));
    return ray.intersectObject(kit, true)[0]?.point;
  };
  let deck = null;
  for (let b = 0.08; b < 0.75 && !deck; b += 0.04) { // первое ровное место от кормы: крышка багажника или край крыши
    const p = hit(0.1, 4, fit.tail + b, 0, -1, 0), q = hit(0.1, 4, fit.tail + b + 0.1, 0, -1, 0);
    if (p && q && q.y - p.y < 0.05) deck = [p.y, p.z];
  }
  const x = fit.pipe ?? 0.55;
  let pipe = [0.3, fit.tail + 0.03];
  for (let y = 0.14; y < 0.6; y += 0.02) { // нижний край бампера
    const p = hit(x, y, fit.tail - 1, 0, 0, 1);
    if (p && p.z < fit.tail + 0.4) {
      pipe = [y + 0.045, p.z];
      break;
    }
  }
  const out = { deck: deck ?? [1, fit.tail + 0.3], pipe, x };
  mounts.set(kind, out);
  return out;
}
let halo = null;
function haloTexture() { // свет неона на земле: яркий по контуру машины, внутри и снаружи гаснет
  if (halo) return halo;
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 256 }), g = canvas.getContext('2d'), data = g.createImageData(128, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const dx = Math.max(0, Math.abs(x - 64) - 26), dy = Math.max(0, Math.abs(y - 128) - 84), d = Math.hypot(dx, dy) / 38, i = (y * 128 + x) * 4;
    const v = Math.max(0, 1 - d) ** 2.2 * (0.55 + 0.45 * Math.min(1, d * 6));
    data.data.set([v * 255, v * 255, v * 255, 255], i);
  }
  g.putImageData(data, 0, 0);
  return (halo = new THREE.CanvasTexture(canvas));
}
function dressing(kind, full) {
  const metals = new Map();
  return {
    // перекрашенные диски
    metal(root, item) {
      if (!item) return root;
      root.traverse((o) => {
        if (!o.isMesh || !/^rim/.test(o.material.name)) return;
        const k = `${o.material.name}:metal:${item}`;
        if (!metals.has(k)) {
          const m = o.material.clone();
          m.color.setHex(SLOTS[1].items[item][2]);
          Object.assign(m, item === 1 || item === 2 ? { metalness: 0.3, roughness: 0.28 } : { metalness: 0.85, roughness: 0.22, envMapIntensity: 1.3 });
          metals.set(k, m);
        }
        o.material = metals.get(k);
      });
      return root;
    },
    wheel: (rims) => kits.get(rims ? RIMS[rims] + (full ? '' : '_lo') : full ? FIT[kind].tyre : 'wheel_lo').clone(),
    part: (name) => new THREE.Group().add(kits.get(name).clone()), // у сжатой модели свой сдвиг и размер, их не трогаем
  };
}

// стекло своей машины: такое же, но умеет трескаться
function brittle(own = false) {
  if (!own && cache.has('brittle')) return cache.get('brittle');
  const m = pane(GLASS.clone());
  m.onBeforeCompile = shatterGlass;
  m.customProgramCacheKey = () => 'brittle';
  if (!own) cache.set('brittle', m);
  return m;
}

const CASTS = /^(paint|under|gloss|car_glass|tyre)/; // тень машины дают кузов и днище; фары, хром и салон в неё ничего не добавляют
export function makeCar(kind, color, { full = false, plate = '777 KZT 02', rich = full, pooled = false, mine = false } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), fit = FIT[kind], use = common();
  const kit = full ? CARS[kind].model : `${CARS[kind].model}_lo`, lit = plan(kit, kits.get(kit));
  body.add(kits.get(kit).clone());
  const front = {};
  const lamps = [], signs = [], beacons = [], skin = [], rest = [], glowing = new THREE.Group();
  body.add(glowing);
  body.traverse((o) => {
    if (!o.isMesh) return;
    const { name } = o.material;
    o.castShadow = CASTS.test(name);
    (name === 'paint' ? skin : rest).push(o);
    if (name === 'paint') o.material = paintMaterial(color, rich, 0, mine);
    else if (name === 'car_glass' && full) {
      o.material = mine ? brittle() : GLASS; // за стеклом виден салон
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
    return { hub, spin, side, front: z > 0, home: z };
  });

  // сияние на каждой лампе; ночью поворотник ещё и подсвечивает дорогу рядом
  const shine = Object.fromEntries(['head', 'high', 'tail', 'stop', 'back', 'left', 'right'].filter((k) => lit[k]).map((k) => {
    const o = glow(k === 'left' || k === 'right' ? 'turn' : k, lit[k], { bulb: bulbs(kind), mine: full });
    glowing.add(o);
    return [k, o];
  }));
  const air = full && !pooled ? rays(lit.lamps.head) : null; // лучи в воздухе — только у своей машины
  if (air) glowing.add(air);
  const pools = !full ? [] : [LEFT, RIGHT].flatMap((bit) => [fit.nose - 0.1, fit.tail + 0.1].map((z) => {
    const o = new THREE.Mesh(use.amberGeo, use.amber);
    o.position.set((bit === LEFT ? 1 : -1) * (fit.x + 0.35), 0.13, z);
    o.visible = false;
    root.add(o);
    return [bit, o];
  }));

  // тюнинг: детали, плёнка, посадка. build — девять чисел из tuning.js
  const shop = dressing(kind, full), extra = new THREE.Group(), panes = rest.filter((o) => o.material.name === GLASS.name && o.material.transparent && full);
  const iron = [...skin, ...rest.filter((o) => !panes.includes(o)), ...panes, ...lamps.map((l) => l.mesh), ...beacons.map(([o]) => o)].map((o) => ({ o, whole: o.geometry, lamp: !!GLOW[o.material.name] || lamps.some((l) => l.mesh === o) })); // что мнётся
  let seated = null, sight = 1;
  let size = 1, worn = '', film = 0, custom = false, inside = false, low = 0, tube = null, floor = null, flash = null;
  body.add(extra);
  const recolor = () => {
    for (const k in front) {
      body.remove(front[k]);
      delete front[k];
    }
    for (const o of skin) o.material = paintMaterial(color, rich, film, mine);
  };
  function wear([rims, metal, tint, drop, pipe, neon, wrap, wing, tyres]) {
    custom = rims > 0 || metal > 0 || tyres > 0;
    size = TYRES[tyres].size;
    for (const w of wheels) {
      w.spin.clear();
      if (w.caliper) w.spin.parent.remove(w.caliper);
      w.caliper = null;
      if (custom || !pooled) w.spin.add(shop.metal(shop.wheel(rims), metal));
      if (tyres) w.spin.add(shop.part(`tyre_${tyres}${full ? '' : '_lo'}`)); // надеваем поверх заводской: диск остаётся свой
      w.hub.position.y = 0.352 * fit.wheel * size;
      if (rims && full) {
        w.caliper = shop.part('caliper');
        w.caliper.scale.setScalar(fit.wheel);
        w.spin.parent.add(w.caliper);
      }
      w.spin.traverse((o) => (o.castShadow = true));
    }
    const shade = `tint:${tint}:${mine}`;
    if (tint && !cache.has(shade)) cache.set(shade, Object.assign(mine ? brittle(true) : pane(GLASS.clone()), { opacity: SHADES[tint] }));
    for (const o of panes) o.material = tint ? cache.get(shade) : mine ? brittle() : GLASS;
    low = DROP[drop] - TYRES[tyres].lift;
    body.position.y = inside ? 0 : -low;
    for (const o of [...extra.children, ...(spoiler ? [spoiler] : [])]) o.traverse((m) => skin.includes(m) && skin.splice(skin.indexOf(m), 1));
    extra.clear();
    spoiler?.removeFromParent();
    spoiler = null;
    if (floor) root.remove(floor);
    tube = floor = flash = null;
    const { deck, pipe: [py, pz], x } = mount(kind);
    if (pipe && !CARS[kind].engine.electric) {
      for (const s of [-1, 1]) {
        const o = shop.part(`pipe_${pipe}`);
        o.position.set(s * x, py, pz - 0.035);
        extra.add(o);
      }
      if (pipe === 3) { // вспышка из прямотока
        flash = new THREE.Group();
        for (const s of [-1, 1]) {
          const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff9a3c, blending: THREE.AdditiveBlending, depthWrite: false }));
          o.position.set(s * x, py, pz - 0.16);
          o.scale.setScalar(0.55);
          flash.add(o);
        }
        flash.visible = false;
        flash.until = 0;
        extra.add(flash);
      }
    }
    if (wing) {
      const o = shop.part(`wing_${wing}`);
      o.position.set(0, deck[0] + 0.005, deck[1]);
      o.scale.x = fit.x / 0.8;
      extra.add(o);
      o.traverse((m) => m.isMesh && m.material.name === 'paint' && skin.push(m));
      spoiler = o;
      if (lids.boot) {
        const { swing } = lids.boot, was = swing.rotation.clone();
        swing.rotation.set(0, 0, 0);
        swing.updateMatrixWorld(true);
        swing.attach(o);
        swing.rotation.copy(was);
      }
    }
    if (neon) {
      tube = new THREE.MeshBasicMaterial({ color: SLOTS[5].items[neon][2], toneMapped: false });
      const long = fit.front - fit.rear - 0.85, mid = (fit.front + fit.rear) / 2, wide = fit.x * 1.7;
      for (const [px, z, turn, size] of [[fit.x + 0.02, mid, 0, long], [-fit.x - 0.02, mid, 0, long], [0, fit.nose - 0.4, Math.PI / 2, wide], [0, fit.tail + 0.4, Math.PI / 2, wide]]) {
        const o = shop.part('neon_tube');
        o.position.set(px, 0.17, z);
        o.rotation.y = turn;
        o.scale.z = size;
        o.traverse((m) => m.isMesh && m.material.name === 'neon' && (m.material = tube));
        extra.add(o);
      }
      floor = new THREE.Mesh(new THREE.PlaneGeometry(fit.x * 2 + 2.6, fit.nose - fit.tail + 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloTexture(), color: SLOTS[5].items[neon][2], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      floor.position.set(0, 0.115, (fit.nose + fit.tail) / 2);
      floor.rainbow = neon === RAINBOW;
      root.add(floor);
    }
    extra.traverse((o) => (o.castShadow = o.isMesh && o.material !== tube));
    film = wrap;
    recolor();
  }

  // ---------- капот и багажник ----------
  let spoiler = null;
  const lids = {}, HOLE = { hood: 0x17181b, boot: 0x26272b, door: 0x2b2c31 };
  let bent = [];
  function cutLid(which) {
    const swing = new THREE.Group(), hole = new THREE.Group(), dents = bent;
    if (dents.length) this_.dent([]);
    const list = iron.filter((p) => p.o.parent && !extra.getObjectById(p.o.id) && !(lined(kind, which) ? /leather|beacon/ : /cabin|leather|beacon/).test(p.o.material.name)), { lid: cuts, left } = slice(body, list, kind, which);
    for (const { part, geometry } of left) { // остаток лежит уже в системе кузова
      part.o.geometry = part.whole = geometry;
      body.add(part.o);
      part.o.position.set(0, 0, 0);
      part.o.quaternion.identity();
      part.o.scale.setScalar(1);
    }
    const pin = hinge(kind, which, cuts.map((c) => c.geometry)), dark = new THREE.MeshStandardMaterial({ color: which === 'hood' ? 0x1b1c1f : 0x232428, roughness: 0.95, side: THREE.BackSide });
    swing.position.set(...pin.at);
    body.add(swing, hole);
    const tops = [];
    for (const { part, geometry } of cuts) {
      const o = new THREE.Mesh(geometry, part.o.material), inner = new THREE.Mesh(geometry, dark);
      for (const m of [o, inner]) m.position.set(-pin.at[0], -pin.at[1], -pin.at[2]);
      o.castShadow = part.o.castShadow;
      swing.add(o);
      if (!GLOW[part.o.material.name] && !/glass/.test(part.o.material.name)) swing.add(inner), rest.push(inner);
      if (skin.includes(part.o)) skin.push(o), tops.push(geometry.attributes.position);
      else rest.push(o);
      if (signs.includes(part.o)) signs.push(o);
      if (panes.includes(part.o)) panes.push(o);
      const l = lamps.find((q) => q.mesh === part.o);
      if (l) lamps.push({ mesh: o, source: l.source, power: l.power });
      iron.push({ o, whole: geometry, lamp: part.lamp, inner });
    }
    if (which === 'door') cabin(hole, pin.at[0] + 0.02);
    else fill(which, hole, pin, tops, cuts);
    hole.traverse((o) => { o.userData.cut = true; });
    hole.visible = false;
    lids[which] = { swing, hole, pin, open: 0, want: 0 };
    if (dents.length) this_.dent(dents);
    if (which === 'boot' && spoiler) swing.attach(spoiler); // антикрыло едет с крышкой
    recolor();
  }
  // за дверью водителя: сиденья, руль и панель
  function cabin(hole, skin) {
    const [x, y, z] = fit.eye, seat = HIP(fit), wheel = [x, y - 0.3, z + 0.42];
    hole.add(new THREE.Mesh(room(kind, skin).geo, new THREE.MeshStandardMaterial({ color: HOLE.door, roughness: 0.95, side: THREE.DoubleSide })));
    for (const [name, at] of [['door_seat', seat], ['door_seat', [-seat[0], seat[1], seat[2]]], ['door_wheel', wheel], ['door_dash', [0, wheel[1] + 0.02, wheel[2] + 0.12]]]) {
      const o = kits.get(name).clone();
      o.position.set(...at);
      if (name === 'door_dash') o.scale.x = Math.min(1, (skin - 0.06) / 0.65);
      hole.add(o);
    }
  }
  function fill(which, hole, pin, tops, cuts) {
    const high = (x, z) => { let best = 9, y = pin.at[1]; for (const p of tops) for (let i = 0; i < p.count; i++) { const d = (p.getX(i) - x) ** 2 + (p.getZ(i) - z) ** 2; if (d < best) [best, y] = [d, p.getY(i)]; } return y; };
    const spots = cuts.map((c) => c.geometry.attributes.position), low = Math.min(...spots.map((p) => { let y = 9; for (let i = 0; i < p.count; i++) y = Math.min(y, p.getY(i)); return y; }));
    const tail = (x) => { let z = 9; for (const p of spots) for (let i = 0; i < p.count; i++) if (p.getY(i) < low + 0.2 && Math.abs(Math.abs(p.getX(i)) - x) < 0.09) z = Math.min(z, p.getZ(i)); return z < 0 ? z : pin.at[2] - 0.3; }; // корма у нижнего края крышки
    const inside_ = well(kind, which, high, tail);
    hole.add(new THREE.Mesh(inside_.geo, new THREE.MeshStandardMaterial({ color: HOLE[which], roughness: 0.95, side: THREE.DoubleSide })));
    if (which === 'hood') { // мотор подгоняем под размер отсека
      const { z0, z1, wide } = inside_, zc = z0 + (z1 - z0) * 0.5, o = kits.get('bay_engine').clone(), long = Math.min(1.15, (z1 - z0 - 0.08) / 0.75);
      o.scale.set(Math.min(1.1, (wide * 1.86) / 1.25), 1, long);
      o.position.set(0, Math.min(high(0, zc), high(wide * 0.8, zc), high(0, z1 - 0.12) + 0.04) - 0.085, zc);
      hole.add(o);
    } else for (const [name, x, back, turn] of [['boot_bag', 0.2, 0.52, 0], ['boot_kit', -0.24, 0.3, 0], ['boot_can', -0.27, 0.58, 1.57], ['boot_rope', 0.17, 0.27, 0]]) {
      const o = kits.get(name).clone();
      o.name = name;
      o.position.set(x, inside_.low + 0.004, inside_.z0 + back);
      o.rotation.y = turn;
      o.scale.setScalar(Math.min(0.85, inside_.wide * 1.45));
      hole.add(o);
    }
  }
  function swingTo(lid, k) {
    lid.open = k;
    const e = k * k * (3 - 2 * k);
    lid.swing.rotation[lid.pin.axis] = lid.pin.turn * e;
    lid.hole.visible = k > 0 && !inside;
  }

  const this_ = {
    root, body, wheels, kind, plate: sign, full,
    // капот и багажник: which — hood или boot, open — 0 или 1. Режем кузов, только когда открыли впервые
    async lid(which, open) {
      if (!hasLids(kind)) return false;
      if (!lids[which]) {
        if (!open) return false;
        await loadBay();
        if (!lids[which]) cutLid(which);
      }
      lids[which].want = open ? 1 : 0;
      return true;
    },
    lidOpen: (which) => (lids[which]?.want ?? 0) > 0,
    boot(have) { // что лежит в багажнике: { boot_kit: 1, … }
      for (const o of lids.boot?.hole.children ?? []) if (o.name.startsWith('boot_')) o.visible = have[o.name] !== 0;
    },
    lidsMove(dt) {
      for (const k in lids) {
        const l = lids[k];
        if (l.open !== l.want) swingTo(l, l.want > l.open ? Math.min(1, l.open + dt / (k === 'door' ? 0.5 : 0.9)) : Math.max(0, l.open - dt / (k === 'door' ? 0.4 : 0.6)));
      }
    },
    get custom() { return custom; },
    // детали качаются, когда понадобились; возвращает обещание
    dress(build) {
      const want = (build ?? STOCK).join();
      if (want === worn) return Promise.resolve();
      worn = want;
      if (want === STOCK.join() && !kits.has('caliper')) return Promise.resolve();
      return loadTuning().then(() => worn === want && wear(want.split(',').map(Number))).catch((e) => {
        console.error(e); // нет сети: наденем в следующий раз
        if (worn === want) worn = '';
      });
    },
    paint(next) {
      color = next;
      recolor();
    },
    // помять по списку вмятин (dents.js); пустой список — машина снова целая
    dent(list) {
      bent = list;
      for (const k in lids) lids[k].swing.rotation.set(0, 0, 0);
      root.updateWorldMatrix(true, true);
      const away = new THREE.Matrix4().copy(body.matrixWorld).invert(), was = [0, 0, 0];
      for (const part of iron) {
        const fresh = list.length ? crumple(part.whole, list, new THREE.Matrix4().multiplyMatrices(away, part.o.matrixWorld), part.lamp) : null;
        if (part.o.geometry !== part.whole) part.o.geometry.dispose();
        part.o.geometry = fresh ?? part.whole;
        if (part.inner) part.inner.geometry = part.o.geometry;
      }
      for (const [k, o] of Object.entries(shine)) {
        if (o.geometry !== lit[k]) o.geometry.dispose();
        const [geo, alive] = list.length ? dimCards(lit[k], list) : [lit[k], 1];
        o.geometry = geo;
        if (k === 'head') sight = alive;
      }
      for (const w of wheels) { // подвеску тоже ведёт
        const bad = press(w.hub.position.x, 0.5, w.home, list, was);
        w.hub.position.z = w.home + was[2] * 0.4;
        w.hub.rotation.z = -w.side * Math.min(0.17, bad * 0.75);
      }
      if (mine) {
        const worst = list.reduce((a, d) => (d[5] > (a?.[5] ?? 0.2) ? d : a), null);
        GRIME.crack.value.set(worst ? Math.max(-0.45, Math.min(0.45, worst[0])) : 0, fit.eye[1] - 0.05, worst ? 1 : 0, worst ? (worst[2] < 0 ? -1 : 1) * (1 + Math.abs(worst[0] * 7 + worst[5] * 13)) : 1);
      }
      for (const k in front) {
        body.remove(front[k]);
        delete front[k];
      }
      if (inside) this.inner(true, seated);
      for (const k in lids) swingTo(lids[k], lids[k].open);
    },
    get sight() { return sight; }, // сколько фар ещё светит, 0…1
    // чужая машина уехала: свои копии железа больше не нужны
    scrap() { for (const part of iron) if (part.o.geometry !== part.whole) part.o.geometry.dispose(); },
    // грязь и вмятины; зовут каждый кадр, когда машина уже стоит на месте
    care(dirt, harm, snow = 0, packed = 0) {
      root.updateMatrixWorld();
      GRIME.home.value.copy(root.matrixWorld).invert();
      GRIME.dirt.value = dirt;
      GRIME.harm.value = harm;
      GRIME.snow.value.set(snow, packed);
    },
    flame() { if (flash) flash.until = performance.now() + 90; },
    // из салона и с капота виден только капот
    inner(on, seat = true) {
      const which = seat ? 'seat' : 'hood';
      inside = on;
      seated = seat;
      body.position.y = on ? 0 : -low; // из салона посадку не видно, а капот не должен проваливаться
      // из салона срез — не ближе дальнего края панели, с капота — у самого стекла
      if (on && !front[which]) body.add((front[which] = bonnet(body, fit, skin[0]?.material, seat ? Math.max(fit.cowl, fit.eye[2] + 1.16) : fit.cowl, seat)));
      for (const k in front) front[k].visible = on && k === which;
      for (const o of rest) o.visible = !on;
      for (const o of skin) o.visible = !on;
      glowing.visible = extra.visible = !on;
      for (const k in lids) lids[k].hole.visible = !on && lids[k].open > 0;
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
        if (bit === HEAD && mask & HIGH) power = 2.2; // дальний: моргнули
        if (bit === BRAKE && !power && mask & HEAD) power = 0.3;
        if (bit === HEAD && !power) power = 0.42; // ходовые огни: в Казахстане с ними ездят и днём
        if (l.power !== power) l.mesh.material = turn && power ? wink(l.source, kind, full) : lampMaterial(l.source, power);
        l.power = power;
      }
      const far = !!(mask & HIGH), lit = far || !!(mask & HEAD), show = (k, v) => shine[k] && (shine[k].visible = !!v);
      show('head', !far && lit && night > 0.15);
      show('high', far);
      show('tail', lit && night > 0.15 && !(mask & BRAKE));
      show('stop', mask & BRAKE);
      show('back', mask & BACK);
      show('left', mask & LEFT);
      show('right', mask & RIGHT);
      for (const [bit, o] of pools) o.visible = blink && !!(mask & bit) && night > 0.3;
      beam.visible = lit && night > 0.3;
      if (air) air.visible = lit && night > 0.15;
      if (flash) flash.visible = performance.now() < flash.until;
      if (floor) {
        if (floor.rainbow) tube.color.setHSL((performance.now() / 6000) % 1, 1, 0.55);
        floor.material.color.copy(tube.color).multiplyScalar(0.22 + 0.7 * night);
      }
    },
    // маячки: красный и синий вспыхивают по очереди двойными вспышками; null — выключены. Возвращает, какой горит
    beacon(t) {
      const p = t === null ? -1 : (t % 0.72) / 0.72, red = p >= 0 && p < 0.5, flash = p >= 0 && (p % 0.5) % 0.17 < 0.1 && p % 0.5 < 0.34;
      for (const [o, source, isRed] of beacons) o.material = beaconMaterial(source, flash && isRed === red);
      return flash ? (red ? 'red' : 'blue') : null;
    },
    roll(distance, steer) {
      for (const w of wheels) {
        w.spin.rotation.x += (w.side * distance) / (0.352 * fit.wheel * size);
        if (w.front) w.hub.rotation.y = -steer * 0.5;
      }
    },
  };
  return this_;
}

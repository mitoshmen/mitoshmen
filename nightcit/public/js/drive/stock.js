// Уличные вещи из Blender (tools/build_street.py, build_roadside.py, build_details.py). Каждая склеена в один кусок с цветом в вершинах и одним материалом на всех:
// так сотни деревьев, лавок и балконов рисуются за один вызов.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { festive, now } from '../astana.js';
import { relief } from './relief.js';
import { air } from './season.js';
import { town } from './towns.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const pulse = { night: { value: 0 }, time: { value: 0 }, skyTone: { value: new THREE.Color(0x9fc4ee) } };
const shapes = new Map();

export const patch = (material) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pulse, { uCover: air.uCover, uFine: relief.uFine });
    // extra: x — чем светится: 1 и 0.42 ночью, 3 и 4 всегда (тоннели), −1 стекло с отражением неба, −2 оно же с тёплым светом внутри, −3 и −4 прозрачное и заиндевевшее; y — перекрашивается у каждой копии, z — чем качает прохожий (нога +, рука −), w — высота сустава
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 extra; varying float vShine, vSnowy, vCar, vLoad; varying vec3 vPlace, vSide; uniform float time, uCover, uFine;')
      .replace('#include <color_vertex>', `vColor = vec4(1.0);
#ifdef USE_COLOR
  vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor.rgb *= mix(vec3(1.0), instanceColor, extra.y);
#endif
vShine = extra.x > -5.5 ? extra.x : 0.0;
vCar = extra.x < -4.5 && extra.x > -5.5 ? 1.0 : 0.0;
vSnowy = uFine * (extra.x < -7.5 ? uCover : extra.x < -5.5 && extra.x > -6.5 ? 1.0 : 0.0);
if (extra.x < -7.5) vColor.rgb = mix(vec3(0.17, 0.165, 0.16), vColor.rgb, uCover);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 placed = vec4(transformed, 1.0);
vec3 turned = normal;
#ifdef USE_INSTANCING
placed = instanceMatrix * placed;
turned = mat3(instanceMatrix) * turned;
#endif
vLoad = 0.0;
#ifdef USE_INSTANCING
// сколько снега на машине: одни стоят со вчера, другие только что приехали
if (vCar > 0.5) vLoad = uCover * smoothstep(0.35, 0.95, fract(sin(dot(floor(instanceMatrix[3].xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453));
#endif
vPlace = (modelMatrix * placed).xyz;
vSide = mat3(modelMatrix) * turned;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
// −6 снег на вещах: тает; −7 вода (−6.8) и цветы: только без снега; −8 снег на крышах: под ним серая кровля
if (extra.x < -5.5 && extra.x > -7.5 && (extra.x > -6.5) == (uCover < 0.5)) transformed = vec3(0.0);
if (extra.x < -6.7 && extra.x > -6.9) transformed.y += sin(time * 11.0 + position.x * 9.0 + position.z * 7.0) * 0.035 * smoothstep(0.31, 0.6, position.y);
#ifdef USE_INSTANCING
if (extra.z != 0.0) {
  float a = sin(time * 6.5 + instanceMatrix[3].x * 3.0 + instanceMatrix[3].z) * extra.z, c = cos(a), s = sin(a), y = transformed.y - extra.w;
  transformed.y = extra.w + y * c - transformed.z * s;
  transformed.z = y * s + transformed.z * c;
}
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vShine, vSnowy, vCar, vLoad; varying vec3 vPlace, vSide; uniform float night, time; uniform vec3 skyTone;')
      .replace('#include <color_fragment>', `#include <color_fragment>
snowMass = vSnowy;
float laid = 0.0;
if (vCar > 0.5) {
  float rough9 = sin(vPlace.x * 7.0) * sin(vPlace.z * 6.0) * 0.08;
  laid = smoothstep(0.72, 0.86, normalize(vSide).y + rough9 + (vLoad - 1.0) * 0.3) * step(0.02, vLoad);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), laid);
} else if (vShine < -0.5 && vShine > -1.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.33))), diffuseColor.rgb, 0.35) * 0.75; // стекло почти бесцветное
else if (vShine < -2.5) diffuseColor.a = vShine < -3.5 ? 0.6 : 0.3;
if (vShine > 2.5) diffuseColor.rgb *= 0.2;`)
      .replace('#include <emissivemap_fragment>', `if (vCar > 0.5) { // лак и стекло стоящей машины: небо, полоса домов у горизонта и дорога
  vec3 look = normalize(vPlace - cameraPosition), n = normalize(vSide), r = reflect(look, n);
  float fres = 0.05 + 0.95 * pow(1.0 - abs(dot(look, n)), 5.0), run = dot(vPlace.xz, vec2(0.35, 0.21)) + atan(r.x, r.z) * 3.0;
  float roof = 0.16 + 0.12 * step(0.5, fract(run * 0.5)) + 0.05 * sin(run * 2.1);
  vec3 seen = mix(vec3(0.1, 0.095, 0.09), mix(skyTone * vec3(0.3, 0.28, 0.27), skyTone, smoothstep(roof - 0.03, roof + 0.03, r.y)), smoothstep(-0.03, 0.02, r.y));
  totalEmissiveRadiance += seen * (vShine < -5.1 ? fres * 1.1 + 0.03 : fres * 0.85) * (1.0 - night * 0.88) * (1.0 - laid);
}
else if (vShine > 4.5) totalEmissiveRadiance += vColor.rgb * (0.35 + 1.5 * smoothstep(-0.2, 0.5, sin(time * 2.6 + vShine * 1.26)));
else if (vShine > 2.5) totalEmissiveRadiance += vColor.rgb * (vShine > 3.5 ? 2.2 : 0.62);
else if (vShine > 0.0) totalEmissiveRadiance += vColor.rgb * vShine * (0.15 + night * 1.5);
else if (vShine < -0.5) {
  vec3 ray = normalize(cameraPosition - vPlace), n = normalize(vSide);
  float slant = pow(1.0 - abs(dot(ray, n)), 3.0), cloud = 0.6 + 0.4 * sin(vPlace.x * 0.7 + vPlace.y * 1.9 + vPlace.z * 0.6);
  totalEmissiveRadiance += mix(vec3(dot(skyTone, vec3(0.33))), skyTone, 0.6) * (0.06 * cloud + 0.45 * slant) * (1.0 - night * 0.85);
  if (vShine < -1.5 && vShine > -2.5) totalEmissiveRadiance += vec3(1.0, 0.78, 0.5) * night * (0.2 + 0.25 * cloud);
}`);
  };
  return material;
};
export const stockMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true, alphaToCoverage: true })); // прозрачное стекло — через сглаживание, без сортировки
// много одинаковых вещей; цвет у каждой есть всегда: иначе видеокарта на каждом предмете меняет программу
export function stockMany(geometry, n) {
  const mesh = new THREE.InstancedMesh(geometry, stockMaterial, n);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
  return mesh;
}

const SHINE = [[/^tint_gloss/, -5], [/^gloss_pane/, -5.2], [/^gloss_trim/, -4.8], [/^glow_/, 1], [/^blink_red/, 5], [/^blink_gold/, 6], [/^blink_blue/, 7], [/^blink_green/, 8], [/^blink_/, 9], [/^dim_/, 0.42], [/^lit_lamp/, 4], [/^lit_/, 3], [/^glass/, -1], [/^cabin_/, -2], [/^pane_frost/, -4], [/^pane_/, -3], [/^water_/, -6.8], [/^bloom_/, -7.2]];
// снег на вещах летом исчезает, а на крышах больших зданий под ним кровля
const snowOf = (thing, name) => (/^(snow|ice)/.test(name) ? (/^(venue_|metro_|tram_|tower_|bus$|kiosk|tunnel|portal)/.test(thing) ? -8 : -6) : undefined);

// узел модели → одна геометрия
export function fuse(node, seasonal = false) {
  node.updateMatrixWorld(true);
  const list = [];
  node.traverse((o) => {
    if (!o.isMesh) return;
    const { name, color } = o.material, from = o.geometry.attributes, n = from.position.count, geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), extra = new Float32Array(n * 4);
    const dull = seasonal && !/snow/.test(name) ? new THREE.Color(0x4d4640) : null, tone = dull ? color.clone().lerp(dull, 0.75) : color;
    for (let i = 0; i < n; i++) {
      pos.set([from.position.getX(i), from.position.getY(i), from.position.getZ(i)], i * 3);
      nor.set([from.normal.getX(i), from.normal.getY(i), from.normal.getZ(i)], i * 3);
      const own = from.color && !seasonal ? [from.color.getX(i), from.color.getY(i), from.color.getZ(i)] : [1, 1, 1];
      col.set([tone.r * own[0], tone.g * own[1], tone.b * own[2]], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(o.geometry.index ? [...o.geometry.index.array] : [...Array(n).keys()]);
    geo.applyMatrix4(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      const side = Math.sign(geo.attributes.position.getX(i));
      const swing = /^limb_/.test(name) ? [side * 0.5, 0.9] : /^(tint_arm|arm_)/.test(name) ? [-side * 0.45, 1.42] : [0, 0];
      extra.set([SHINE.find(([sort]) => sort.test(name))?.[1] ?? snowOf(node.name, name) ?? 0, /^tint_/.test(name) ? 1 : 0, ...swing], i * 4);
    }
    geo.setAttribute('extra', new THREE.BufferAttribute(extra, 4));
    list.push(geo);
  });
  return mergeGeometries(list);
}

// упрощённая копия для дали — только для того, чего на улицах сотни; у остановок и киосков пропал бы рисунок
export const PARKED = ['parked_a', 'parked_b', 'parked_c', 'parked_d', 'parked_e', 'parked_f']; // tools/build_parked.mjs: те же кузова, что в потоке
// какая доля граней остаётся вдали и насколько может сдвинуться край
const MANY = { fence: [0.28, 0.04], guard_rail: [0.14, 0.06], bench: [0.28, 0.04], snow_drift: [0.28, 0.04], bikes: [0.28, 0.04], fence_sheet: [0.2, 0.08], fence_brick: [0.2, 0.08], fence_bars: [0.45, 0.06], ny_string: [0.2, 0.06], ny_flake: [0.3, 0.06], bridge_side: [0.3, 0.05], tunnel_ring: [0.3, 0.04], stop_warm: [0.35, 0.04], road_lamp: [0.5, 0.05], porch: [0.5, 0.05], site_crane: [0.4, 0.05], site_mixer: [0.35, 0.05], site_top: [0.3, 0.06], site_wall: [0.4, 0.04] };
const CLOSE = { guard_rail: [0.45, 0.015], ny_string: [0.5, 0.02], tunnel_ring: [0.6, 0.015], ny_tree: [0.45, 0.02], flowerbed: [0.6, 0.015], bench: [0.6, 0.015], ...Object.fromEntries(PARKED.map((name) => [name, [0.72, 0.012]])) }; // этого много и вблизи
const cuts = new Map();
// вместо вещи — коробка тех же размеров и среднего цвета
function slab(geo) {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, { color, extra } = geo.attributes, n = color.count, mean = [0, 0, 0], tint = Array.from({ length: n }, (_, i) => extra.getY(i)).filter((v) => v > 0.5).length > n / 3;
  let from = 0;
  for (let i = 0; i < n; i++) if (!tint || extra.getY(i) > 0.5) mean[0] += color.getX(i), mean[1] += color.getY(i), mean[2] += color.getZ(i), from++;
  const out = new THREE.BoxGeometry(max.x - min.x, max.y - min.y, Math.min(0.12, max.z - min.z)).translate((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2), m = out.attributes.position.count;
  out.deleteAttribute('uv');
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m * 3).map((_, i) => mean[i % 3] / from), 3));
  out.setAttribute('extra', new THREE.BufferAttribute(new Float32Array(m * 4).map((_, i) => (i % 4 === 1 && tint ? 1 : 0)), 4));
  return out;
}
function cut(name, [part, slack], key) {
  if (cuts.has(key)) return cuts.get(key);
  const geo = shapes.get(name);
  let out = null;
  if (/^fence_(sheet|brick)$/.test(name) && part < 0.3) out = slab(geo); // издали профнастил и кирпич — ровная стенка
  else if (geo?.index && geo.index.count > 140 * 3) {
    const { position: pos, color, normal, extra } = geo.attributes, index = new Uint32Array(geo.index.array), car = name.startsWith('parked'), look = new Float32Array(pos.count * 6);
    for (let v = 0; v < pos.count; v++) look.set([color.getX(v), color.getY(v), color.getZ(v), normal.getX(v), normal.getY(v), normal.getZ(v)], v * 6);
    // цвет и наклон граней берегём: стёкла, фары и колёса машин остаются на месте
    // стёкла припаркованных машин не упрощаем: от них остались бы осколки
    const pane = (i) => car && Math.abs(extra.getX(index[i]) + 5.2) < 0.05, rest = car ? index.filter((_, i) => !pane(i - (i % 3))) : index, panes = car ? index.filter((_, i) => pane(i - (i % 3))) : [];
    const aim = Math.floor((rest.length * part) / 3) * 3, [thin] = MeshoptSimplifier.simplifyWithAttributes(rest, pos.array, 3, look, 6, car ? [3, 3, 3, 1, 1, 1] : [0.5, 0.5, 0.5, 0.2, 0.2, 0.2], null, aim, slack), list = car ? Uint32Array.of(...thin, ...panes) : thin;
    if (list.length && list.length < index.length * 0.8) {
      out = new THREE.BufferGeometry();
      for (const [key2, value] of Object.entries(geo.attributes)) out.setAttribute(key2, value);
      out.setIndex(new THREE.BufferAttribute(pos.count > 65535 ? list : new Uint16Array(list), 1));
    }
  }
  cuts.set(key, out);
  return out;
}
// машина попроще: краску, стёкла, хром и колёса упрощаем порознь, чтобы цвета не смешались. Кузов в модели разрезан по рёбрам — разрешаем их сшивать
function car(name, part, slack, panes) {
  const key = `${name}:${part}`, geo = shapes.get(name);
  if (cuts.has(key) || !geo) return cuts.get(key) ?? null;
  const { position: pos, extra } = geo.attributes, index = geo.index.array, sorts = new Map(), list = [];
  for (let t = 0; t < index.length; t += 3) {
    const k = extra.getX(index[t]);
    if (!sorts.has(k)) sorts.set(k, []);
    sorts.get(k).push(index[t], index[t + 1], index[t + 2]);
  }
  for (const [k, own] of sorts) {
    if (Math.abs(k + 5.2) < 0.05 && !panes) list.push(...own); // вблизи от упрощённых стёкол остались бы осколки
    else list.push(...MeshoptSimplifier.simplify(new Uint32Array(own), pos.array, 3, Math.floor((own.length * part) / 3) * 3, slack, ['Permissive', 'Prune'])[0]);
  }
  const out = new THREE.BufferGeometry();
  for (const [attr, value] of Object.entries(geo.attributes)) out.setAttribute(attr, value);
  out.setIndex(new THREE.BufferAttribute(new Uint16Array(list), 1));
  cuts.set(key, out);
  return out;
}
export const plainOf = (name) => (name.startsWith('parked') ? car(name, 0.42, 0.05) : MANY[name] ? cut(name, MANY[name], name) : null);
// стоящая машина за сотню метров: силуэт, цвет и тёмные стёкла
export const deepOf = (name) => (name.startsWith('parked') ? car(name, 0.14, 0.2, true) : null);
export const nearOf = (name) => (CLOSE[name] && cut(name, CLOSE[name], `${name}:near`)) || shapes.get(name);

// вблизи вещь подробная, а в карту теней идёт простая: обе в одном списке граней, меняется только отрезок
const pairs = new Map();
export function pairOf(name) {
  if (pairs.has(name)) return pairs.get(name);
  const near = nearOf(name), plain = plainOf(name);
  let out = near;
  if (near?.index && plain?.index && plain.attributes.position === near.attributes.position) {
    out = new THREE.BufferGeometry();
    for (const [key, value] of Object.entries(near.attributes)) out.setAttribute(key, value);
    const list = new (near.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(near.index.count + plain.index.count);
    list.set(near.index.array);
    list.set(plain.index.array, near.index.count);
    out.setIndex(new THREE.BufferAttribute(list, 1)).setDrawRange(0, near.index.count);
    out.userData.dim = [near.index.count, plain.index.count];
  }
  pairs.set(name, out);
  return out;
}
export function dimmed(mesh) {
  mesh.onBeforeShadow = (r, o, c, s, geo) => geo.userData.dim && geo.setDrawRange(...geo.userData.dim);
  mesh.onAfterShadow = (r, o, c, s, geo) => geo.userData.dim && geo.setDrawRange(0, geo.userData.dim[0]);
}

// у профлиста в модели одна сторона: добавляем изнанку, иначе со двора или с дороги видны только столбы
function lined(geo) {
  const { index, attributes: a } = geo, back = [];
  for (let i = 0; i < index.count; i += 3) if (a.extra.getY(index.getX(i)) > 0.5) back.push(index.getX(i + 2), index.getX(i + 1), index.getX(i));
  const n = a.position.count, out = new THREE.BufferGeometry();
  for (const [name, v] of Object.entries(a)) {
    const list = new Float32Array(v.array.length * 2);
    list.set(v.array);
    list.set(name === 'normal' ? v.array.map((k) => -k) : v.array, v.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(list, v.itemSize));
  }
  return out.setIndex([...index.array, ...back.map((i) => i + n)]);
}

export async function loadStock() {
  if (shapes.size) return;
  await MeshoptSimplifier.ready;
  for (const { scene } of await Promise.all(['street', 'yard', 'parked', 'roadside', town.abroad ? 'services_abroad' : 'services', 'details', 'jobs', 'season', 'crash', ...(festive(now()) ? ['newyear'] : [])].map((name) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/${name}.glb`))))
    for (const node of [...scene.children]) shapes.set(node.name, fuse(node));
  shapes.set('fence_sheet', lined(shapes.get('fence_sheet')));
}
export const addShape = (name, geometry) => shapes.set(name, geometry);
export const shape = (name) => shapes.get(name);

// несколько вещей на одном месте навсегда: [имя, x, z, поворот, размер, цвет, высота] → одна геометрия
export function bake(list, far = false) {
  const spot = new THREE.Object3D(), tint = new THREE.Color();
  return mergeGeometries(list.map(([name, x, z, r = 0, k = 1, color = null, y = 0]) => {
    const geo = ((far && shapes.get(`${name}_far`)) || nearOf(name)).clone(), { color: paint, extra } = geo.attributes;
    spot.position.set(x, y, z);
    spot.rotation.y = r;
    spot.scale.setScalar(k);
    spot.updateMatrix();
    if (color !== null) {
      tint.setHex(color);
      for (let i = 0; i < paint.count; i++) if (extra.getY(i)) paint.setXYZ(i, paint.getX(i) * tint.r, paint.getY(i) * tint.g, paint.getZ(i) * tint.b);
    }
    return geo.applyMatrix4(spot.matrix);
  }));
}

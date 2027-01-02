// Улицы Алматы: асфальт, арыки, тротуары, дома с фасадами из Blender, деревья, парки, фонари, машины во дворах.
// Куски по 200 м строятся на ходу вокруг машины.
import { hallOf } from '../halls/plan.js';
import * as THREE from 'three';
import { BEND, keyOf } from './wreck.js';
import { festive, now } from '../astana.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prop } from '../props.js';
import { RED, awakeAt, beamMaterial, beams, haloMaterial, halos, sheen } from './shine.js';
import { TILE, sidewalk } from './city.js';
import { FLOOR, OPEN, topOf } from './decks.js';
import { wild } from './plots.js';
import { HALF, PATH, arrows, lanesOf, without } from './joints.js';
import { createLots, createSquares } from './lots.js';
import { roofed } from './sink.js';
import { sifter } from './sift.js';
import { addShape, bake, fuse, dimmed, loadStock, pairOf, plainOf, deepOf, pulse, shape, stockMaterial, stockMany } from './stock.js';
import { facadeMaterial, facadeTexture, footMaterial, light, raise } from './houses.js';
import { GIANTS, HOMES, WIDE } from './places.js';
import { asphaltMaterial, boreMaterial, paintMaterial } from './asphalt.js';
import { createBlocks } from './blocks.js';
import { LINE, STOP, createLines } from './lines.js';
import { dice } from './style.js';
import { loadTrees, plant } from './trees.js';
import { AIR, LAWN, air, seasonal } from './season.js';
import { TILT, loadRelief, relief } from './relief.js';
import { furnish, wireMaterial, wires } from './yards.js';
import { billboards, loadAds } from '../ads.js';
import { TOWN } from './towns.js';

export { light };

async function tiled(name) {
  const t = await new THREE.TextureLoader().loadAsync(`img/almaty/${name}.jpg`);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  return t;
}

// чтобы плитка не бросалась в глаза, поверх идёт та же картинка в восемь раз крупнее
function untile(material, amount) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
float broad = texture2D(map, vMapUv * 0.117 + 0.31).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
diffuseColor.rgb *= mix(1.0, broad, ${amount.toFixed(2)});`);
  };
  return material;
}

export function glowTexture(inner = 0.02) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = canvas.getContext('2d'), grad = g.createRadialGradient(32, 32, 32 * inner, 32, 32, 32);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.15, '#7c7c7c');
  grad.addColorStop(0.4, '#262626');
  grad.addColorStop(0.7, '#090909');
  grad.addColorStop(1, '#000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// стекло известных зданий: ночью часть окон светится, днём отражается небо с облаками
const GLASS = `float vSeed = roll(vec2(floor(vPane.x * 64.0), 3.0));
#ifndef FRAMED
#define LATE 0.45 // в офисах свет горит группами: целые куски этажей уже тёмные
float inner = 1.0;
#endif
diffuseColor.rgb *= mix(1.0, 0.75 + 0.5 * fract(vSeed * 7.3), inner);
vec3 ray = normalize(cameraPosition - vSpot);
float slant = pow(1.0 - max(0.0, dot(ray, normalize(vOut))), 3.0);
vec3 back = reflect(-ray, normalize(vOut));
float sky = smoothstep(0.35, 0.75, cloud(back.xz / max(0.15, abs(back.y) + 0.25) * 3.0 + vSeed * 0.6));
totalEmissiveRadiance += inner * skyTone * (0.05 + 0.14 * sky + 0.4 * slant) * (1.0 - night * 0.88);
totalEmissiveRadiance += inner * mix(vec3(1.0, 0.72, 0.38), vec3(0.8, 0.9, 1.0), step(0.75, fract(vSeed * 13.7))) * step(0.52, vSeed) * step(LATE, roll(floor(vec2((vSpot.x + vSpot.z) / 13.0, vSpot.y / 4.0)))) * night * (0.35 + 0.6 * fract(vSeed * 5.1));`;
// рама с переплётом, шторы, тень от откоса сверху и сбоку
const FRAME = `#define FRAMED
#define LATE 0.0
vec2 cell = vec2(fract(vPane.x * 64.0), 1.0 - vPane.y);
float bars = min(min(cell.x - 0.02, 0.98 - cell.x), abs(cell.x - 0.5) + 0.028);
float rows = min(min(cell.y, 1.0 - cell.y), abs(cell.y - 0.7) + 0.022);
float inner = smoothstep(0.045, 0.06, bars) * smoothstep(0.035, 0.047, rows);
float drape = step(0.35, roll(vec2(floor(vPane.x * 64.0), 9.0))) * step(0.27, abs(cell.x - 0.5));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.38) * (0.75 + 0.25 * sin(cell.x * 90.0)), drape * 0.55 * inner);
diffuseColor.rgb = mix(vec3(0.6, 0.61, 0.62), diffuseColor.rgb, inner);
diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.86, 1.0, cell.y) - 0.3 * smoothstep(0.9, 1.0, cell.x);
`;
// витрина: за стеклом светлый зал с полками, товаром и лампами; изнутри сдвигается вслед за взглядом
const SHOP = `vec2 cell = vec2(fract(vPane.x * 64.0), vPane.y);
vec3 ray = normalize(cameraPosition - vSpot), face = normalize(vOut);
float deep = 1.0 / max(0.25, dot(ray, face)), side = dot(ray, vec3(face.z, 0.0, -face.x));
vec2 room = cell + vec2(side * 0.22, -ray.y * 0.3) * min(deep, 2.5);
float id = floor(vPane.x * 64.0), kind = roll(vec2(id, 5.0));
vec2 rack = vec2(room.x * (3.0 + 2.0 * kind) + id * 0.37, room.y * 5.0);
vec3 goods = mix(vec3(0.62, 0.42, 0.3), mix(vec3(0.3, 0.4, 0.55), vec3(0.66, 0.6, 0.52), roll(floor(rack * vec2(3.0, 1.0)) + 2.0)), roll(floor(rack * vec2(3.0, 1.0))));
float shelf = step(0.16, fract(rack.y)) * step(fract(rack.x), 0.82) * step(room.y, 0.62) * step(0.1, room.y), item = shelf * step(fract(rack.y), 0.5 + 0.4 * roll(floor(rack * vec2(3.0, 1.0)) + 7.0));
vec3 hall = mix(vec3(0.5, 0.41, 0.3), vec3(0.92, 0.8, 0.62), smoothstep(0.0, 0.85, room.y));
hall = mix(hall, goods * 0.75, item);
float lamp = smoothstep(0.03, 0.0, abs(room.y - 0.9)) * step(0.3, fract(room.x * 3.0 + kind)), dummy = smoothstep(0.075, 0.05, abs(cell.x - 0.24 - 0.5 * kind)) * step(cell.y, 0.52) * smoothstep(0.0, 0.05, cell.y);
hall = mix(hall, vec3(0.16, 0.13, 0.13), dummy * 0.8) + lamp * 0.9;
float slant = pow(1.0 - max(0.0, dot(ray, face)), 3.0);
diffuseColor.rgb = vec3(0.05);
totalEmissiveRadiance = hall * mix(0.1, 0.85, night) * vec3(1.0, 0.93, 0.8) + skyTone * (0.16 + 0.5 * slant) * (1.0 - night * 0.88);`;
// камень: швы плит, пятна, потёки сверху вниз и грязь у земли
const STONE = `vec3 face = abs(normalize(vOut));
if (face.y < 0.6) {
  float u = face.x > face.z ? vSpot.z : vSpot.x, near = 1.0 - smoothstep(60.0, 190.0, distance(cameraPosition, vSpot));
  vec2 slab = vec2(u / 2.4, vSpot.y / 1.2);
  slab.x += 0.5 * mod(floor(slab.y), 2.0);
  vec2 edge = min(fract(slab), 1.0 - fract(slab)) * vec2(2.4, 1.2);
  float joint = 1.0 - smoothstep(0.0, 0.035, min(edge.x, edge.y));
  float stain = cloud(vec2(u * 0.9, vSpot.y * 0.09)) * 0.6 + cloud(vec2(u, vSpot.y) * 0.16) * 0.4;
  diffuseColor.rgb *= 0.9 * (1.0 - 0.2 * joint * near) * (1.0 + (roll(floor(slab)) - 0.5) * 0.09 * near) * (0.84 + 0.24 * stain);
  diffuseColor.rgb *= mix(vec3(0.7, 0.68, 0.66), vec3(1.0), smoothstep(-0.4, 2.6, vSpot.y + stain));
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.4) * night * 0.55 * exp(-max(0.0, vSpot.y) / 13.0) * (0.55 + 0.45 * cos(u * 0.9)); // вечерняя подсветка снизу
} else diffuseColor.rgb *= 0.92 + 0.12 * cloud(vSpot.xz * 0.5);`;
const ANNEX = /^(esentai_[bc]|mega_(zebra|box)|expo_c[1-4]|abu_dhabi_[bc]|(emerald|eurasia_mall|auezov_uni|ministries)_b|eurasia_mall_c)$/; // корпуса рядом с главным зданием: площадь у них общая
// известные здания (tools/build_landmarks.py): каждое в своём файле и грузится, когда к нему подъезжают
function landmarks(scene, city, ready) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), stuff = new Map(), square = createSquares(city); // stuff — материалы, общие для всех зданий
  // великана дымка не прячет совсем: издалека он бледный, но виден, а низ тонет
  const loom = (m) => {
    const was = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
    m.customProgramCacheKey = () => `${key}|giant`;
    m.onBeforeCompile = (shader, renderer) => {
      was.call(m, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLoom;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoom = smoothstep(30.0, 170.0, (modelMatrix * vec4(position, 1.0)).y);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLoom;').replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mix(smoothstep(fogNear, fogFar, vFogDepth), 0.86 * smoothstep(fogNear, fogFar * 9.0, vFogDepth), vLoom) * (fogFar < 130.0 ? 1.3 : 1.0));\n#endif');
    };
  };
  const dress = (file, giant) => file.traverse((o) => {
    if (!o.isMesh) return;
    const key = `${giant ? 'giant ' : ''}${o.material.name}`, fresh = !stuff.has(key);
    if (fresh) stuff.set(key, o.material);
    else o.material = stuff.get(key);
    paint(o);
    if (fresh && giant) loom(o.material);
  });
  const paint = (o) => {
    const m = o.material;
    o.receiveShadow = true;
    o.castShadow = !/^lm_(window|shop|lamp)$/.test(m.name); // окна лежат на стенах: тень дают сами стены
    m.envMapIntensity = 0.8;
    if (m.name === 'lm_snow' && !m.userData.lit) { // летом под снегом кровля
      m.userData.lit = true;
      m.customProgramCacheKey = () => 'lm-snow';
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uCover = air.uCover;
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCover;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.21, 0.205, 0.2), diffuseColor.rgb, uCover);');
      };
    }
    const pane = /^lm_(window|curtain|bronze|skin|shop)$/.test(m.name), stone = /^lm_(white|concrete|beige|yellow|sand|granite|grey|turquoise|brown|cream|rose|peach|c_[0-9a-f]+)$/.test(m.name);
    if ((!pane && !stone) || m.userData.lit) return;
    m.userData.lit = true;
    if (pane) m.envMapIntensity = 1.6;
    const kind = !pane ? 'stone' : m.name === 'lm_shop' ? 'shop' : /curtain|skin/.test(m.name) ? 'glass' : 'window';
    m.customProgramCacheKey = () => `lm-${kind}`; // иначе все три вида получат один шейдер
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { night: light.night, skyTone: light.sky });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane; varying vec3 vSpot, vOut;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
${pane ? 'vPane = uv;' : 'vPane = vec2(0.0);'}
vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float night; uniform vec3 skyTone; varying vec2 vPane; varying vec3 vSpot, vOut;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1, 0)), f.x), mix(roll(i + vec2(0, 1)), roll(i + 1.0), f.x), f.y);
}`)
        .replace('#include <emissivemap_fragment>', { stone: STONE, shop: SHOP, glass: GLASS, window: FRAME + GLASS }[kind]);
    };
  };
  const all = city.data.marks.map(([name, x, z]) => ({ name, x, z, holder: null, state: 'far', tries: 0, again: 0 }));
  const better = new Set(city.data.blocks?.instead), blocks = city.data.blocks && createBlocks(scene, city.data.blocks.at, ready); // better — здание берём из almaty-3d, от нас только площадь вокруг
  const bring = async (m) => {
    m.state = 'loading';
    try {
      const file = better.has(m.name) ? null : (await loader.loadAsync(`models/landmarks/${m.name}.glb`)).scene;
      m.holder = new THREE.Group();
      if (file) {
        dress(file, m.name in GIANTS);
        m.holder.add(file);
      }
      if (!(m.name in HOMES) && !ANNEX.test(m.name)) m.holder.add((m.ground = square(m.name, m.x, m.z))); // у жилых комплексов вокруг дворы с карты, а не площадь
      m.holder.position.set(m.x, 0, m.z);
      m.holder.updateMatrixWorld();
      m.holder.traverse((o) => (o.matrixAutoUpdate = false));
      await ready(m.holder); // материалы собираются до появления, без рывка
      scene.add(m.holder);
      m.state = 'here';
    } catch {
      m.state = 'far'; // связь пропала: попробуем позже, каждый раз реже
      m.again = performance.now() + 3000 * 2 ** Math.min(4, m.tries++);
    }
  };
  return (x, z, far, rich = 1) => {
    blocks?.(x, z, far, rich);
    for (const m of all) {
      const away = Math.hypot(m.x - x, m.z - z) - (WIDE[m.name] ?? 0);
      const most = Math.max(far, (GIANTS[m.name] ?? 0) * (rich > 0.3 ? 1 : 0.5));
      if (m.holder) {
        m.holder.visible = away < most + 160;
        if (m.ground) m.ground.visible = away < far + 160;
      } else if (m.state === 'far' && away < most + 420 && performance.now() > m.again) bring(m);
    }
  };
}

const STEP = 12; // длина одного звена моста и тоннеля
const LENS = { red: [0.31, 0xff2418], yellow: [0, 0xffb01c], green: [-0.31, 0x16f584] };
const DARK = { red: 0x3a0c0a, yellow: 0x3a2a08, green: 0x07301e };

const DUG = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc };
// земля: зимой снег лежит неровно, местами проступают прошлогодняя трава и дорожки; в тёплое время газон, осенью в листьях
function groundMaterial(map) {
  // земля всегда под дорогой; там, где вырыта выемка тоннеля, её нет: место отмечено в трафарете
  const m = new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4, ...DUG });
  m.customProgramCacheKey = () => 'ground';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, air, relief);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSpot;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }
${AIR}
${TILT}
${LAWN}`)
      .replace('#include <map_fragment>', `
vec2 spot = mod(vSpot.xz, 4096.0);
float fine = texture2D(map, vMapUv).g, broad = texture2D(map, vMapUv * 0.117 + 0.31).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
float heap = soft(spot * 0.055) * 0.55 + soft(spot * 0.21) * 0.3 + soft(spot * 1.3) * 0.15 + (fine - 0.75) * 0.9;
vec3 dry = mix(vec3(0.17, 0.14, 0.095), vec3(0.3, 0.27, 0.16), soft(spot * 2.7)) * (0.7 + 0.6 * soft(spot * 9.0));
vec3 snowy = texture2D(map, vMapUv).rgb * mix(1.0, broad, 0.8) * vec3(0.8, 0.8, 0.83);
float path = smoothstep(0.035, 0.0, abs(soft(spot * 0.031 + 7.0) - 0.5)) * 0.55, melt = 1.45 - 1.05 * uCover;
if (uCover < 0.999) dry = mix(lawn(spot, vMapUv * 3.0), dry, uCover);
vec3 frost = vec3(0.5, 0.5, 0.0);
if (uFine > 0.5) {
frost = texture2D(crust, vMapUv * 2.0).rgb;
snowMass = smoothstep(melt, melt + 0.15, heap) * (1.0 - path);
snowGlint = snowMass * smoothstep(0.55, 0.9, frost.b) * pow(fract(frost.b * 37.0 + dot(normalize(cameraPosition - vSpot), vec3(5.0, 9.0, 7.0))), 14.0);
}
diffuseColor.rgb *= mix(mix(dry, snowy, smoothstep(melt, melt + 0.15, heap)), mix(vec3(0.27, 0.235, 0.19) * (0.7 + 0.5 * fine) * (1.0 - 0.35 * uSoak), vec3(0.42, 0.41, 0.42), uCover), path);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (uFine > 0.5) normal = tilt(normal, frost.rg, mix(0.7, 1.5, snowMass));');
  };
  return m;
}

// насколько балку уже отогнуло на расстоянии on от середины секции; home — с какой стороны смотрим
function bent(on, home) {
  let most = 0;
  for (const b of this.bends) most = Math.max(most, b.much * Math.exp(-(((on - b.on) / BEND) ** 2)) * -home * b.way);
  return most;
}

export async function createStreets(scene, city, signals, plain = false, ready = async () => {}) {
  await loadTrees();
  const [facade, snowMap, asphaltMap, packedMap, panelMap, turfMap, marks] = await Promise.all([facadeTexture(plain), tiled('snow'), tiled('asphalt'), tiled('packed'), tiled('wall'), tiled('turf'), landmarks(scene, city, ready), loadStock()]);
  packedMap.colorSpace = turfMap.colorSpace = THREE.NoColorSpace; // это высота снега и рисунок травы, а не цвет
  air.uTurf.value = turfMap;
  const lots = await createLots(scene, city, asphaltMap);
  const smooth = facadeMaterial(facade, false), raised = facadeMaterial(facade, true);
  let walls = plain ? smooth : raised;
  const snow = untile(new THREE.MeshLambertMaterial({ map: snowMap }), 0.8);
  const asphalt = asphaltMaterial(asphaltMap, packedMap), bore = boreMaterial(asphaltMap);
  const hole = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });
  const court = untile(new THREE.MeshLambertMaterial({ map: snowMap, color: 0x4f8f78 }), 0.8), rubber = untile(new THREE.MeshLambertMaterial({ map: snowMap, color: 0xb06a4c }), 0.8);
  for (const m of [court, rubber]) seasonal(m, 'dry');
  const roofs = seasonal(untile(new THREE.MeshLambertMaterial({ map: snowMap, vertexColors: true, side: THREE.DoubleSide }), 0.8), 'roof');
  const slush = seasonal(untile(new THREE.MeshLambertMaterial({ map: snowMap, color: 0x9a9894, ...DUG }), 0.8), 'slush');
  const paint = paintMaterial(asphaltMap, packedMap), lines = createLines(city);
  const halo = haloMaterial(), beam = beamMaterial();
  addShape('guard_rail', shape('rail'));
  for (const name of ['road_lamp', 'snow_drift', 'traffic_light']) {
    const holder = new THREE.Group();
    prop(holder, name, 0, 0, 0);
    const geo = fuse(holder);
    // сугроб того же цвета, что снег вокруг, иначе ночью он синий
    if (name === 'snow_drift') for (let i = 0, c = geo.attributes.color; i < c.count; i++) c.setXYZ(i, 0.62, 0.62, 0.645);
    addShape(name, geo);
  }
  const paving = seasonal(untile(new THREE.MeshLambertMaterial({ map: snowMap, color: 0xb4b0aa }), 0.5), 'dry'), curb = new THREE.MeshLambertMaterial({ color: 0x9a9ca0 }), wallMaterial = new THREE.MeshLambertMaterial({ map: panelMap, color: 0xc9c6c0, side: THREE.DoubleSide }), ditch = new THREE.MeshLambertMaterial({ color: 0x3a3e46 });
  const painted = new Map();
  const paintAd = ({ title: big, text: small, back, ink, image }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), g = canvas.getContext('2d');
    const fade = g.createLinearGradient(0, 0, 512, 256);
    fade.addColorStop(0, back);
    fade.addColorStop(1, '#05070c');
    g.fillStyle = fade;
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = `${ink}40`;
    g.lineWidth = 26;
    for (let r = 60; r < 330; r += 62) {
      g.beginPath();
      g.arc(470, 230, r, 0, 7);
      g.stroke();
    }
    g.fillStyle = ink;
    g.textBaseline = 'middle';
    g.font = '800 66px system-ui, sans-serif';
    g.fillText(big, 34, 104, 440);
    g.fillStyle = '#fff';
    g.font = '500 32px system-ui, sans-serif';
    g.fillText(small, 36, 172, 440);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    if (image) new THREE.ImageLoader().load(image, (picture) => { // картинка рекламодателя поверх надписи
      g.drawImage(picture, 0, 0, 512, 256);
      map.needsUpdate = true;
    });
    return new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 });
  };
  const ads = billboards(await loadAds(TOWN)).map((ad) => {
    if (!painted.has(ad)) painted.set(ad, paintAd(ad));
    return painted.get(ad);
  });
  const adGeo = new THREE.PlaneGeometry(6, 3);

  // дальше этого расстояния мелочь не видно: незачем рисовать
  const REACH = { aircon_far: 260, site_pallets: 260, site_heap: 330, site_mixer: 330, site_cabin: 400, tunnel_box: 200, tunnel_fan: 260, antenna: 420, vent: 420, balcony: 520, balcony_open: 420, bench: 210, bin: 160, porch: 280, fence: 260, fence_bars: 280, fence_sheet: 420, fence_brick: 420, park_lamp: 320, parked_a: 330, parked_b: 330, parked_c: 330, parked_d: 330, parked_e: 330, parked_f: 330, play_swing: 260, play_tower: 330, kiosk: 380, sign_cross: 240, sign_yield: 240, sign_main: 200, sign_stop: 240, gate_open: 260, lift_base: 260, dumpster: 260, atm: 240, bikes: 260, charger: 220, stand: 220, art: 420, fountain_dry: 320, snow_drift: 260, guard_rail: 340, school_porch: 420, estate_stone: 300 };
  const SHEETS = { hole: 330, slush: 330, paint: 360, curb: 260, ditch: 260, paving: 440, court: 440, rubber: 440 };
  const SHADELESS = /^(site_top|snow_drift|aircon_far|vent|antenna|ny_string|ny_flake|tunnel_|bin$)/; // их тени не видно, а рисовать пришлось бы дважды
  const POSTS = { site_crane: 1.8, site_cabin: 2.2, site_heap: 2.6, site_pallets: 1.4, site_mixer: 1.9, road_lamp: 0.16, traffic_light: 0.16, billboard: 0.24, kiosk: 1.5, park_lamp: 0.13, play_tower: 0.9, sign_stop: 0.05, dumpster: 1.4, atm: 0.6, charger: 0.4, art: 0.9 };
  const LOOSE = { fence_bars: 1.5, fence_sheet: 1.5, fence_brick: 1.5, fence: 1.5, bench: 0.9, bin: 0.3 }; // это сносится: половина ширины
  // какой удар (м/с) выдержит вещь: сильнее — сломается. heavy — не ломается, а отъезжает
  const HOLD = { road_lamp: 8, traffic_light: 8.5, park_lamp: 5, sign_stop: 1.2, atm: 9, charger: 6, dumpster: 2.5, parked: 2.5 };
  const TRUNK = { spruce: [0.42, 14], silver: [0.36, 12], pine: [0.3, 11], elm: [0.24, 10], ash: [0.22, 9.5], poplar: [0.24, 11], birch: [0.18, 8.5] }; // радиус ствола и прочность
  const lensGeo = new THREE.CircleGeometry(0.125, 18), lens = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  const shine = new THREE.PointsMaterial({ map: glowTexture(), size: 1.9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  shine.onBeforeCompile = (shader) => { // сияние светофора видно только спереди
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 look;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvColor *= smoothstep(0.05, 0.35, dot(look, normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz)));');
  };
  // перекрёстки по кускам карты
  const crossings = new Map();
  const put = (map, x, z, v) => {
    const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };
  const boards = new Map(); // вывески школ и камни с названиями жилых комплексов
  for (const b of city.data.plates ?? []) put(boards, b[0], b[1], b);
  const doors = new Map(); // больницы, аптеки, кафе: крыльцо или дверь с вывеской
  for (const d of city.data.services ?? []) put(doors, d[0], d[1], d);
  for (const j of signals.junctions) put(crossings, j.x, j.z, j);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 24, 24).rotateX(-Math.PI / 2), groundMaterial(snowMap));
  const guv = ground.geometry.attributes.uv;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 300, guv.getY(i) * 300);
  ground.receiveShadow = true;
  scene.add(ground);

  const plates = new Map();
  const plate = (kk, ru) => {
    if (!plates.has(kk)) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 144 });
      const g = canvas.getContext('2d');
      g.fillStyle = '#14508f';
      g.fillRect(0, 0, 512, 144);
      g.strokeStyle = g.fillStyle = '#fff';
      g.lineWidth = 5;
      g.strokeRect(8, 8, 496, 128);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 46px system-ui, sans-serif';
      g.fillText(kk, 256, ru ? 54 : 74, 470);
      g.font = '30px system-ui, sans-serif';
      if (ru) g.fillText(ru, 256, 104, 470);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      plates.set(kk, new THREE.MeshBasicMaterial({ map, color: 0xd8dce4 }));
    }
    return plates.get(kk);
  };
  const plateGeo = new THREE.PlaneGeometry(2.42, 0.66);
  const titles = new Map(), titleGeo = [new THREE.PlaneGeometry(9, 1.05), new THREE.PlaneGeometry(5.4, 1.05)];
  const titled = (kind, words) => {
    const key = kind + words;
    if (!titles.has(key)) {
      const canvas = Object.assign(document.createElement('canvas'), { width: kind ? 512 : 768, height: 96 }), g = canvas.getContext('2d');
      g.fillStyle = kind ? '#22252c' : '#14508f';
      g.fillRect(0, 0, canvas.width, 96);
      g.fillStyle = kind ? '#f0cf8a' : '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${kind ? 58 : 66}px ${kind ? 'Georgia, serif' : 'system-ui, sans-serif'}`;
      g.fillText(words, canvas.width / 2, 51, canvas.width - 40);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      titles.set(key, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 }));
    }
    return titles.get(key);
  };

  const stopGeo = new THREE.PlaneGeometry(1.15, 0.3), stopFront = new THREE.PlaneGeometry(3.5, 0.24), stopNames = new Map();
  const named_ = (name) => {
    if (!stopNames.has(name)) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 64 }), g = canvas.getContext('2d');
      g.fillStyle = '#0f4f94';
      g.fillRect(0, 0, 512, 64);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '600 38px system-ui, sans-serif';
      g.fillText(name, 256, 34, 490);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      stopNames.set(name, new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 }));
    }
    return stopNames.get(name);
  };
  const ry0 = (s, go) => Math.atan2(s.ux * go, s.uz * go);

  const FLAT = [0, 0, 0, 0], PACKED = [0, 1e3, 0, -0.8], BARE = [0, 1e3, 0, -0.1]; // PACKED — двор: ровный укатанный снег без колей
  function* build(t, rich) {
    const group = new THREE.Group();
    const ox = t.i * TILE, oz = t.j * TILE; // точка отсчёта куска: у больших координат не хватает точности
    group.position.set(ox, 0, oz);
    const flat = () => ({ pos: [], uv: [] });
    const strips = { slush: flat(), road: { ...flat(), lane: [] }, bore: flat(), hole: flat(), paint: { ...flat(), lane: [], edge: [], rim: [] }, paving: flat(), curb: flat(), wall: { ...flat(), nor: [] }, ditch: flat(), court: flat(), rubber: flat() };
    // полоса вдоль участка дороги: from..to — расстояние от начала, side — сдвиг вправо
    const strip = (to, s, from, till, side, width, y) => {
      if (till <= from) return;
      const nx = -s.uz, nz = s.ux, bx = s.ax - ox, bz = s.az - oz;
      const p = [[from, side - width / 2], [till, side - width / 2], [till, side + width / 2], [from, side + width / 2]].map(([d, o]) => [bx + s.ux * d + nx * o, bz + s.uz * d + nz * o]);
      const up = s.h0 || s.h1 ? [from, till, till, from].map((d) => (s.h0 + s.h1 > 0 ? Math.max : Math.min)(0, s.h0 + ((s.h1 - s.h0) * d) / s.len)) : FLAT;
      for (const i of [0, 2, 1, 0, 3, 2]) {
        to.pos.push(p[i][0], y + up[i], p[i][1]);
        to.uv.push(p[i][0] / 8, p[i][1] / 8);
        to.lane?.push(side + (i > 1 ? width / 2 : -width / 2), ...lines.ruts(s.road, s.s0 + (i === 1 || i === 2 ? till : from)));
      }
    };
    // линия краской: v — кусок из lines.js, y — высота, snow — свой расчёт снега для точки
    const stroke = (s, v, y = 0.085, snow = null) => {
      const { from, till, side, width, hue = 0, shift = [0, 0] } = v, nx = -s.uz, nz = s.ux, bx = s.ax - ox, bz = s.az - oz, to = strips.paint;
      const bore = !snow && s.h0 + s.h1 < 0 && under(...lines.point(s, (from + till) / 2, 0));
      for (const i of [0, 2, 1, 0, 3, 2]) {
        const far = i === 1 || i === 2, k = i > 1 ? 1 : -1, d = (far ? till + shift[1] : from + shift[0]), o = side + (k * width) / 2;
        const up = s.h0 || s.h1 ? (s.h0 + s.h1 > 0 ? Math.max : Math.min)(0, s.h0 + ((s.h1 - s.h0) * d) / s.len) : 0, x = bx + s.ux * d + nx * o, z = bz + s.uz * d + nz * o;
        to.pos.push(x, y + up, z);
        to.uv.push(x / 8, z / 8);
        to.lane.push(...(snow ? snow(x + ox, z + oz, o) : bore ? [o, 1e3, 0, -9] : [o, ...lines.ruts(s.road, s.s0 + d)]));
        to.edge.push(nx * k, nz * k, width / 2, hue);
        to.rim.push(k);
      }
    };
    // вертикальная грань вдоль дороги: бордюр виден сбоку
    const riser = (to, s, from, till, side, y0, y1, face) => {
      const nx = -s.uz, nz = s.ux, bx = s.ax - ox, bz = s.az - oz, [a, b] = face > 0 ? [till, from] : [from, till];
      const p = [[a, y0], [b, y0], [b, y1], [a, y1]].map(([d, y]) => [bx + s.ux * d + nx * side, y, bz + s.uz * d + nz * side]);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        to.pos.push(...p[i]);
        to.uv.push(0, 0);
      }
    };
    const items = {}; // вещи этого куска: имя → [x, z, поворот, размер, цвет, высота]
    const solids = []; // во что можно врезаться: [x, z, радиус, высота земли, что это]
    const breakables = new Map(), guards = []; // всё, что ломается, и секции отбойника (wreck.js)
    const fragile = (n, v, more) => {
      const what = { n, x: v[0], z: v[1], r: v[2], k: v[3], color: v[4], y: v[5] ?? 0, down: false, ...more };
      breakables.set(keyOf(n, v[0], v[1]), what);
      return what;
    };
    const rails = (x, z, more = 0.3) => city.transit?.claimed(x, z, more);
    const woods = [], stands = []; // деревья и места припаркованных машин: друг сквозь друга не растут
    const put = (name, x, z, r = 0, k = 1, color = null, y = 0, pitch = 0) => { // k — размер, один или по трём осям
      if (y < 3 && rails(x, z)) return; // на рельсах и перронах ничего не стоит
      if (!y && (POSTS[name] || /^(sign_|parked|bin|bench|snow_drift|bus_stop|stop_)/.test(name)) && city.decks.pit(x, z)) return;
      const car = name.startsWith('parked'), beside = (a, b) => Math.abs((x - a) * Math.cos(r) - (z - b) * Math.sin(r)) < 1.3 && Math.abs((x - a) * Math.sin(r) + (z - b) * Math.cos(r)) < 2.7;
      if (car && woods.some(([kind, a, b]) => kind !== 'hedge' && beside(a + ox, b + oz))) return; // место занято деревом
      if (car) stands.push(beside);
      (items[name] ??= []).push([x, z, r, k, color, y, pitch]);
      if (name === 'park_lamp') {
        lights.push([x, z, 9, 6, 0.85]);
        heads.push([x - ox, y + (shape(name)?.boundingBox?.max.y ?? 3.4) - 0.35, z - oz, 6]);
      }
      const item = items[name].at(-1), i = items[name].length - 1, parked = car;
      if (parked || HOLD[name]) {
        const what = fragile(name, item, { i, hold: HOLD[parked ? 'parked' : name], heavy: parked || name === 'dumpster', solids: [] });
        for (const d of parked ? [-1.3, 1.3] : [0]) what.solids.push([x + Math.sin(r) * d, z + Math.cos(r) * d, parked ? 0.86 : POSTS[name], y, what]);
        solids.push(...what.solids);
      } else if (POSTS[name]) solids.push([x, z, POSTS[name], y]);
      if (LOOSE[name]) item.what = fragile(name, item, { i, loose: true, flat: name.startsWith('fence') });
      if (name === 'guard_rail') guards.push({ i, x, z, r, ux: Math.cos(r), uz: -Math.sin(r), bends: [], give: bent });
    };
    const free = (x, z, gap = 1.5) => city.roadAt(x, z).gap > gap && !city.decks.pit(x, z) && !city.blocked(x, z) && !city.claimed(x, z) && !city.paved(x, z, 1.5);
    const lots = city.venues.some((v) => Math.abs(v.x - ox - TILE / 2) < 190 && Math.abs(v.z - oz - TILE / 2) < 190);
    const inTile = (x, z) => x >= ox && x < ox + TILE && z >= oz && z < oz + TILE;
    const taken = new Set(), halts = [...city.around(ox + 1, oz + 1)].flatMap(([, q]) => q.stops);
    // порода одна на всю улицу или квартал: карагачи, тополя, берёзы; в парках ели и сосны
    // рекламные щиты: на проспектах раз в квартал; перед лицом щита деревья не растут
    const adSpot = (s) => (s.level < 2 && Math.floor(s.s0 / 90) % 3 === 1 && s.len > 40 ? [s.ax + s.ux * s.len * 0.3 - s.uz * (s.width / 2 + 4.6), s.az + s.uz * s.len * 0.3 + s.ux * (s.width / 2 + 4.6)] : null);
    const open = t.roads.flatMap((s) => { const p = adSpot(s); return p ? [[...p, s.ux, s.uz]] : []; });
    const hides = (x, z) => open.some(([px, pz, ux, uz]) => { const f = (px - x) * ux + (pz - z) * uz, o = Math.abs((x - px) * uz - (z - pz) * ux); return f > -2 && f < 38 && o < 5; });
    const tree = (x, z, scale = 1, kind = null) => {
      if (open.length && hides(x, z)) return;
      const n = dice(x, z, 7), row = dice(Math.floor(x / 120), Math.floor(z / 120), 12);
      kind ??= n < 0.14 ? 'spruce' : n < 0.2 ? 'silver' : row < 0.42 ? (n < 0.65 ? 'elm' : 'ash') : row < 0.62 ? 'poplar' : row < 0.78 ? 'birch' : n < 0.6 ? 'ash' : 'elm';
      const spot = `${Math.round(x / 2.4)},${Math.round(z / 2.4)}`;
      if (kind !== 'hedge') {
        if (taken.has(spot) || city.decks.pit(x, z) || stands.some((beside) => beside(x, z)) || halts.some((q) => Math.hypot(q.x - x, q.z - z) < 6.5)) return; // на остановке деревьев нет
        taken.add(spot);
      }
      const size = scale * (0.8 + dice(x, z, 1) * 0.4);
      if (kind !== 'hedge') {
        const [r, hold] = TRUNK[kind], what = fragile('tree', [x, z, 0, size], { kind, i: woods.length, hold: hold * Math.sqrt(size), trunk: r });
        solids.push([x, z, r, 0, what]);
      }
      woods.push([kind, x - ox, z - oz, size]);
    };
    const quadOn = (to, p, y) => {
      for (const i of [0, 2, 1, 0, 3, 2]) {
        to.pos.push(p[i][0] - ox, y, p[i][1] - oz);
        to.uv.push((p[i][0] - ox) / 8, (p[i][1] - oz) / 8);
        to.lane?.push(...(to.edge ? BARE : PACKED));
        to.edge?.push(0, 1, 0, 0);
        to.rim?.push(0);
      }
    };
    // площадка по контуру: стоянка, двор, корт
    const area = (name, ring, y) => {
      const flatRing = ring.map(([x, z]) => new THREE.Vector2(x - ox, z - oz)), to = strips[name];
      for (const f of THREE.ShapeUtils.triangulateShape(flatRing, [])) {
        const [a, b, c] = f.map((i) => flatRing[i]), up = (b.y - a.y) * (c.x - a.x) > (b.x - a.x) * (c.y - a.y);
        for (const v of up ? [a, b, c] : [a, c, b]) {
          to.pos.push(v.x, y, v.y);
          to.uv.push(v.x / 8, v.y / 8);
          to.lane?.push(...PACKED);
        }
      }
    };
    const yard = (a, b, c, d) => {
      const up = (b[1] - a[1]) * (c[0] - a[0]) > (b[0] - a[0]) * (c[1] - a[1]);
      quadOn(strips.road, up ? [a, d, c, b] : [a, b, c, d], 0.03);
    };
    // чужие дороги рядом: свои соседи по перекрёстку уже учтены в скруглении
    const rivals = (s) => {
      const { road } = s, ends = [road.from, road.to], list = [];
      for (const [, o] of city.around(ox + 1, oz + 1)) for (const r of o.roads) {
        if (r.road === road || ends.includes(r.road.from) || ends.includes(r.road.to)) continue;
        if (Math.abs((r.h0 ?? 0) + r.h1 - s.h0 - s.h1) > 5) continue; // другой этаж
        const reach = (s.len + r.len) / 2 + 24;
        if (Math.abs(r.ax + r.bx - s.ax - s.bx) / 2 < reach && Math.abs(r.az + r.bz - s.az - s.bz) / 2 < reach) list.push(r);
      }
      return (x, z) => {
        let gap = Infinity;
        for (const r of list) {
          const k = Math.max(0, Math.min(r.len, (x - r.ax) * r.ux + (z - r.az) * r.uz));
          gap = Math.min(gap, Math.hypot(x - r.ax - r.ux * k, z - r.az - r.uz * k) - r.width / 2);
        }
        return gap;
      };
    };
    // пешеходный переход на своём месте: зебра, островок, сходы с тротуара и знаки с двух сторон
    const crossing = (s, q, w) => {
      const d = q.d - s.s0, { road } = s, ry = Math.atan2(s.ux, s.uz);
      for (const v of lines.zebra(s, q)) stroke(s, v, 0.087);
      if (q.flags & 2 && !road.one && w > 14 && !rails(q.x, q.z)) for (const k of [-1, 1]) {
        const a = k > 0 ? 2.3 : -4.7;
        strip(strips.paving, s, d + a, d + a + 2.4, 0, 1.3, 0.16);
        for (const side of [-1, 1]) riser(strips.curb, s, d + a, d + a + 2.4, side * 0.65, 0.03, 0.16, -side);
        put('sign_main', s.ax + s.ux * (d + a + 1.2), s.az + s.uz * (d + a + 1.2), ry + (k > 0 ? 0 : Math.PI));
      }
      if (s.level > 2 || Math.abs(s.h0 + s.h1) > 0.7) return;
      for (const side of road.one ? [1, -1] : [-1, 1]) {
        const x = s.ax + s.ux * d - s.uz * side * (w / 2 + 3.4), z = s.az + s.uz * d + s.ux * side * (w / 2 + 3.4);
        if (city.roadAt(x, z, road).gap < 1.5 || city.blocked(x, z)) continue;
        strip(strips.paving, { ax: s.ax + s.ux * d, az: s.az + s.uz * d, ux: -s.uz, uz: s.ux }, side > 0 ? w / 2 : -w / 2 - PATH - HALF, side > 0 ? w / 2 + PATH + HALF : -w / 2, 0, 3.6, 0.1);
        // знак — справа по ходу, перед переходом
        const back = road.one ? -1 : -side, px = s.ax + s.ux * (d + back * 2.7) - s.uz * side * (w / 2 + 0.95), pz = s.az + s.uz * (d + back * 2.7) + s.ux * side * (w / 2 + 0.95);
        if (rich > 0.2 && city.roadAt(px, pz, road).gap > 0.5) put('sign_cross', px, pz, ry + (back < 0 ? Math.PI : 0));
      }
    };
    // эстакада: перила, борт, опоры; пониже — насыпь с бетонной стенкой
    const face = (a, b, y0, y1, out, start = 0, crest = null) => { // вертикальный лист между точками a и b, лицом туда, куда смотрит out; crest — где верх рисунка
      const flip = (b[0] - a[0]) * out[1] - (b[1] - a[1]) * out[0] < 0, [p, q] = flip ? [b, a] : [a, b], [p0, q0] = flip ? [y0[1], y0[0]] : y0, [p1, q1] = flip ? [y1[1], y1[0]] : y1;
      const v = [[p, p0], [q, q0], [q, q1], [p, p1]], long = Math.hypot(q[0] - p[0], q[1] - p[1]), top = crest === null ? [p1, q1] : flip ? [crest[1], crest[0]] : crest;
      for (const i of [0, 2, 1, 0, 3, 2]) {
        const far = i === 1 || i === 2;
        strips.wall.pos.push(v[i][0][0] - ox, v[i][1], v[i][0][1] - oz);
        strips.wall.nor.push(out[0], 0, out[1]);
        strips.wall.uv.push((flip ? -start - (far ? 0 : long) : start + (far ? long : 0)) / 6, 1 + (v[i][1] - top[far ? 1 : 0]) / 6);
      }
    };
    // рядом на той же высоте другая дорога: борта и стенки там не нужно
    const joints = (s) => {
      const others = [...(city.tileAt(s.ax, s.az)?.decks ?? []), ...(city.tileAt(s.bx, s.bz)?.decks ?? [])].filter((r) => r.road !== s.road);
      return (x, z, h) => others.some((r) => {
        const k = Math.max(0, Math.min(r.len, (x - r.ax) * r.ux + (z - r.az) * r.uz));
        return Math.abs(topOf(r, k) - h) < 1.2 && Math.hypot(x - r.ax - r.ux * k, z - r.az - r.uz * k) < r.width / 2 + 0.5;
      });
    };
    const even = (cuts, step) => { // между отметками — равные куски около step метров
      const out = [cuts[0]];
      for (let i = 0; i + 1 < cuts.length; i++) for (let k = 1, n = Math.max(1, Math.round((cuts[i + 1] - cuts[i]) / step)); k <= n; k++) out.push(cuts[i] + ((cuts[i + 1] - cuts[i]) * k) / n);
      return out;
    };
    const deck = (s, w, at) => {
      const cuts = [0, s.len], ry = Math.atan2(s.ux, s.uz), pitch = -Math.atan2(s.h1 - s.h0, s.len), joined = joints(s);
      if ((s.h0 - OPEN) * (s.h1 - OPEN) < 0) cuts.splice(1, 0, ((OPEN - s.h0) / (s.h1 - s.h0)) * s.len);
      const line = even(cuts, 12);
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], y = [topOf(s, a), topOf(s, b)], mid = (y[0] + y[1]) / 2, long = (b - a) / 12;
        if (b - a < 0.05 || mid < 0.3) continue;
        // над проезжей частью всегда пролёт
        const [mx, mz] = at((a + b) / 2, 0), below = city.roadAt(mx, mz, s.road, 0), over = mid > OPEN || (mid > 3.4 && below.gap < (b - a) / 2);
        for (const side of [-1, 1]) {
          const free = [0.15, 0.5, 0.85].every((k) => !joined(...at(a + (b - a) * k, side * (w / 2 + 0.6)), topOf(s, a + (b - a) * k)));
          if (!free) continue;
          const [x, z] = at((a + b) / 2, side * (w / 2 + 0.02));
          put('bridge_side', x, z, side > 0 ? ry : ry + Math.PI, [1, 1, long * 1.004], null, mid, side > 0 ? pitch : -pitch);
          if (!over) face(at(a, side * (w / 2 + 0.28)), at(b, side * (w / 2 + 0.28)), [0, 0], y, [-s.uz * side, s.ux * side], s.s0 + a, y.map((h) => h - 0.9));
        }
        if (!over) continue;
        // низ пролёта и опоры
        const large = w > 9, tall = (mid - 1.15) / 5.95;
        put(large ? 'span_l' : 'span_s', mx, mz, ry, [(w + 0.6) / (large ? 12.3 : 7.3), 1, long * 1.004], null, mid, pitch);
        if (Math.floor((s.s0 + a) / 24) !== Math.floor((s.s0 + b) / 24) || s.len < 20) {
          const legs = (w > 12 ? [-0.28, 0.28] : [0]).map((k) => at((a + b) / 2, w * k)).filter(([x, z]) => city.roadAt(x, z, null, 0).gap > 1.1);
          for (const [x, z] of legs) {
            put('bridge_leg', x, z, ry, [1, tall, 1]);
            solids.push([x, z, 0.8]);
          }
          if (legs.length) put('bridge_head', mx, mz, ry, [w * 0.88, tall, 1]);
        }
        // торец насыпи там, где начинается пролёт
        for (const [d, h] of [[a, y[0]], [b, y[1]]]) if (Math.abs(h - OPEN) < 0.02) {
          const dir = d === a ? 1 : -1;
          face(at(d, -w / 2 - 0.28), at(d, w / 2 + 0.28), [0, 0], [h - 0.05, h - 0.05], [s.ux * dir, s.uz * dir]);
        }
      }
    };
    // дорога под землёй: выемка с подпорными стенами, порталы и тоннель с панелями и светом
    const under = (x, z) => [...(city.tileAt(x, z)?.decks ?? [])].some((s) => {
      const d = (x - s.ax) * s.ux + (z - s.az) * s.uz;
      return d > -0.4 && d < s.len + 0.4 && Math.abs((z - s.az) * s.ux - (x - s.ax) * s.uz) < s.width / 2 && roofed(s, Math.max(0.01, Math.min(s.len - 0.01, d)));
    });
    const cut = (s, w, at, cap) => {
      const ry = Math.atan2(s.ux, s.uz), pitch = -Math.atan2(s.h1 - s.h0, s.len), joined = joints(s), wide = (w + 0.6) / 12.6, lids = s.cover ?? [], near = rich > 0.3;
      const line = even([0, ...lids.flat().filter((d) => d > 0.05 && d < s.len - 0.05), s.len], 12);
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], c = (a + b) / 2, y = [topOf(s, a), topOf(s, b)], mid = (y[0] + y[1]) / 2, [mx, mz] = at(c, 0), long = b - a;
        const p = a < 0.05 ? cap[0] : 0, q = b > s.len - 0.05 ? cap[1] : 0, part = Math.floor((s.s0 + c) / STEP), lid = lids.some(([v, u]) => c > v && c < u);
        strip(lid ? strips.bore : strips.road, s, a - p, b + q, 0, w, 0.05);
        if (lid) {
          put('tunnel_ring', mx, mz, ry, [wide, 1, (long + p + q) / 12], null, mid, pitch);
          if (near && part % 4 === 1) put('tunnel_fan', mx, mz, ry, 1, null, mid);
          if (near && part % 3 === 0) for (const side of [-1, 1]) put('tunnel_box', ...at(c, side * (w / 2 + 0.28)), side > 0 ? ry - Math.PI / 2 : ry + Math.PI / 2, 1, null, mid);
          // портал там, где потолок кончается; лицом наружу
          for (const [d, dir] of [[a, -1], [b, 1]]) if (!under(...at(d + dir * 1.2, 0)) && !lids.some(([v, u]) => d + dir * 0.6 > v && d + dir * 0.6 < u)) {
            put('tunnel_portal', ...at(d, 0), dir > 0 ? ry : ry + Math.PI, [(w + 0.6) / 12, 1, 1], null, topOf(s, d) + FLOOR);
            const o = (7.06 * (w + 0.6)) / 12, floor = topOf(s, d);
            for (const side of [-1, 1]) {
              const [px, pz] = at(d, side * o); // опора не должна стоять на соседней подземной полосе
              const busy = [...(city.tileAt(px, pz)?.decks ?? [])].some((n) => {
                const e = (px - n.ax) * n.ux + (pz - n.az) * n.uz;
                return n.road !== s.road && e > -1 && e < n.len + 1 && Math.abs(topOf(n, e) - floor) < 3 && Math.abs((pz - n.az) * n.ux - (px - n.ax) * n.uz) < n.width / 2 + 0.3;
              });
              if (busy) continue;
              put('portal_leg', px, pz, dir > 0 ? ry : ry + Math.PI, 1, null, floor + FLOOR);
              solids.push([px, pz, 0.8, floor]);
            }
          }
          continue;
        }
        strip(strips.hole, { ...s, h0: 0, h1: 0 }, a - Math.min(p, 0.7), b + Math.min(q, 0.7), 0, w + 0.64, 0);
        for (const side of [-1, 1]) {
          const free = [0.15, 0.5, 0.85].every((k) => !joined(...at(a + long * k, side * (w / 2 + 0.6)), topOf(s, a + long * k)));
          if (!free) continue;
          const wall = side * (w / 2 + 0.3);
          face(at(a - p, wall), at(b + q, wall), y, [0.12, 0.12], [s.uz * side, -s.ux * side], s.s0 + a, [0, 0]);
          strip(strips.paving, s, a - p, b + q, side * (w / 2 + 0.12), 0.42, 0.2);
          if (mid < -0.7) put('bridge_side', ...at(c, side * (w / 2 + 0.8)), side > 0 ? ry + Math.PI : ry, [1, 1, (long + p + q) / 12], null, 0.04); // ограда наверху, орнаментом в выемку
          if (s.level < 3 && part % 3 === 0) {
            const [x, z] = at(c, side * (w / 2 + 1.5));
            if (city.roadAt(x, z, s.road).gap < 0.6 || city.blocked(x, z) || city.decks.pit(x, z)) continue;
            put('road_lamp', x, z, ry + (side > 0 ? Math.PI / 2 : -Math.PI / 2));
            lamp([...at(c, side * (w / 2 - 1.5)), mid], at(c, side * (w / 2 - 0.4)), s.level < 2 ? 0 : 1);
          }
        }
      }
    };
    // лампа: где светлое место на земле [x, z, высота земли], где сама голова фонаря и какой свет
    const lights = [], heads = [], named = new Set(), merry = festive(now());
    const lamp = ([x, z, y], [hx, hz], tone) => {
      if (y > -1 && y < 2) lights.push([x, z, 19, tone, 1]);
      heads.push([hx - ox, 7.85 + y, hz - oz, tone]);
    };
    let made = 0;
    for (const s of t.roads) {
      if (++made % 4 === 0) yield;
      const { road, width: w, level, len } = s;
      const sunk = Math.min(s.h0, s.h1) < -0.05, cap = sunk ? s.tight.map((v) => (v ? 0.02 : 1.2)) : Array(2).fill(s.h0 + s.h1 > 0.7 ? 1.6 : Math.min(w * 0.35, 5)), lift = 0.012 - level * 0.002 + (road.id % 9) * 0.0012, [start, finish] = road.ends;
      if (!sunk && s.h0 + s.h1 < 0.7) strip(strips.slush, s, -cap[0], len + cap[1], 0, w + (level === 4 ? 0.9 : level === 3 ? 2.2 : 3), 0.012 + lift);
      if (!sunk) {
        const cuts = [-cap[0] * 0.8, ...lines.breaks(s), len + cap[1] * 0.8];
        for (let i = 0; i + 1 < cuts.length; i++) strip(strips.road, s, cuts[i], cuts[i + 1], 0, w, 0.05 + lift);
      }
      const from = Math.max(0, start.m - s.s0), till = Math.min(len, road.len - finish.m - s.s0);
      const zebras = road.zebras.filter((q) => q.d > s.s0 - 6 && q.d < s.s0 + len + 6), n0 = rivals(s);
      // под крышей тоннеля краска чистая и светлая, снаружи в снегу: линия делится у портала
      const lids = (s.cover ?? []).flat().filter((d) => d > 0.3 && d < len - 0.3).sort((a, b) => a - b);
      for (const v of lines.lanes(s)) {
        const cuts = [v.from, ...lids.filter((d) => d > v.from && d < v.till), v.till];
        for (let i = 0; i + 1 < cuts.length; i++) stroke(s, { ...v, from: cuts[i], till: cuts[i + 1], shift: [i ? 0 : v.shift[0], i + 2 < cuts.length ? 0 : v.shift[1]] });
      }
      for (const q of zebras) if (q.d >= s.s0 && q.d < s.s0 + len) crossing(s, q, w);
      const at = (d, o) => [s.ax + s.ux * d - s.uz * o, s.az + s.uz * d + s.ux * o];
      const ry = Math.atan2(s.ux, s.uz), tone = level < 2 ? 0 : 1; // на проспектах белые светодиоды, в переулках рыжий свет
      const tall = Math.max(s.h0, s.h1) > 0.35;
      if (tall) deck(s, w, at);
      if (sunk) cut(s, w, at, cap);
      if (tall && level < 3) for (let d = 6; d < len; d += 9) for (const side of road.one ? [1] : [-1, 1]) {
        const n = Math.floor((s.s0 + d) / 9), [x, z] = at(d, side * (w / 2 + 0.25)), y = topOf(s, d);
        if (n % 4 || city.roadAt(x, z, road, y).gap < 0.4) continue;
        put('road_lamp', x, z, ry + (side > 0 ? Math.PI / 2 : -Math.PI / 2), 1, null, y);
        lamp([...at(d, side * (w / 2 - 1.5)), y], at(d, side * (w / 2 - 1.6)), tone);
      }
      if (level < 3 && !road.link && !tall && !sunk) {
        // бордюр, арык и тротуар идут до самого скругления угла; рядом с чужой дорогой и домом прерываются
        for (const [side, key] of [[-1, 'L'], [1, 'R']]) {
          const run = (edge, o, step, draw, dips = [], still = true) => {
            const a = Math.max(0, start[key][edge] - s.s0), b = Math.min(len, road.len - finish[key][edge] - s.s0);
            for (const [p, q] of without(a, b, dips)) for (let d = p; d < q - 0.05; d += step) {
              const e = Math.min(q, d + step), free = [d + 0.2, (d + e) / 2, e - 0.2].every((v) => {
                const [x, z] = at(v, side * o);
                return n0(x, z) > 0.6 && !rails(x, z, 0) && (!still || !city.blocked(x, z)) && !(lots && city.paved(x, z, 0.6));
              });
              if (free) draw(d, e);
            }
          };
          const dips = zebras.map((q) => [q.d - s.s0 - 2, q.d - s.s0 + 2]), median = road.one && side < 0;
          run('k', w / 2 + 0.6, 6, (d, e) => {
            strip(strips.curb, s, d, e, side * (w / 2 + 0.3), 0.28, 0.17);
            riser(strips.curb, s, d, e, side * (w / 2 + 0.16), 0.03, 0.17, side);
          }, dips, false);
          if (median) continue; // слева от односторонней — разделительная полоса
          if (level < 2 || dice(s.s0, side) < 0.7) run('g', w / 2 + 2, 6, (d, e) => {
            strip(strips.curb, s, d, e, side * (w / 2 + 1.55), 0.2, 0.13);
            strip(strips.ditch, s, d, e, side * (w / 2 + 1.95), 0.62, 0.06);
            strip(strips.curb, s, d, e, side * (w / 2 + 2.35), 0.2, 0.13);
          }, dips);
          run('p', w / 2 + PATH, 6, (d, e) => {
            strip(strips.paving, s, d, e, side * (w / 2 + PATH), HALF * 2, 0.13);
            riser(strips.curb, s, d, e, side * (w / 2 + PATH - HALF), 0, 0.13, side);
          });
        }
        for (let d = 6; d < len; d += 9)
          for (const side of road.one ? [1] : [-1, 1]) {
            const n = Math.floor((s.s0 + d) / 9), [x, z] = at(d, side * (w / 2 + (n % 4 ? 3.8 : 1.3)));
            if (!free(x, z, 1)) continue;
            if (n % 4 === 0) {
              put('road_lamp', x, z, ry + (side > 0 ? Math.PI / 2 : -Math.PI / 2));
              const [px, pz] = at(d, side * (w / 2 - 1.5));
              lamp([px, pz, 0], at(d, side * (w / 2 - 0.55)), tone);
              // к Новому году: снежинки на столбах и гирлянды поперёк улицы
              if (merry && rich > 0.3 && level < 3 && n % 8 === 0) put('ny_flake', ...at(d, side * (w / 2 + 0.05)), side > 0 ? ry : ry + Math.PI, 1, null, 5.1);
              if (merry && rich > 0.3 && side > 0 && level < 2 && w < 26 && n % 16 === 4) put('ny_string', ...at(d + 4, 0), ry, [w + 2, 1, 1], null, 8.6);
            } else if (rich > 0.6 || n % 2) tree(x, z);
            if (rich > 0.35 && n % 7 === 3) {
              const [bx, bz] = at(d + 2, side * (sidewalk(w) - 1.7)), face = ry + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
              if (free(bx, bz)) put('bench', bx, bz, face);
              const [cx, cz] = at(d + 3.4, side * (sidewalk(w) - 1.7));
              if (free(cx, cz)) put('bin', cx, cz);
            }
          }
        if (rich > 0.6)
          for (let d = 4; d < len; d += 9)
            for (const side of [-1, 1]) {
              const [x, z] = at(d, side * (w / 2 + 0.9));
              if (dice(x, z) < 0.55 || city.roadAt(x, z, road).gap < 1.5 || (lots && city.paved(x, z, 3))) continue;
              halts.every((q) => Math.hypot(q.x - x, q.z - z) > 13) && put('snow_drift', x, z, ry + Math.PI / 2, 0.6 + dice(x, z, 2) * 0.4);
            }
        // киоски и рекламные щиты
        if (rich > 0.3 && len > 40 && level > 0) {
          const [x, z] = at(len * 0.6, sidewalk(w) + 3.4);
          if (dice(x, z, 3) < 0.3 && free(x, z, 3) && [[2, 2], [-2, 2], [2, -2], [-2, -2]].every(([a, b]) => !city.blocked(x + a, z + b))) put('kiosk', x, z, ry + Math.PI / 2);
        }
        if (adSpot(s)) {
          const [x, z] = adSpot(s), r = ry + Math.PI; // лицом к тем, кто едет навстречу
          if (free(x, z, 3)) {
            put('billboard', x, z, r);
            const board = new THREE.Mesh(adGeo, ads[Math.floor(dice(x, z, 5) * ads.length)]);
            board.position.set(x - ox + Math.sin(r) * 0.19, 6.2, z - oz + Math.cos(r) * 0.19);
            board.rotation.y = r;
            group.add(board);
          }
        }
        if (road.one && level === 0 && !road.link)
          for (let d = Math.max(from, 2); d < till - 2; d += 4) {
            const [x, z] = at(d, -(w / 2 + 0.5)); // балка твёрдая: у съездов и выездов её быть не должно
            if ([-2.4, 0, 2.4].every((k) => { const p = at(d + k, -(w / 2 + 0.5)); return city.roadAt(...p, road).gap > 0.5 && !city.paved(...p); })) put('guard_rail', x, z, ry - Math.PI / 2);
          }
      }
      const [kk, ru] = city.data.names[s.name];
      if (level < 3 && !tall && !sunk && kk && !named.has(kk) && len > 25) {
        named.add(kk);
        const [x, z] = at(len * 0.4, w / 2 + 2.9);
        if (city.roadAt(x, z).gap > 0.5 && !city.blocked(x, z)) {
          prop(group, 'street_sign', x - ox, 0, z - oz, ry + Math.PI);
          const text = new THREE.Mesh(plateGeo, plate(kk, ru));
          text.position.set(x - ox - s.ux * 0.09, 3, z - oz - s.uz * 0.09);
          text.rotation.y = ry + Math.PI;
          group.add(text);
        }
      }
    }
    // перекрёсток со светофором: стоп-линия, зебра, стойка справа
    const heads3 = [];
    const patch = (a, along, across, long, wide) => {
      const fx = Math.sin(a.h), fz = Math.cos(a.h), base = { ax: a.x + fx * along, az: a.z + fz * along, ux: fx, uz: fz, h0: 0, h1: 0, len: 1 };
      const { segment } = city.roadAt(a.x - fx, a.z - fz), s = segment?.road === a.road ? segment : null, y = 0.087 + (a.y ??= city.decks.at(a.x, a.z, 0, a.h));
      if (s && lines.over(s, ...lines.point(base, long / 2, across), true)) return;
      stroke(base, { from: 0, till: long, side: across, width: wide }, y, () => BARE);
    };
    // стрелка на полосе: фигуры в метрах, x — вправо, y — вперёд
    const arrow = (to, a, along, across, lane) => {
      const fx = Math.sin(a.h), fz = Math.cos(a.h), spot = (x, y) => [a.x + fx * (along + y) - fz * (across + x), a.z + fz * (along + y) + fx * (across + x)];
      const [mx, mz] = spot(0, 2);
      if (a.road && city.roadAt(mx, mz, a.road).gap < 0 || city.roadAt(mx, mz).gap > -1.2 || Math.min(a.y ?? 0, city.decks.along(a.road, mx, mz)) < -0.3) return;
      const quad = (...p) => quadOn(to, p.map(([x, y]) => spot(x, y)).reverse(), 0.088 + (a.y ?? 0));
      const { left, straight, right } = lane;
      if (!left && !straight && !right) return;
      quad([-0.09, 0], [0.09, 0], [0.09, straight ? 3.6 : 2.5], [-0.09, straight ? 3.6 : 2.5]);
      if (straight) quad([-0.36, 3.5], [0.36, 3.5], [0, 5], [0, 5]);
      for (const k of [...(left ? [-1] : []), ...(right ? [1] : [])]) {
        const p = [[0, 2.35], [0.62 * k, 2.95], [0.62 * k, 3.25], [0, 2.7]], q = [[0.6 * k, 2.55], [1.25 * k, 3.35], [0.6 * k, 3.7], [0.6 * k, 3.7]];
        for (const f of [p, q]) quad(...(k > 0 ? f : [f[1], f[0], f[3], f[2]]));
      }
    };
    // углы перекрёстков: асфальт до скругления и бордюр по дуге
    yield;
    for (const c of t.corners) {
      if (++made % 12 === 0) yield;
      const base = city.decks.nodes.get(`${c.x},${c.z}`) ?? 0, y = base + 0.0495 + 0.012 - c.level * 0.002, far = (q, r) => [c.c[0] + ((q[0] - c.c[0]) / c.r) * r, c.c[1] + ((q[1] - c.c[1]) / c.r) * r];
      for (let i = 0; i + 1 < c.arc.length; i++) {
        const [p, q] = [c.arc[i], c.arc[i + 1]], up = (p[1] - c.p[1]) * (q[0] - c.p[0]) > (p[0] - c.p[0]) * (q[1] - c.p[1]);
        const tri = up ? [c.p, p, q] : [c.p, q, p];
        for (const v of tri) {
          strips.road.pos.push(v[0] - ox, y, v[1] - oz);
          strips.road.uv.push((v[0] - ox) / 8, (v[1] - oz) / 8);
          strips.road.lane.push(0, 1e3, 0, -0.26 - c.level * 0.06);
          if (base < -0.1) {
            strips.hole.pos.push(v[0] - ox, 0, v[1] - oz);
            strips.hole.uv.push(0, 0);
          }
        }
        if (!c.curb || Math.abs(base) > 0.3 || lots && city.paved(p[0], p[1], 1)) continue;
        const [a, b] = up ? [p, q] : [q, p], ring = [far(a, c.r - 0.16), far(b, c.r - 0.16), far(b, c.r - 0.44), far(a, c.r - 0.44)];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          strips.curb.pos.push(ring[k][0] - ox, 0.17, ring[k][1] - oz);
          strips.curb.uv.push(0, 0);
        }
        const face = [[a, 0.03], [b, 0.03], [b, 0.17], [a, 0.17]].map(([v, h]) => [far(v, c.r - 0.16), h]);
        for (const k of [0, 1, 2, 0, 2, 3]) {
          strips.curb.pos.push(face[k][0][0] - ox, face[k][1], face[k][0][1] - oz);
          strips.curb.uv.push(0, 0);
        }
      }
    }
    for (const j of crossings.get(`${t.i},${t.j}`) ?? []) for (const a of j.approaches) {
      const w = a.width, half = a.road.one ? w : w / 2;
      // стоп-линия из кусков: там, где подходит чужая дорога, её нет
      for (let n = Math.max(1, Math.round((half - 0.5) / 0.9)), wide = (half - 0.5) / n, i = 0; i < n; i++) patch(a, -0.7, (a.road.one ? 0 : w / 4) + (i - (n - 1) / 2) * wide, STOP, wide);
      // перехода на карте нет ни на одном подъезде: рисуем обычный
      if (j.approaches.every((v) => !v.crossed)) for (let n = Math.floor((w - 0.9) / 1.05), i = 0; i <= n; i++) patch(a, 1.4, (i - n / 2) * 1.05, 3, 0.5);
      const count = lanesOf(a.road);
      if (a.level < 3 && !j.walkers) arrows(count, a.moves).forEach((lane, i) => {
        const across = (a.road.one ? 0 : w / 4) + (i - (count - 1) / 2) * 3.5;
        for (const back of [9, 34]) arrow(strips.paint, a, -back, across, lane);
      });
      const rx = -Math.cos(a.h), rz = Math.sin(a.h);
      for (const o of [w / 2 + 1.3, w / 2 + 2.4, w / 2 + 4]) {
        const x = a.x + rx * o - Math.sin(a.h) * 0.9, z = a.z + rz * o - Math.cos(a.h) * 0.9;
        if (city.roadAt(x, z, a.road).gap < 0.3 || city.blocked(x, z) || rails(x, z)) continue;
        const r = a.h + Math.PI, c = Math.cos(r), s = Math.sin(r);
        put('traffic_light', x, z, r);
        for (const [lx, ly] of [[-4.6, 5.75], [0, 3.1]]) heads3.push({ j, group: a.group, r, x: x + lx * c + 0.125 * s - ox, y: ly, z: z - lx * s + 0.125 * c - oz });
        break;
      }
    }
    // остановки: место, название, павильон, лавка и урна — с карты
    yield;
    for (const stop of t.stops) {
      const { segment: s } = city.roadAt(stop.x, stop.z);
      if (!s || s.level > 3) continue;
      const d = Math.max(2, Math.min(s.len - 2, (stop.x - s.ax) * s.ux + (stop.z - s.az) * s.uz)), side = (stop.x - s.ax) * -s.uz + (stop.z - s.az) * s.ux > 0 ? 1 : -1, w = s.width;
      const at = (along, o) => [s.ax + s.ux * (d + along) - s.uz * side * o, s.az + s.uz * (d + along) + s.ux * side * o], face = Math.atan2(side * s.uz, -side * s.ux), go = s.road.one ? 1 : side;
      const ok = (x, z, gap = 0.9) => city.roadAt(x, z).gap > gap && !city.blocked(x, z);
      if (s.level < 3) {
        for (let k = -9; k < 9; k += 3) { // площадка вдоль бордюра и жёлтый зигзаг, где нельзя стоять
          if (ok(...at(k + 1.5, w / 2 + 2.4))) strip(strips.paving, s, d + k, d + k + 3, side * (w / 2 + 2.75), 4.7, 0.135);
          const zig = (p, q) => {
            const [ax, az] = at(...p), [bx, bz] = at(...q), len = Math.hypot(bx - ax, bz - az);
            stroke({ ax, az, ux: (bx - ax) / len, uz: (bz - az) / len, h0: 0, h1: 0, len }, { from: 0, till: len, side: 0, width: LINE, hue: 1 }, 0.0875, (x, z) => [(z - s.az) * s.ux - (x - s.ax) * s.uz, w / 2 + 1.2, ...lines.ruts(s.road, s.s0 + d).slice(1)]);
          };
          zig([k, w / 2 - 0.45], [k + 1.5, w / 2 - 2.3]);
          zig([k + 1.5, w / 2 - 2.3], [k + 3, w / 2 - 0.45]);
        }
      }
      const roof = stop.flags & 1 || !(stop.flags & 32) && s.level < 2, [x, z] = at(0, w / 2 + (s.level < 3 ? 3.6 : 2.2));
      // на проспектах — стеклянные и тёплые павильоны, на улицах поменьше уцелели бетонные с мозаикой
      const n = dice(stop.x, stop.z, 9), kind = s.level < 2 ? (n < (s.level ? 0.25 : 0.45) ? 'stop_warm' : n > 0.9 ? 'stop_mosaic' : 'bus_stop') : n < 0.55 ? 'stop_mosaic' : 'bus_stop';
      if (roof && ok(x, z, 1.3)) put(kind, x, z, face, 1, kind === 'stop_warm' ? [0x1d7f8c, 0x2a5f9e, 0xb4512e][Math.floor(n * 71) % 3] : null);
      else if (stop.flags & 2 && ok(x, z)) put('bench', x, z, face);
      const [bx, bz] = at(go * -3.1, w / 2 + 3.4);
      if ((stop.flags & 4 || roof) && ok(bx, bz)) put('bin', bx, bz);
      const [px, pz] = at(go * 4.6, w / 2 + 1.1), r = ry0(s, go) + Math.PI; // знак виден тому, кто подъезжает
      if (!ok(px, pz, 0.5)) continue;
      put('sign_stop', px, pz, r);
      if (stop.name) {
        const text = new THREE.Mesh(stopGeo, named_(stop.name));
        text.position.set(px - ox + Math.sin(r) * 0.03, 2.28, pz - oz + Math.cos(r) * 0.03);
        text.rotation.y = r;
        group.add(text);
        if (roof && ok(x, z, 1.3)) {
          const front = new THREE.Mesh(stopFront, named_(stop.name));
          const out = kind === 'stop_mosaic' ? 0.95 : 0.9;
          front.position.set(x - ox + Math.sin(face) * out, 2.44, z - oz + Math.cos(face) * out);
          front.rotation.y = face;
          group.add(front);
        }
      }
    }
    yield;
    // дорожки во дворах и парках
    for (const p of t.paths) if (![0.1, 0.5, 0.9].some((k) => city.decks.at(p.ax + p.ux * p.len * k, p.az + p.uz * p.len * k, -3) < -0.4 && !under(p.ax + p.ux * p.len * k, p.az + p.uz * p.len * k))) strip(strips.paving, p, -p.width * 0.3, p.len + p.width * 0.3, 0, p.width, 0.031);
    // «уступи дорогу» там, где малая улица выходит на большую без светофора, и всё, что отмечено на карте
    for (const s of t.roads) if (rich > 0.2 && (s.level === 2 || s.level === 3) && !s.road.link) for (const end of s.road.one ? [1] : [0, 1]) {
      if (end ? s.s0 + s.len < s.road.len - 0.1 : s.s0 > 0.1) continue;
      const arms = city.joints.nodes.get(end ? s.road.to : s.road.from), best = Math.min(...arms.map((v) => v.level));
      if (best > 1 || arms.filter((v) => v.level === best).length < 2 || s.len < 14) continue;
      const [nx, nz] = end ? [s.bx, s.bz] : [s.ax, s.az], go = end ? 1 : -1, stop = s.road.ends[end][end ? 'R' : 'L'].k + 1;
      if (signals.near(nx, nz, 24).length || stop > s.len - 3) continue;
      const lane = s.road.one ? 0 : s.width / 4, ux = s.ux * go, uz = s.uz * go, base = { ax: nx - ux * stop, az: nz - uz * stop };
      const x = base.ax - ux - uz * (s.width / 2 + 1), z = base.az - uz + ux * (s.width / 2 + 1);
      if (city.roadAt(x, z).gap > 0.5 && !city.blocked(x, z)) put('sign_yield', x, z, Math.atan2(ux, uz) + Math.PI);
      const half = (s.road.one ? s.width : s.width / 2) / 2 - 0.4;
      for (let o = lane - half; o < lane + half - 0.3; o += 0.9) { // линия из треугольников
        const spot = (across, along) => [base.ax + ux * along - uz * across, base.az + uz * along + ux * across];
        quadOn(strips.paint, [spot(o, 0), spot(o + 0.55, 0), spot(o + 0.275, -0.75), spot(o + 0.275, -0.75)], 0.087);
      }
    }
    const barriers = [];
    yield;
    for (const [name, x, z] of t.things) {
      if (++made % 40 === 0) yield;
      const near = city.roadAt(x, z), s = near.segment, on = s && near.gap < 0.2, turn = s ? Math.atan2(s.ux, s.uz) : 0;
      if (name === 'lift_gate' || name === 'gate') {
        if (!on || s.level < 3) continue; // калитки и рамки на больших улицах не ставим
        const mid = (x - s.ax) * s.ux + (z - s.az) * s.uz, cx = s.ax + s.ux * mid, cz = s.az + s.uz * mid, o = s.width / 2 + 0.35;
        if (name === 'gate') { if (!city.blocked(cx, cz)) put('gate_open', cx, cz, turn, s.width / 5.4); }
        else {
          const bx = cx - s.uz * o, bz = cz + s.ux * o;
          put('lift_base', bx, bz, turn);
          barriers.push({ x: bx, z: bz, r: turn, k: (o * 2) / 4.35, up: 0 });
        }
      } else if (name === 'yield') continue;
      else {
        if (rich < 0.3 && name !== 'lamp' && name !== 'dumpster' || near.gap < 0.4 || city.blocked(x, z)) continue;
        const model = { bin: 'bin', bench: 'bench', lamp: 'park_lamp' }[name] ?? name, face = s ? Math.atan2(s.ax + s.ux * ((x - s.ax) * s.ux + (z - s.az) * s.uz) - x, s.az + s.uz * ((x - s.ax) * s.ux + (z - s.az) * s.uz) - z) : 0;
        put(model, x, z, face, 1, name === 'bikes' ? 0x1f7fd0 : null);
      }
    }
    for (const [x, z, r] of t.pools) if (city.roadAt(x, z).gap > r * 0.5 && !city.blocked(x, z)) {
      const size = [r, Math.min(1.7, 0.8 + r * 0.12), r]; // большая чаша шире, а не выше
      put('fountain_dry', x, z, 0, size);
      put('fountain_water', x, z, 0, size);
    }
    for (const [x, z, face, kind, words] of boards.get(`${t.i},${t.j}`) ?? []) {
      put(kind ? 'estate_stone' : 'school_porch', x, z, face);
      const out = kind ? 0.36 : 3.95, text = new THREE.Mesh(titleGeo[kind], titled(kind, words));
      text.position.set(x - ox + Math.sin(face) * out, kind ? 1.05 : 4.9, z - oz + Math.cos(face) * out);
      text.rotation.y = face;
      group.add(text);
    }
    yield;
    parks(t, { put, tree, free, inTile, rich });
    yield;
    // настоящие деревья с карты
    for (let i = 0, step = rich > 0.6 ? 2 : rich > 0.3 ? 4 : 8; i < t.trees.length; i += step) {
      if (++made % 40 === 0) yield;
      const x = t.trees[i], z = t.trees[i + 1];
      if (!city.blocked(x, z) && !city.claimed(x, z) && !city.paved(x, z, 1.5) && city.roadAt(x, z).gap > 1) tree(x, z);
    }
    yield;
    const inRing = (list, x, z) => list.some((p) => {
      let on = false;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on;
      return on;
    });
    const flatPlots = [...city.around(ox + 1, oz + 1)].flatMap(([, q]) => [...q.parking, ...q.play, ...q.pitch]);
    if (rich > 0.3) for (const [x, z, n] of wild(t, TILE, city, free, (a, b) => inRing(flatPlots, a, b) || inRing(city.parks, a, b) || inRing(city.hoards, a, b))) {
      if (++made % 24 === 0) yield;
      if (n < rich) tree(x, z, 0.7 + n * 0.45);
    }
    yield;
    furnish(t, { city, rich, put, free, inTile, area, beacon: (x, z, y) => heads.push([x - ox, y, z - oz, RED]) });
    yield;
    const cables = [];
    if (rich > 0.3) wires(t, { at: (s, d, o) => [s.ax + s.ux * d - s.uz * o - ox, s.az + s.uz * d + s.ux * o - oz], line: (a, b, y) => cables.push(a[0], y, a[1], b[0], y, b[1]) });
    if (cables.length) group.add(Object.assign(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cables, 3)), wireMaterial), { userData: { reach: 260 } }));
    yield;

    const shell = yield* raise(t, { city, rich, put, tree, free, yard, shine: (...v) => lights.push(v), beacon: (x, y, z) => heads.push([x - ox, y, z - oz, RED]) });
    if (shell) {
      group.add(Object.assign(new THREE.Mesh(shell.walls, walls), { castShadow: true, receiveShadow: true }));
      group.add(new THREE.Mesh(shell.roofs, roofs));
      group.add(Object.assign(new THREE.Mesh(shell.foot, footMaterial), { userData: { reach: 260 } }));
    }
    yield;
    for (const [name, material] of [['hole', hole], ['slush', slush], ['road', asphalt], ['bore', bore], ['paint', paint], ['paving', paving], ['curb', curb], ['wall', wallMaterial], ['ditch', ditch], ['court', court], ['rubber', rubber]]) {
      const { pos, uv, nor, lane, edge, rim } = strips[name];
      if (!pos.length) continue;
      yield;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor ?? new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      if (lane) geo.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 4));
      if (edge) {
        geo.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 4));
        geo.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1));
      }
      const sheet = Object.assign(new THREE.Mesh(geo, material), { receiveShadow: true, castShadow: !!nor, renderOrder: material === hole ? -5 : edge ? -1 : 0 });
      sheet.userData.reach = SHEETS[name];
      if (edge) sheet.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(paint.userData.size.value);
      group.add(sheet); // выемки отмечаются раньше земли
    }
    yield;

    const spot = new THREE.Object3D();
    spot.rotation.order = 'YXZ';
    const many = (geometry, material, list, y = 0) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length), tinted = material === stockMaterial || list.some((v) => v[4]);
      list.forEach(([x, z, r, k, color, up = 0, pitch = 0], i) => {
        spot.position.set(x - ox, y + up, z - oz);
        spot.rotation.set(pitch, r, 0);
        if (k.length) spot.scale.set(...k);
        else spot.scale.setScalar(k);
        spot.updateMatrix();
        mesh.setMatrixAt(i, spot.matrix);
        if (color) mesh.setColorAt(i, tint3.setHex(color));
        else if (tinted) mesh.setColorAt(i, tint3.setHex(0xffffff));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    };
    const meshes = {};
    const entries = (doors.get(`${t.i},${t.j}`) ?? []).filter(([, , , kind], i) => rich > 0.3 || kind.startsWith('svc_') || hallOf(kind) || i % 2 === 0);
    if (entries.length) { // все входы квартала рисуются одним куском
      const list = entries.map(([x, z, face, kind]) => [kind, x - ox, z - oz, face]), plain = bake(list, true), mesh = many(plain, stockMaterial, [[ox, oz, 0, 1]]);
      // вблизи видно всё, что стоит в зале; вдали и на слабых телефонах — только крупное
      Object.assign(mesh.userData, { reach: 330, casts: false, own: true, ...(rich > 0.3 && { near: bake(list), plain, close: 75 }) });
      mesh.castShadow = false;
      yield;
    }
    for (const [name, list] of Object.entries(items)) {
      if (++made % 5 === 0) yield;
      const mesh = many(shape(name), stockMaterial, list);
      mesh.userData.reach = REACH[name];
      mesh.userData.casts = !SHADELESS.test(name);
      mesh.castShadow = false;
      mesh.userData.merry = name.startsWith('ny_');
      if (plainOf(name)) {
        Object.assign(mesh.userData, { near: pairOf(name), plain: plainOf(name), deep: deepOf(name), many: list.length > 3 });
        dimmed(mesh);
      }
      if (name === 'aircon_far') group.userData.cool = list;
      if (LOOSE[name]) mesh.userData.loose = { list, half: LOOSE[name] };
      meshes[name] = mesh;
    }
    // торец отбойника, за которым балка кончается: в него тоже можно упереться
    for (const g of guards) for (const k of [-2, 2]) {
      const x = g.x + g.ux * k, z = g.z + g.uz * k;
      if (!guards.some((q) => q !== g && Math.hypot(q.x - x, q.z - z) < 2.6)) solids.push([x, z, 0.06]);
    }
    Object.assign(group.userData, { solids, breakables, guards, meshes });
    if (barriers.length) {
      const mesh = stockMany(shape('lift_arm'), barriers.length);
      group.userData.barriers = { mesh, list: barriers };
      mesh.frustumCulled = false;
      group.add(mesh);
      lifts(group, null);
    }
    if (woods.length) group.add((group.userData.woods = plant(woods, false, true)));
    if (heads3.length) {
      const mesh = new THREE.InstancedMesh(lensGeo, lens, heads3.length * 3);
      heads3.forEach((h, i) => Object.values(LENS).forEach(([dy], k) => {
        spot.position.set(h.x, h.y + dy, h.z);
        spot.rotation.set(0, h.r, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        mesh.setMatrixAt(i * 3 + k, spot.matrix);
        mesh.setColorAt(i * 3 + k, tint3.setHex(0));
      }));
      mesh.computeBoundingSphere();
      const dots = new THREE.Points(new THREE.BufferGeometry(), shine); // look — куда смотрит фонарь
      for (const name of ['position', 'color', 'look']) dots.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(heads3.length * 6), 3));
      dots.frustumCulled = false;
      group.add(mesh, dots);
      group.userData.lamps = { mesh, dots, heads: heads3 };
    }
    group.userData.shines = lights;
    group.userData.heads = heads; // нужны, чтобы погасить сбитый фонарь
    if (heads.length) group.add((group.userData.halos = Object.assign(halos(heads, halo), { userData: { night: true } })));
    if (heads.length && rich > 0.3) group.add((group.userData.beams = Object.assign(beams(heads, beam), { userData: { night: true } })));
    return group;
  }

  // парк: ели, берёзы, лавки, фонари и чугунная ограда
  function parks(t, { put, tree, free, inTile, rich }) {
    const x0 = t.i * TILE, z0 = t.j * TILE;
    for (const park of city.parks) {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < park.length; i += 2) {
        box[0] = Math.min(box[0], park[i]);
        box[1] = Math.min(box[1], park[i + 1]);
        box[2] = Math.max(box[2], park[i]);
        box[3] = Math.max(box[3], park[i + 1]);
      }
      if (box[0] > x0 + TILE || box[2] < x0 || box[1] > z0 + TILE || box[3] < z0) continue;
      const inside = (x, z) => {
        let on = false;
        for (let i = 0, j = park.length - 2; i < park.length; j = i, i += 2)
          if (park[i + 1] > z !== park[j + 1] > z && x < ((park[j] - park[i]) * (z - park[i + 1])) / (park[j + 1] - park[i + 1]) + park[i]) on = !on;
        return on;
      };
      const step = rich > 0.6 ? 11 : rich > 0.3 ? 15 : 24;
      for (let x = Math.ceil(x0 / step) * step; x < x0 + TILE; x += step) for (let z = Math.ceil(z0 / step) * step; z < z0 + TILE; z += step) {
        const px = x + (dice(x, z) - 0.5) * step * 0.8, pz = z + (dice(x, z, 1) - 0.5) * step * 0.8, n = dice(x, z, 2);
        if (!inside(px, pz) || !free(px, pz, 5)) continue;
        if (n < 0.78) tree(px, pz, 1.05, ['spruce', 'silver', 'pine', 'elm', 'birch', 'spruce', 'ash'][Math.floor(n * 9) % 7]);
        else if (n < 0.86) tree(px, pz, 1.1, 'hedge');
        else if (n < 0.93) put('bench', px, pz, n * 90);
        else put('park_lamp', px, pz);
      }
      if (rich > 0.35) for (let i = 0, j = park.length - 2; i < park.length; j = i, i += 2) {
        const dx = park[i] - park[j], dz = park[i + 1] - park[j + 1], len = Math.hypot(dx, dz), r = Math.atan2(-dz, dx);
        for (let d = 1.5; d < len - 1.5; d += 3) {
          const x = park[j] + (dx * d) / len, z = park[j + 1] + (dz * d) / len;
          if (inTile(x, z) && Math.floor(d / 3) % 14 > 1 && free(x, z, 2.2)) put('fence', x, z, r);
        }
      }
    }
  }

  const tint3 = new THREE.Color();
  function relight(group, time) {
    const { mesh, dots, heads } = group.userData.lamps, at = dots.geometry.attributes.position, col = dots.geometry.attributes.color, look = dots.geometry.attributes.look;
    let n = 0;
    heads.forEach((h, i) => {
      if (h.dead) return;
      const s = signals.state(h.j, h.group, time);
      Object.entries(LENS).forEach(([name, [dy, hex]], k) => {
        const on = s === name || (s === 'ready' && name !== 'green');
        mesh.setColorAt(i * 3 + k, tint3.setHex(on ? hex : DARK[name]));
        if (!on) return;
        at.setXYZ(n, h.x + Math.sin(h.r) * 0.2, h.y + dy, h.z + Math.cos(h.r) * 0.2);
        look.setXYZ(n, Math.sin(h.r), 0, Math.cos(h.r));
        tint3.multiplyScalar(0.8);
        col.setXYZ(n++, tint3.r, tint3.g, tint3.b);
      });
    });
    dots.geometry.setDrawRange(0, n);
    mesh.instanceColor.needsUpdate = at.needsUpdate = col.needsUpdate = look.needsUpdate = true;
  }

  // шлагбаумы поднимаются, когда подъезжает машина игрока
  const arm = new THREE.Object3D();
  arm.rotation.order = 'YXZ';
  function lifts(group, me) {
    const { mesh, list } = group.userData.barriers;
    let moved = !me;
    list.forEach((b, i) => {
      const want = me && Math.hypot(me.x - b.x, me.z - b.z) < 17 ? 1 : 0;
      if (me && b.up === want) return;
      moved = true;
      b.up = Math.max(0, Math.min(1, b.up + (want ? 0.035 : -0.02)));
      arm.position.set(b.x - group.position.x, 0.95, b.z - group.position.z);
      arm.rotation.set(0, b.r, b.up * 1.35);
      arm.scale.set(b.k, 1, 1);
      arm.updateMatrix();
      mesh.setMatrixAt(i, arm.matrix);
    });
    if (moved) mesh.instanceMatrix.needsUpdate = true;
  }

  // рядом с машиной блоки кондиционеров подробные, с вентилятором и сосульками; дальше остаются простые ящики
  const cool = ['aircon', 'aircon_old'].map((name) => Object.assign(stockMany(shape(name), 110), { frustumCulled: false, count: 0 })), coolAt = { x: Infinity, z: 0, n: 0 };
  scene.add(...cool);
  function refresh(x, z, rich) {
    if (Math.hypot(x - coolAt.x, z - coolAt.z) < 9 && coolAt.n === shown.size) return;
    Object.assign(coolAt, { x, z, n: shown.size });
    for (const mesh of cool) mesh.count = 0;
    if (rich < 0.3) return;
    const list = [];
    for (const { userData } of shown.values()) for (const v of userData.cool ?? []) {
      const away = Math.hypot(v[0] - x, v[1] - z, v[5] * 0.8);
      if (away < 62) list.push([away, v]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, [ax, az, r, , , y]] of list.slice(0, Math.round(110 * rich))) {
      const mesh = cool[dice(ax, az, 4) < 0.6 ? 0 : 1];
      arm.position.set(ax, y, az);
      arm.rotation.set(0, r, 0);
      arm.scale.setScalar(1);
      arm.updateMatrix();
      mesh.setMatrixAt(mesh.count++, arm.matrix);
    }
    for (const mesh of cool) mesh.instanceMatrix.needsUpdate = true;
  }

  const shown = new Map(), stale = new Set();
  let job = null, builds = 0;
  const hidden = new Map(); // части новых кусков, которые ещё не показаны
  function reveal(all) {
    let n = all ? Infinity : 3;
    for (const [o] of hidden) {
      if (n-- <= 0) return;
      hidden.delete(o);
      o.visible = !(o.userData.night && light.night.value <= 0.05);
    }
  }
  const own = new Set([smooth, raised, roofs, footMaterial, snow, asphalt, bore, hole, slush, paint, paving, curb, wallMaterial, ditch, court, rubber]);
  const forget = (group) => {
    api.forgot?.(group);
    scene.remove(group);
    for (const o of group.children) hidden.delete(o);
    group.traverse((o) => {
      if (o.isInstancedMesh) {
        if (o.customDepthMaterial) o.geometry.dispose();
        if (o.userData.own) for (const geo of [o.geometry, o.userData.near, o.userData.plain]) geo?.dispose(); // входы собраны для этого квартала
        o.dispose();
      } else if (o.isMesh && own.has(o.material)) o.geometry.dispose();
      else if (o.isLineSegments) o.geometry.dispose();
      else if (o.isPoints) o.geometry.dispose();
    });
  };

  const sieve = sifter();
  const api = {
    built: null, forgot: null, // кусок появился и убран: слушает wreck.js
    groups: () => shown.values(),
    // за кадр — не больше одного шага стройки, чтобы езда не дёргалась; all — построить сразу всё
    // look — куда смотрит камера; null — нужно и то, что за спиной (зеркала)
    soil: ground,
    tiles: () => [...shown.values()].filter((g) => !g.children.some((o) => hidden.has(o))).map((g) => [Math.round(g.position.x / TILE), Math.round(g.position.z / TILE)]), // готовые куски города
    update(x, z, see, rich, all = false, look = null) {
      sieve.look(x, z, look);
      ground.position.set(Math.round(x / 8) * 8, 0, Math.round(z / 8) * 8);
      for (const lot of lots) lot.visible = Math.hypot(lot.position.x - x, lot.position.z - z) < see * TILE + 140; // дальше всё равно туман
      for (const group of shown.values()) {
        const away = Math.hypot(Math.max(0, Math.abs(group.position.x + TILE / 2 - x) - TILE / 2), Math.max(0, Math.abs(group.position.z + TILE / 2 - z) - TILE / 2));
        if (group.userData.barriers && away < 30) lifts(group, { x, z });
        for (let n = 0; n < group.children.length; n++) {
          const o = group.children[n];
          if (o.userData.part) continue; // списки sift.js: они всегда в конце
          if (o.userData.casts) o.castShadow = away < 64; // дальше карта теней не достаёт
          if (o.userData.reach) o.visible = away < o.userData.reach * (0.45 + rich * 0.55);
          if (o.userData.merry) o.visible = !!light.festive.value; // выбрали лето — гирлянд нет
          if (hidden.size && hidden.has(o)) o.visible = false;
          if (!o.userData.plain) continue;
          if (o.userData.many && o.visible && away < 110) sieve.show(group, o, rich > 0.3);
          else {
            if (o.userData.many) sieve.hide(o);
            o.geometry = away < (o.userData.close ?? 30) && rich > 0.3 ? o.userData.near : (away >= 110 && o.userData.deep) || o.userData.plain;
          }
        }
      }
      refresh(x, z, rich);
      const want = new Map(city.around(x, z, see));
      for (const [k, group] of shown) if (!want.has(k)) {
        forget(group);
        shown.delete(k);
        stale.delete(k);
      }
      if (job && !want.has(job.k)) job = null;
      const order = [...want].filter(([k]) => !shown.has(k) || stale.has(k)).sort(([, a], [, b]) => Math.hypot((a.i + 0.5) * TILE - x, (a.j + 0.5) * TILE - z) - Math.hypot((b.i + 0.5) * TILE - x, (b.j + 0.5) * TILE - z));
      reveal(all);
      const till = performance.now() + 2.5; // за кадр строим не дольше этого
      do {
        if (!job) {
          const next = order.shift();
          if (!next) return;
          job = { k: next[0], steps: build(next[1], rich) };
        }
        const { done, value } = job.steps.next();
        if (done) {
          const fresh = !all && !shown.has(job.k);
          if (shown.has(job.k)) forget(shown.get(job.k));
          stale.delete(job.k);
          shown.set(job.k, value);
          builds++;
          api.built?.(value);
          value.updateMatrixWorld(true);
          value.traverse((o) => (o.matrixAutoUpdate = false)); // дома никуда не едут
          scene.add(value);
          if (fresh) for (const o of value.children) hidden.set(o, value); // новый кусок далеко: отдаём видеокарте понемногу
          job = null;
        }
      } while (all ? job || order.length : performance.now() < till);
    },
    // секции отбойника рядом
    guards(x, z) {
      const list = [];
      for (const group of shown.values()) {
        const gx = x - group.position.x, gz = z - group.position.z;
        if (gx < -7 || gz < -7 || gx > TILE + 7 || gz > TILE + 7) continue;
        for (const g of group.userData.guards) if (Math.abs(g.x - x) < 7 && Math.abs(g.z - z) < 7) list.push(g);
      }
      return list;
    },
    dirty() { builds++; }, // свет вокруг изменился
    renew(x, z) { // построить кусок заново
      const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
      if (shown.has(k)) stale.add(k);
    },
    // вещи рядом с машиной: hard(столб) и soft(вещь) — снесённое по дороге
    touch(car, { x: half, nose, tail }, hard, soft) {
      const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
      for (const group of shown.values()) {
        const gx = car.x - group.position.x, gz = car.z - group.position.z;
        if (gx < -5 || gz < -5 || gx > TILE + 5 || gz > TILE + 5) continue;
        for (const [x, z, r, y = 0, what] of group.userData.solids) if (!what?.down && Math.abs((car.y ?? 0) - y) < 2 && Math.abs(x - car.x) < 4.5 && Math.abs(z - car.z) < 4.5) hard({ x, z, r, hold: what?.hold, heavy: what?.heavy, what });
        if (Math.abs(car.speed) < 1.5 || Math.abs(car.y) > 1.5) continue;
        for (const o of group.children) if (o.userData.loose) o.userData.loose.list.forEach((item) => {
          const dx = item[0] - car.x, dz = item[1] - car.z;
          if (item.what.down || Math.abs(dx) > 5 || Math.abs(dz) > 5) return;
          // ближайшая к машине точка секции
          const ux = Math.cos(item[2]), uz = -Math.sin(item[2]), wide = o.userData.loose.half;
          for (const k of [-wide, -wide / 2, 0, wide / 2, wide]) {
            const px = dx + ux * k, pz = dz + uz * k, along = px * sin + pz * cos, side = px * cos - pz * sin;
            if (along > nose + 0.1 || along < tail - 0.1 || Math.abs(side) > half + 0.1) continue;
            soft(item.what);
            break;
          }
        });
      }
    },
    // огни светофоров; time — общее время сервера
    signals(time) { for (const group of shown.values()) if (group.userData.lamps) relight(group, time); },
    marks,
    snow: snowMap,
    // рельеф с тенями на фасадах — только там, где телефон потянет
    // rich — тени и рельеф стен, рельеф дороги и снега
    relief(on) { relief.uFine.value = on ? 1 : 0; if (on) loadRelief(); walls = on ? raised : smooth; for (const group of shown.values()) for (const o of group.children) if (o.material === smooth || o.material === raised) o.material = walls; },
    // все огни вокруг: [x, z, радиус, цвет, сила]
    *shines() { for (const group of shown.values()) yield* group.userData.shines; },
    get stamp() { return builds; },
    hour(h, eve, festive) {
      light.awake.value = awakeAt(h, eve);
      light.festive.value = festive ? 1 : 0;
    },
    rebuild() {
      // старые куски стоят, пока не готова замена: иначе дорога на миг исчезнет
      for (const k of shown.keys()) stale.add(k);
      job = null;
    },
    setNight(k) {
      light.night.value = pulse.night.value = k;
      for (const m of ads) m.emissiveIntensity = 0.12 + k * 0.6;
      sheen.power.value = k;
      for (const group of shown.values()) for (const o of group.children) if (o.userData.night) o.visible = k > 0.05;
    },
  };
  return api;
}

// Дорога. Зимой колеи по полосам протёрты до мокрого асфальта, между ними и у бордюра лежит снег, по дороге метёт позёмка. В дождь асфальт темнеет, в лужах небо и круги от капель.
// Высота снега — картинка из Blender (tools/render_surfaces.py): красный — высота, зелёный — свет и тени, синий — ледяная крошка.
import * as THREE from 'three';
import { pulse } from './stock.js';
import { TILT, relief } from './relief.js';
import { AIR, air } from './season.js';

const NOISE = `
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }`;

const HEAD = `uniform sampler2D packed; uniform float time; varying vec4 vLane; varying vec2 vSpot; float white, wet; ${AIR}${NOISE}`;
// сколько снега в точке: один расчёт и для асфальта, и для краски на нём
const SNOW = `vec3 heap = texture2D(packed, vMapUv * 1.33).rgb, wide = texture2D(packed, vMapUv * 0.21 + 0.37).rgb;
vec2 place = mod(vSpot, 4096.0);
float drift = soft(place * 0.045) * 0.6 + soft(place * 0.31) * 0.4 - 0.5, bank = 0.0, rut = 0.0, much = abs(vLane.w);
if (vLane.w > 0.0) {
  bool both = vLane.z > 50.0;
  float o = both ? abs(vLane.x) : vLane.x, first = both ? vLane.z - 100.0 : vLane.z, from = o - first + (soft(place * 0.07) - 0.5) * 0.5; // колея чуть виляет
  float mid = abs(fract(from / 3.5 + 0.5) - 0.5) * 3.5;
  if (vLane.y < 2.6) mid = abs(from);
  rut = 1.0 - smoothstep(0.2, 0.52, abs(mid - 0.78));
  bank = smoothstep(vLane.y - 1.25, vLane.y - 0.1, abs(vLane.x)); // у бордюра — вал от снегоуборки
}
float tall = heap.r * 0.62 + wide.r * 0.38;
float want = mix(-0.3, much + drift * 0.85 + bank * 0.55 - rut * mix(0.62, 0.34, much), uCover);
white = smoothstep(1.02 - want, 1.2 - want, tall);
// позёмка: языки снега ползут поперёк дороги
float blown = soft(vec2(dot(place, vec2(0.86, 0.5)) * 0.11 - time * 0.5, dot(place, vec2(-0.5, 0.86)) * 0.75)) * soft(vec2(dot(place, vec2(0.86, 0.5)) * 0.35 - time * 1.5, dot(place, vec2(-0.5, 0.86)) * 2.6 + 9.0));
white = max(white, smoothstep(0.34, 0.75, blown) * 0.3 * smoothstep(0.35, 0.7, soft(place * 0.023 + vec2(time * 0.02, 3.0))) * uCover); // порывами: то тут, то там
`;

// lane у каждой точки: сдвиг от оси, половина ширины, середина первой полосы (+100 — двусторонняя), сколько снега (меньше нуля — без колей)
export function asphaltMaterial(map, packed) {
  const m = new THREE.MeshPhongMaterial({ map, color: new THREE.Color(1.5, 1.46, 1.4), specular: 0x4a5060, shininess: 42 });
  m.customProgramCacheKey = () => 'road';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { packed: { value: packed }, time: pulse.time, skyTone: pulse.skyTone, night: pulse.night }, air, relief);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vLane; varying vec2 vSpot; varying vec3 vEyeway;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vSpot = (modelMatrix * vec4(position, 1.0)).xz; vEyeway = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 skyTone; uniform float night; varying vec3 vEyeway; float pool, damp;
${HEAD}
${TILT}
// круги от капель: в каждой клетке своя
float rings(vec2 p, float t) { vec2 i = floor(p), f = fract(p) - 0.5; float k = roll(i), a = fract(t + k), d = length(f - (vec2(k, roll(i + 7.0)) - 0.5) * 0.5); return smoothstep(0.05, 0.0, abs(d - a * 0.42)) * (1.0 - a); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float broad = texture2D(map, vMapUv * 0.117 + 0.31).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
diffuseColor.rgb *= mix(1.0, broad, 0.3);
vec3 stone = vec3(0.5, 0.5, 0.36), frost = vec3(0.5, 0.5, 0.0);
if (uFine > 0.5) {
  stone = texture2D(grain, vMapUv * 2.68).rgb;
  if (uCover > 0.01) frost = texture2D(crust, vMapUv * 2.0).rgb;
  diffuseColor.rgb *= 1.12 - 0.42 * abs(stone.b - 0.55);
}
${SNOW}wet = (1.0 - white) * max(uSoak * (0.62 + 0.3 * rut), (0.35 + 0.65 * rut) * uCover);
// лужи: в низинах, в колеях и у бордюра; после дождя сохнут от краёв
float bare = max(1.0 - uCover, 0.75 * (1.0 - white)); // между снежной кашей вода стоит и зимой
pool = uSoak * bare * smoothstep(0.86 - 0.24 * uSoak, 0.98 - 0.24 * uSoak, soft(place * 0.16) * 0.62 + soft(place * 0.8) * 0.2 + rut * 0.12 + bank * 0.16 + tall * 0.12);
diffuseColor.rgb *= (1.0 - 0.34 * wet) * (1.0 - 0.35 * pool); // мокрое темнее
vec3 snowy = vec3(0.60, 0.615, 0.65) * (0.42 + 0.86 * heap.g) * (0.9 + 0.2 * wide.g);
snowy = mix(snowy, vec3(0.40, 0.385, 0.37) * (0.6 + 0.7 * heap.g), clamp(rut * 0.75 + (1.0 - white) * 0.5 + (0.55 - much) * 0.5, 0.0, 0.8)) * mix(vec3(1.0), vec3(0.62, 0.61, 0.62), uSoak * uCover); // у колеи снег серый от соли и песка
diffuseColor.rgb = mix(diffuseColor.rgb, snowy, white);
damp = bare;`)
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength = mix((0.4 + 1.9 * wet) * mix(1.5 - 1.4 * stone.b, 1.0, 0.5 * wet), 0.12 + 0.5 * step(0.8, heap.b), white) + pool * 1.4;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uFine > 0.5) {
normal = tilt(tilt(normal, stone.rg, 0.5 * (1.0 - white) * (1.0 - 0.55 * wet) * (1.0 - pool)), frost.rg, 1.1 * white);
snowMass = white * 0.8;
snowGlint = white * smoothstep(0.55, 0.9, frost.b) * pow(fract(frost.b * 37.0 + dot(normalize(vEyeway), vec3(5.0, 9.0, 7.0))), 14.0);
}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.0 - damp * clamp(pool * 0.95 + wet * 0.42, 0.0, 0.97) * step(0.01, uSoak);') // объектив по прозрачности узнаёт, где мокро (lens.js)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uSoak > 0.01 && uCover < 0.99) { // небо в мокром асфальте и в лужах
  float away = length(vEyeway), flat1 = max(0.0, vEyeway.y / away), glance = pow(1.0 - flat1, 5.0), ripple = 0.0;
  if (uRain > 0.05 && away < 26.0) ripple = (rings(vSpot * 2.7, time * 1.7) + rings(vSpot * 4.1 + 3.3, time * 2.1)) * uRain * (1.0 - away / 26.0);
  vec3 grey = mix(skyTone, vec3(dot(skyTone, vec3(0.3, 0.55, 0.15))), 0.55);
  totalEmissiveRadiance += grey * (1.0 - 0.8 * night) * (1.0 - white) * (pool * (0.05 + 0.75 * glance) + wet * 0.3 * glance + ripple * (0.05 + 0.16 * pool));
}`);
  };
  return m;
}

// Краска на асфальте: чуть стёртая колёсами, под снегом её не видно. Край сглажен, а вдали линия не тоньше точки экрана, поэтому не рябит.
// edge: направление поперёк линии (x, z), половина ширины (0 — фигура без сглаживания), цвет: 0 белый, 1 жёлтый. lane.w = -9 — тоннель, снега нет
export function paintMaterial(map, packed) {
  const size = { value: new THREE.Vector2(1, 1) };
  const m = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.userData.size = size;
  m.customProgramCacheKey = () => 'road-paint';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { packed: { value: packed }, time: pulse.time, size }, air);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lane, edge; uniform vec2 size; varying vec4 vLane; varying vec2 vSpot; varying vec4 vEdge;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vLane = lane;
vEdge = vec4(0.0, 1.0, 1.0, edge.w);
if (edge.z > 0.0) {
  mat4 all = projectionMatrix * modelViewMatrix;
  vec4 a = all * vec4(position, 1.0), b = all * vec4(position + vec3(edge.x, 0.0, edge.y) * 0.1, 1.0);
  float dots = a.w > 0.1 && b.w > 0.1 ? length((b.xy / b.w - a.xy / a.w) * size) * 5.0 : 1e3; // точек экрана на метр поперёк линии
  float wide = min(edge.z * 5.0, max(edge.z, 0.55 / max(dots, 0.01))), pad = min(edge.z * 6.0, wide + 0.8 / max(dots, 0.01));
  transformed.xz += edge.xy * (pad - edge.z);
  vEdge = vec4(pad, wide, mix(1.0, edge.z / wide, 0.75), edge.w);
}
vSpot = (modelMatrix * vec4(transformed, 1.0)).xz;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vEdge; varying float vSide;\n${HEAD}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float grain = texture2D(map, vMapUv).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
${SNOW}
if (vLane.w < -5.0) { white = 0.0; rut = 0.0; }
float across = vSide * vEdge.x, cover = clamp((vEdge.y - abs(across)) / max(1e-5, fwidth(across)) + 0.5, 0.0, 1.0) * vEdge.z;
float worn = smoothstep(0.52, 0.86, soft(place * 2.3) * 0.45 + soft(place * 9.0) * 0.55) * (0.3 + 0.4 * rut);
diffuseColor = vec4(mix(vec3(0.86, 0.88, 0.9), vec3(0.93, 0.55, 0.05), vEdge.w) * mix(1.0, grain, 0.35), cover * (1.0 - worn) * (1.0 - 0.94 * white));
if (diffuseColor.a < 0.01) discard;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLane.w < -5.0) totalEmissiveRadiance += diffuseColor.rgb * 0.34;');
    // край: -1 у левой кромки, 1 у правой
    shader.vertexShader = shader.vertexShader.replace('varying vec4 vEdge;', 'attribute float rim; varying vec4 vEdge; varying float vSide;').replace('vLane = lane;', 'vLane = lane; vSide = rim;');
  };
  return m;
}

// дорога в тоннеле: сухая, снега нет, свет от ламп
export function boreMaterial(map) {
  const m = new THREE.MeshPhongMaterial({ map, color: new THREE.Color(0.42, 0.42, 0.44), specular: 0x2a2c30, shininess: 20, emissive: 0xffe2b4, emissiveMap: map, emissiveIntensity: 0.62 });
  return m;
}

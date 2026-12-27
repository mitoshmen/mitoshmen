// Асфальт зимой: колеи по полосам протёрты до мокрого асфальта, между ними и у бордюра лежит снег, по дороге метёт позёмка.
// Высота снега — картинка из Blender (tools/render_surfaces.py): красный — высота, зелёный — свет и тени, синий — ледяная крошка.
import * as THREE from 'three';
import { pulse } from './stock.js';

const NOISE = `
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }`;

// lane у каждой точки: сдвиг от оси, половина ширины, середина первой полосы (+100 — двусторонняя), сколько снега (меньше нуля — без колей)
export function asphaltMaterial(map, packed) {
  const m = new THREE.MeshPhongMaterial({ map, color: new THREE.Color(1.5, 1.46, 1.4), specular: 0x4a5060, shininess: 42 });
  m.customProgramCacheKey = () => 'winter-road';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { packed: { value: packed }, time: pulse.time });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vLane; varying vec2 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = lane; vSpot = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D packed; uniform float time; varying vec4 vLane; varying vec2 vSpot; float white, wet;${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float broad = texture2D(map, vMapUv * 0.117 + 0.31).g / max(0.02, textureLod(map, vMapUv, 9.0).g);
diffuseColor.rgb *= mix(1.0, broad, 0.3);
vec3 heap = texture2D(packed, vMapUv * 1.33).rgb, wide = texture2D(packed, vMapUv * 0.21 + 0.37).rgb;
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
float want = much + drift * 0.85 + bank * 0.55 - rut * mix(0.62, 0.34, much);
white = smoothstep(1.02 - want, 1.2 - want, tall);
// позёмка: языки снега ползут поперёк дороги
float blown = soft(vec2(dot(place, vec2(0.86, 0.5)) * 0.11 - time * 0.5, dot(place, vec2(-0.5, 0.86)) * 0.75)) * soft(vec2(dot(place, vec2(0.86, 0.5)) * 0.35 - time * 1.5, dot(place, vec2(-0.5, 0.86)) * 2.6 + 9.0));
white = max(white, smoothstep(0.34, 0.75, blown) * 0.34);
wet = (1.0 - white) * (0.35 + 0.65 * rut);
diffuseColor.rgb *= 1.0 - 0.34 * wet; // мокрое темнее
vec3 snowy = vec3(0.60, 0.615, 0.65) * (0.42 + 0.86 * heap.g) * (0.9 + 0.2 * wide.g);
snowy = mix(snowy, vec3(0.40, 0.385, 0.37) * (0.6 + 0.7 * heap.g), clamp(rut * 0.75 + (1.0 - white) * 0.5 + (0.55 - much) * 0.5, 0.0, 0.8)); // у колеи снег серый от соли и песка
diffuseColor.rgb = mix(diffuseColor.rgb, snowy, white);`)
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength = mix(0.4 + 1.9 * wet, 0.12 + 0.5 * step(0.8, heap.b), white);');
  };
  return m;
}

// дорога в тоннеле: сухая, снега нет, свет от ламп
export function boreMaterial(map) {
  const m = new THREE.MeshPhongMaterial({ map, color: new THREE.Color(0.42, 0.42, 0.44), specular: 0x2a2c30, shininess: 20, emissive: 0xffe2b4, emissiveMap: map, emissiveIntensity: 0.62 });
  return m;
}

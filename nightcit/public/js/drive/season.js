// Время года и сырость для всех материалов города. Одни и те же значения читают земля, дороги, крыши, вещи и горы: меняем их в одном месте.
import * as THREE from 'three';
import { relief } from './relief.js';
import { town } from './towns.js';

const rgb = (r, g, b) => new THREE.Color(r, g, b);
const blank = new THREE.DataTexture(new Uint8Array([140, 128, 0, 255]), 1, 1);
blank.needsUpdate = true;
export const air = {
  uCover: { value: 1 }, // снег на земле 0…1
  uSoak: { value: 0 }, // мокро 0…1
  uRain: { value: 0 }, // идёт дождь 0…1
  uTurf: { value: blank }, // трава и листья из Blender (tools/render_turf.py)
  uGrassA: { value: rgb(0.1, 0.13, 0.05) }, uGrassB: { value: rgb(0.18, 0.18, 0.08) },
  uLeafA: { value: rgb(0.5, 0.3, 0.05) }, uLeafB: { value: rgb(0.4, 0.12, 0.03) }, uFallen: { value: 0 },
  uLine: { value: 0 }, // насколько выше зимней проходит граница снега в горах, м
  uWoodA: { value: rgb(0.075, 0.105, 0.115) }, uWoodB: { value: rgb(0.2, 0.24, 0.29) },
};
// трава, опавшее (осенью листья, весной лепестки) и склоны гор
const LOOK = {
  desert: { a: [0.5, 0.385, 0.25], b: [0.7, 0.565, 0.395], leafA: [0.3, 0.24, 0.13], leafB: [0.36, 0.28, 0.16], fallen: 0.05, line: 95, woodA: [0.035, 0.085, 0.04], woodB: [0.12, 0.19, 0.08] }, // Дубай: песок
  winter: { a: [0.17, 0.14, 0.095], b: [0.3, 0.27, 0.16], leafA: [0.3, 0.2, 0.1], leafB: [0.25, 0.14, 0.07], fallen: 0.25, line: 0, woodA: [0.075, 0.105, 0.115], woodB: [0.2, 0.24, 0.29] },
  spring: { a: [0.095, 0.15, 0.052], b: [0.165, 0.205, 0.085], leafA: [0.8, 0.52, 0.58], leafB: [0.82, 0.72, 0.72], fallen: 0.35, line: 45, woodA: [0.045, 0.1, 0.045], woodB: [0.13, 0.22, 0.09] },
  summer: { a: [0.078, 0.118, 0.044], b: [0.19, 0.182, 0.092], leafA: [0.2, 0.2, 0.06], leafB: [0.26, 0.2, 0.08], fallen: 0.08, line: 95, woodA: [0.035, 0.085, 0.04], woodB: [0.12, 0.19, 0.08] },
  autumn: { a: [0.135, 0.13, 0.058], b: [0.225, 0.185, 0.095], leafA: [0.62, 0.34, 0.045], leafB: [0.44, 0.13, 0.03], fallen: 1, line: 35, woodA: [0.085, 0.075, 0.038], woodB: [0.27, 0.2, 0.11] },
};
export function dressSeason(season) {
  const v = LOOK[town.warm ? 'desert' : season];
  air.uGrassA.value.setRGB(...v.a);
  air.uGrassB.value.setRGB(...v.b);
  air.uLeafA.value.setRGB(...v.leafA);
  air.uLeafB.value.setRGB(...v.leafB);
  air.uWoodA.value.setRGB(...v.woodA);
  air.uWoodB.value.setRGB(...v.woodB);
  air.uFallen.value = v.fallen;
  air.uLine.value = v.line;
}

export const AIR = 'uniform float uCover, uSoak, uRain;';
// трава в точке p (метры): lawn — цвет; нужны soft() и uTurf
export const LAWN = `uniform sampler2D uTurf; uniform vec3 uGrassA, uGrassB, uLeafA, uLeafB; uniform float uFallen;
vec3 lawn(vec2 p, vec2 at) {
  vec3 near = texture2D(uTurf, at).rgb, wide = texture2D(uTurf, at * 0.31 + 0.4).rgb;
  float patchy = soft(p * 0.09) * 0.6 + soft(p * 0.6) * 0.4;
  vec3 c = mix(uGrassA, uGrassB, smoothstep(0.3, 0.75, patchy)) * (0.35 + 1.15 * near.r) * (0.55 + 0.8 * wide.r);
  c = mix(c, vec3(0.2, 0.155, 0.105) * (0.5 + near.r), smoothstep(0.7, 0.86, soft(p * 0.33 + 5.0) * 0.7 + soft(p * 2.1) * 0.3) * 0.7); // вытоптано до земли
  float lie = uFallen * smoothstep(0.75 - uFallen * 0.6, 0.95 - uFallen * 0.35, soft(p * 0.17 + 21.0) * 0.6 + soft(p * 1.1) * 0.4);
  vec3 leaf = mix(uLeafA, uLeafB, soft(p * 6.0)) * (0.35 + 1.2 * near.g);
  c = mix(c, leaf, smoothstep(0.3, 0.7, near.b) * lie);
  return mix(c, mix(uLeafA, uLeafB, soft(p * 3.0)) * 0.55, smoothstep(0.3, 0.7, wide.b) * lie * 0.55) * (1.0 - 0.32 * uSoak);
}`;

// материалы с картинкой снега: летом под ней другое. kind — что именно
const BODY = {
  roof: 'diffuseColor.rgb = mix(vDry * (0.86 + 0.2 * soft(vMapUv * 3.0) + 0.14 * soft(vMapUv * 60.0)), diffuseColor.rgb, uCover) * (1.0 - 0.25 * uSoak);',
  slush: `vec3 worn = vec3(0.205, 0.2, 0.19) * (0.75 + 0.5 * soft(vMapUv * 11.0)) * (0.85 + 0.3 * soft(vMapUv * 1.7));
diffuseColor.rgb = mix(worn * (1.0 - 0.4 * uSoak), diffuseColor.rgb, uCover);`,
  dry: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.02, 1.0, 0.96), diffuseColor.rgb, uCover * 0.6); diffuseColor.rgb *= mix(0.8, 1.0, uCover) * (1.0 - 0.32 * uSoak);',
};
const NOISE = `float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }`;
export function seasonal(material, kind) {
  const was = material.onBeforeCompile, key = material.customProgramCacheKey.call(material);
  material.customProgramCacheKey = () => `${key}|${kind}`;
  material.onBeforeCompile = (shader, renderer) => {
    was.call(material, shader, renderer);
    Object.assign(shader.uniforms, air, { uFine: relief.uFine });
    if (kind === 'roof') shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 dry; varying vec3 vDry;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDry = dry;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${AIR}\nuniform float uFine;\n${NOISE}${kind === 'roof' ? '\nvarying vec3 vDry;' : ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${BODY[kind]}${{ roof: '\nsnowMass = uCover * uFine;', slush: '\nsnowMass = uCover * 0.5 * uFine;' }[kind] ?? ''}`);
  };
  return material;
}

// Тёплый город у моря: вода и зелёные парки поверх песка. Один раз строим по контурам с карты, дальше только рисуем: два вызова на весь город.
import * as THREE from 'three';
import { air } from './season.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NOISE = `varying vec3 vSpot;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }`;

function sheet(list, y) { // контуры [x, z, x, z…] → плоская сетка
  const parts = [];
  for (const p of list) {
    const ring = [];
    for (let i = 0; i < p.length; i += 2) ring.push(new THREE.Vector2(p[i], -p[i + 1]));
    if (ring.length < 3) continue;
    const geo = new THREE.ShapeGeometry(new THREE.Shape(ring)).rotateX(-Math.PI / 2);
    geo.deleteAttribute('uv');
    parts.push(geo);
  }
  return parts.length ? mergeGeometries(parts).translate(0, y, 0) : null;
}
const spotted = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;');
};

export function createShore(scene, city) {
  const root = new THREE.Group(), time = { value: 0 };
  const water = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xfff2d8, shininess: 90, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    spotted(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTime;\n${NOISE}`)
      .replace('#include <map_fragment>', `
vec2 at = mod(vSpot.xz, 2048.0);
diffuseColor.rgb = mix(vec3(0.012, 0.17, 0.24), vec3(0.05, 0.36, 0.4), soft(at * 0.012) * 0.7 + soft(at * 0.05) * 0.3);`)
      .replace('#include <normal_fragment_maps>', `
float away = length(cameraPosition - vSpot), calm = 1.0 / (1.0 + away * 0.012);
vec2 wave = vec2(soft(at * 0.9 + uTime * vec2(0.5, 0.2)) - soft(at * 0.9 + uTime * vec2(0.5, 0.2) + vec2(0.35, 0.0)), soft(at * 0.9 - uTime * vec2(0.3, 0.4)) - soft(at * 0.9 - uTime * vec2(0.3, 0.4) + vec2(0.0, 0.35)))
  + 0.6 * vec2(soft(at * 0.21 + uTime * 0.16) - soft(at * 0.21 + uTime * 0.16 + vec2(0.3, 0.0)), soft(at * 0.21 - uTime * 0.13) - soft(at * 0.21 - uTime * 0.13 + vec2(0.0, 0.3)));
vec3 up = normalize(vec3(wave.x * 0.9 * calm, 1.0, wave.y * 0.9 * calm));
normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
float skim = pow(1.0 - max(0.0, dot(up, normalize(cameraPosition - vSpot))), 4.0);`)
      .replace('#include <opaque_fragment>', `#ifdef USE_FOG
outgoingLight = mix(outgoingLight, fogColor, skim * 0.72);
#endif
#include <opaque_fragment>`);
  };
  const lawn = new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  lawn.onBeforeCompile = (shader) => {
    shader.uniforms.uTurf = air.uTurf;
    spotted(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uTurf;\n${NOISE}`).replace('#include <map_fragment>', `
vec2 at = mod(vSpot.xz, 2048.0);
diffuseColor.rgb = mix(vec3(0.075, 0.15, 0.035), vec3(0.15, 0.22, 0.07), soft(at * 0.09) * 0.6 + soft(at * 0.6) * 0.4) * (0.4 + 1.1 * texture2D(uTurf, at * 0.3).r);`);
  };
  for (const [list, material, y] of [[city.parks, lawn, 0.012], [city.water, water, 0.02]]) {
    const geo = sheet(list, y);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
  scene.add(root);
  return { root, frame: (t) => (time.value = t % 600) };
}

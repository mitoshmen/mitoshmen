// Здания из открытой карты almaty-3d (© 2026 tokkozhin, MIT): участки по несколько домов, каждый рисуется одним вызовом.
// Вдали — грубый вид, ближе — средний, вплотную — подробный; далёкие участки выгружаются, чтобы не занимать память телефона.
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { light } from './houses.js';
import { air } from './season.js';

// прозрачность вершины хранит, что это: 0 стена, 1 сплошное стекло, 2 витрина, 3 вывеска, 4 кровля, 5 окно в стене, 6 простой дом для объёмной карты: окна рисует шейдер
const LOOK = `
int use = int(vColor.a * 6.375 + 0.5);
vec3 wide = cross(dFdx(vLocal), dFdy(vLocal));
vec3 face = length(wide) > 0.0 ? normalize(wide) : vec3(0.0, 1.0, 0.0);
vec3 ray = normalize(cameraPosition - vSpot);
if (dot(face, ray) < 0.0) face = -face;
float far = distance(cameraPosition, vSpot);
float turn = floor(atan(face.x, -face.z) * 20.0 + 0.5) / 20.0; // округляем: иначе от дрожания нормали окна рябят
float u = abs(face.y) > 0.98 ? vLocal.x : dot(vLocal.xz, vec2(cos(turn), sin(turn)));
diffuseColor = vec4(pow(vColor.rgb, vec3(2.2)), 1.0);
if (use == 6) {
  vec2 cell = vec2(u / 3.2, vSpot.y / 3.1), at = fract(cell);
  float near = 1.0 - smoothstep(700.0, 1800.0, far), pane = step(0.25, at.x) * step(at.x, 0.78) * step(0.28, at.y) * step(at.y, 0.8), lit = step(1.0 - 0.6 * awakeNow, roll(floor(cell) + floor(turn * 3.0)));
  pane = mix(0.28, pane, near);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.1), pane * 0.8);
  totalEmissiveRadiance += vec3(1.0, 0.74, 0.42) * pane * mix(0.5 * awakeNow, lit, near) * night * 0.55;
} else if (use == 3) {
  totalEmissiveRadiance += diffuseColor.rgb * mix(0.12, 1.1, night);
} else if (use == 1 || use == 2 || use == 5) {
  vec2 cell = use == 1 ? vec2(u / 1.5, vSpot.y / 3.3) : vec2(u / 3.4, vSpot.y / 3.1);
  float seed = roll(floor(cell) + floor(turn * 3.0));
  vec3 back = reflect(-ray, face);
  float slant = pow(1.0 - max(0.0, dot(ray, face)), 3.0), sky = smoothstep(0.35, 0.75, cloud(back.xz / max(0.15, abs(back.y) + 0.25) * 3.0 + seed * 0.4 * (1.0 - smoothstep(90.0, 260.0, far))));
  float clear = 1.0;
  if (use == 1) { // переплёт стеклянной стены виден только вблизи
    vec2 edge = min(fract(cell), 1.0 - fract(cell)) * vec2(1.5, 3.3);
    clear = mix(1.0, smoothstep(0.03, 0.05, min(edge.x, edge.y)), 1.0 - smoothstep(50.0, 130.0, far));
    diffuseColor.rgb *= mix(0.84 + 0.32 * seed, 1.0, smoothstep(90.0, 260.0, far));
  }
  diffuseColor.rgb *= mix(0.45, 1.0, clear);
  totalEmissiveRadiance += clear * skyTone * (0.05 + 0.14 * sky + 0.4 * slant) * (1.0 - night * 0.88);
  float awake = use == 2 ? 1.0 : use == 5 ? step(1.0 - 0.75 * awakeNow, seed) : step(0.52, seed) * step(0.45, roll(floor(vec2(u / 13.0, vSpot.y / 4.0))));
  totalEmissiveRadiance += clear * mix(vec3(1.0, 0.72, 0.38), vec3(0.8, 0.9, 1.0), step(0.75, fract(seed * 13.7))) * awake * night * (use == 2 ? 0.9 : 0.35 + 0.5 * fract(seed * 5.1));
  if (use == 2) totalEmissiveRadiance += vec3(0.5, 0.42, 0.3) * 0.12;
} else {
  float stain = cloud(vec2(u * 0.9, vSpot.y * 0.09)) * 0.6 + cloud(vec2(u, vSpot.y) * 0.16) * 0.4;
  if (abs(face.y) < 0.6) {
    float near = 1.0 - smoothstep(40.0, 120.0, far);
    vec2 slab = vec2(u / 2.4, vSpot.y / 1.2);
    slab.x += 0.5 * mod(floor(slab.y), 2.0);
    vec2 edge = min(fract(slab), 1.0 - fract(slab)) * vec2(2.4, 1.2);
    diffuseColor.rgb *= 0.94 * (1.0 - 0.13 * near * (1.0 - smoothstep(0.0, 0.035, min(edge.x, edge.y)))) * (0.86 + 0.24 * stain);
    diffuseColor.rgb *= mix(vec3(0.72, 0.7, 0.68), vec3(1.0), smoothstep(-0.4, 2.6, vSpot.y + stain));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.4) * night * 0.4 * exp(-max(0.0, vSpot.y) / 13.0);
  } else {
    float heap = smoothstep(0.55, 0.9, face.y) * (use == 4 ? 1.0 : 0.85) * smoothstep(0.12, 0.34, cloud(vSpot.xz * 0.35) + 0.1);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.2 * stain), vec3(0.76, 0.78, 0.83), face.y > 0.0 && vSpot.y > 0.4 ? heap * uCover : 0.0);
  }
}`;

export function blockMaterial(cover = air.uCover) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'blocks';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { night: light.night, skyTone: light.sky, awakeNow: light.awake, uCover: cover });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;\nvec2 corner = floor(modelMatrix[3].xz / 200.0) * 200.0; vLocal = mat3(modelMatrix) * position + vec3(modelMatrix[3].x - corner.x, modelMatrix[3].y, modelMatrix[3].z - corner.y);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
uniform float night, awakeNow, uCover; uniform vec3 skyTone; varying vec3 vSpot; varying vec3 vLocal;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1, 0)), f.x), mix(roll(i + vec2(0, 1)), roll(i + 1.0), f.x), f.y);
}`).replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', LOOK);
  };
  return m;
}

// какой вид нужен участку на расстоянии away от его края; rich — мощность телефона, tall — высота
export function levelAt(away, far, rich, tall = 20) {
  if (away > far + (rich > 0.3 ? 160 + tall * (rich > 0.6 ? 3 : 2) : 60 + tall)) return null;
  const [close, middle] = rich > 0.9 ? [80, 300] : rich > 0.6 ? [40, 170] : rich > 0.3 ? [8, 90] : [-Infinity, 0];
  return away < close ? 'near' : away < middle ? 'mid' : 'far';
}

export function createBlocks(scene, list, ready, paint = blockMaterial(), load = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)) {
  const all = list.map(([x, z, reach, tall], id) => ({ id, x, z, reach, tall, holder: null, parts: {}, busy: null, tries: 0, again: 0 }));
  let working = 0;
  async function bring(b, file) {
    b.busy = file;
    working++;
    try {
      const { scene: model } = await load.loadAsync(`almaty/blocks/${b.id}${file}.glb`);
      b.holder ??= Object.assign(new THREE.Group(), { visible: false });
      b.holder.position.set(b.x, 0, b.z);
      const meshes = [];
      model.updateMatrixWorld(true);
      model.traverse((o) => o.isMesh && meshes.push(o));
      for (const o of meshes) {
        const name = file ? 'near' : [o, o.parent].map((q) => q.name).find((n) => n === 'mid' || n === 'far') ?? 'mid';
        o.material = paint;
        o.receiveShadow = true;
        o.castShadow = name !== 'far';
        o.matrix.copy(o.matrixWorld);
        o.matrixAutoUpdate = false;
        o.visible = false;
        b.parts[name] = o;
        b.holder.add(o);
      }
      b.holder.updateMatrix();
      b.holder.matrixAutoUpdate = false;
      b.holder.updateMatrixWorld(true);
      if (!b.holder.parent) {
        await ready(b.holder);
        scene.add(b.holder);
      }
      b.tries = 0;
    } catch {
      b.again = performance.now() + 3000 * 2 ** Math.min(4, b.tries++); // связь пропала: попробуем позже
    }
    b.busy = null;
    working--;
  }
  const drop = (b, names) => {
    for (const name of names) {
      const o = b.parts[name];
      if (!o) continue;
      o.geometry.dispose();
      o.removeFromParent();
      delete b.parts[name];
    }
  };
  const update = (x, z, far, rich) => {
    let next = null, best = Infinity;
    for (const b of all) {
      const away = Math.hypot(b.x - x, b.z - z) - b.reach, want = levelAt(away, far, rich, b.tall), seen = want !== null, { mid, far: rough, near } = b.parts;
      if (b.holder && b.busy === null) {
        if (away > far + 1100 + b.tall * 3) {
          drop(b, ['near', 'mid', 'far']);
          b.holder.removeFromParent();
          b.holder = null;
          continue;
        }
        if (near && away > 260) drop(b, ['near']);
      }
      if (b.holder) {
        b.holder.visible = seen;
        const show = want === 'near' && near ? near : want === 'far' ? rough ?? mid : mid ?? rough;
        for (const o of Object.values(b.parts)) o.visible = o === show;
      }
      const file = !mid && !rough ? '' : want === 'near' && !near ? '-near' : null;
      if (file === null || b.busy !== null || performance.now() < b.again || away > far + 420 + b.tall * 3) continue;
      if (away < best) [next, best] = [[b, file], away];
    }
    if (next && working < 3) bring(...next); // не больше трёх загрузок сразу, сначала ближние
  };
  return Object.assign(update, { list: all, clear: () => all.forEach((b) => b.holder && b.busy === null && (drop(b, ['near', 'mid', 'far']), b.holder.removeFromParent(), (b.holder = null))) });
}

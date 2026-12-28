// Горы: рельеф с подробностью по расстоянию, дальние хребты, ельник, следы от лыж и снег в воздухе
import * as THREE from 'three';
import { GRADE } from '../grade.js';
import { createDome, tones } from '../drive/sky.js';
import { plant } from '../drive/trees.js';
import { HALF, STEP } from './plan.js';

const CELLS = 24; // клеток на стороне куска
export const SUN = new THREE.Vector3(-0.52, 0.66, 0.54).normalize(); // как в tools/render_tau.py: тени гор запечены под это солнце

export function createLand(scene, relief, { ground, snow, far, lights, touch }) {
  const { dome, uniforms: sky } = createDome();
  dome.scale.setScalar(5);
  sky.sun.value.copy(SUN);
  scene.add(dome);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa2b4, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, sun, sun.target);
  const SPAN = 26;
  Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 10, far: 260 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.05;
  scene.fog = new THREE.Fog(0xffffff, 300, 24000);

  // ---------- снег под ногами: цвет и тени с картинки из Blender, вблизи — настоящая зернистость ----------
  for (const t of [ground, snow, lights]) t.wrapS = t.wrapT = t === snow ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  ground.colorSpace = snow.colorSpace = THREE.SRGBColorSpace;
  ground.anisotropy = touch ? 2 : 8;
  ground.flipY = snow.flipY = false;
  const shared = { snow: { value: snow }, lights: { value: lights }, night: { value: 0 }, tone: { value: new THREE.Color() }, sunny: { value: 1 } };
  const skin = new THREE.MeshLambertMaterial({ map: ground });
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <uv_vertex>', `#include <uv_vertex>
vMapUv = position.xz / ${(HALF * 2).toFixed(1)} + 0.5;
vAt = position;`);
    // свет уже запечён в картинку: наклон склона второй раз не считаем, остаётся только тень от людей и вещей рядом
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform sampler2D snow, lights; uniform float night, sunny; uniform vec3 tone;')
      .replace('#include <map_fragment>', `vec4 base = texture2D(map, vMapUv);
float away = length(vViewPosition), white = smoothstep(0.45, 0.8, base.g);
vec3 grain = texture2D(snow, vAt.xz / 5.0).rgb, wide = texture2D(snow, vAt.zx / 37.0).rgb;
float rough = (grain.g - 0.8) * smoothstep(90.0, 6.0, away) * 1.5 + (wide.g - 0.8) * smoothstep(900.0, 60.0, away) * 0.9;
base.rgb *= 1.0 + rough * mix(0.6, 1.0, white);
diffuseColor.rgb = base.rgb;
vec4 lit = texture2D(lights, vMapUv);`)
      .replace('#include <opaque_fragment>', `float shade = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(0.0001, dot(diffuseColor.rgb, vec3(0.333)) * sunny), 0.0, 1.0);
vec3 glint = vec3(0.0);
if (away < 40.0) { // искры на солнце
  vec3 spark = texture2D(snow, vAt.xz * 1.7 + vViewPosition.xy * 0.02).rgb;
  glint = vec3(smoothstep(0.93, 1.0, spark.g)) * white * shade * (1.0 - night) * smoothstep(40.0, 8.0, away) * 0.25;
}
outgoingLight = diffuseColor.rgb * tone * mix(0.62, 1.0, shade) + diffuseColor.rgb * lit.rgb * night * 2.4 + glint;
#include <opaque_fragment>`);
  };

  // ---------- куски рельефа: чем дальше, тем крупнее ----------
  const root = new THREE.Group(), pieces = new Map(), side = CELLS + 3, index = [];
  scene.add(root);
  for (let j = 0; j < side - 1; j++) for (let i = 0; i < side - 1; i++) {
    const a = j * side + i;
    index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
  }
  const order = new THREE.BufferAttribute(new Uint16Array(index), 1);
  function make(size, i, j) {
    const x0 = -HALF + i * size, z0 = -HALF + j * size, step = size / CELLS, pos = new Float32Array(side * side * 3), nor = new Int8Array(side * side * 4), skirt = size * 0.035 + 0.6;
    let low = Infinity, high = -Infinity;
    for (let b = 0, k = 0; b < side; b++) for (let a = 0; a < side; a++, k++) {
      const x = x0 + Math.min(CELLS, Math.max(0, a - 1)) * step, z = z0 + Math.min(CELLS, Math.max(0, b - 1)) * step, g = relief.ground(x, z), edge = a === 0 || b === 0 || a === side - 1 || b === side - 1;
      pos[k * 3] = x;
      pos[k * 3 + 1] = g.y - (edge ? skirt : 0);
      pos[k * 3 + 2] = z;
      const l = 127 / Math.hypot(g.dx, 1, g.dz);
      nor[k * 4] = -g.dx * l;
      nor[k * 4 + 1] = l;
      nor[k * 4 + 2] = -g.dz * l;
      low = Math.min(low, g.y);
      high = Math.max(high, g.y);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setIndex(order);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + size / 2, (low + high) / 2, z0 + size / 2), Math.hypot(size * 0.71, (high - low) / 2));
    const m = new THREE.Mesh(geo, skin);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    root.add(m);
    return m;
  }
  const LEAF = 50; // самые мелкие куски: 50 м, клетка 2 м
  let fine = 1.5;
  function wanted(size, i, j, p, out) {
    const x = -HALF + (i + 0.5) * size, z = -HALF + (j + 0.5) * size, d = Math.hypot(Math.max(0, Math.abs(p.x - x) - size / 2), Math.max(0, Math.abs(p.z - z) - size / 2), p.y * 0.8);
    if (size > LEAF && d < size * fine) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) wanted(size / 2, i * 2 + a, j * 2 + b, p, out);
    else out.push([size, i, j]);
  }
  let clock = 0;
  // now — собрать всё сразу (при входе), иначе по два куска за кадр
  function shape(eye, now = false) {
    const list = [], p = { x: eye.x, z: eye.z, y: Math.max(0, eye.y - relief.height(eye.x, eye.z)) };
    wanted(HALF * 2, 0, 0, p, list);
    let budget = now ? 1e9 : 2, whole = true;
    const show = new Set();
    for (const [size, i, j] of list) {
      const key = `${size},${i},${j}`;
      let m = pieces.get(key);
      if (!m && budget > 0) {
        budget--;
        pieces.set(key, (m = make(size, i, j)));
      }
      if (m) show.add(key), (m.userData.at = clock);
      else whole = false;
    }
    if (!whole) return; // пока новые куски не готовы, показываем прежние
    for (const [key, m] of pieces) {
      m.visible = show.has(key);
      if (!m.visible && clock - m.userData.at > 20) {
        root.remove(m);
        m.geometry.dispose();
        pieces.delete(key);
      }
    }
  }

  // ---------- дальние хребты ----------
  const ridge = new THREE.MeshLambertMaterial({ color: 0xffffff });
  ridge.onBeforeCompile = (s) => {
    s.uniforms.night = shared.night;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vUp = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt, vUp; uniform float night;
float bump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + vec2(1, 1), vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ // ельник ниже 2700 м на пологих и теневых склонах, выше скалы и снег, на севере — город на равнине
  float n = bump(vAt.xz / 420.0) * 0.5 + bump(vAt.xz / 130.0) * 0.3 + bump(vAt.xz / 45.0) * 0.2, steep = 1.0 - vUp.y;
  float wood = smoothstep(0.42, 0.56, n + steep * 0.5 - vUp.z * 0.45) * smoothstep(1150.0, 850.0, vAt.y + n * 250.0) * smoothstep(-650.0, -350.0, vAt.y);
  vec3 tint = mix(vec3(0.8, 0.86, 0.95), vec3(0.06, 0.09, 0.085), wood * 0.9);
  tint = mix(tint, vec3(0.2, 0.175, 0.175), smoothstep(0.34, 0.6, steep + (n - 0.5) * 0.5) * 0.85 * smoothstep(300.0, 900.0, vAt.y));
  float plain = smoothstep(-650.0, -780.0, vAt.y);
  vec2 block = floor(vAt.xz / vec2(70.0, 90.0));
  float dice = fract(sin(dot(block, vec2(12.9898, 78.233))) * 43758.5453);
  tint = mix(tint, vec3(0.34, 0.35, 0.38) + dice * 0.16, plain);
  diffuseColor.rgb = tint;
}`)
      .replace('#include <emissivemap_fragment>', `{ // огни ночного города
  float plain = smoothstep(-650.0, -780.0, vAt.y);
  vec2 cell = floor(vAt.xz / 38.0);
  float dice = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), street = max(step(0.86, fract(vAt.x / 420.0)), step(0.88, fract(vAt.z / 520.0)));
  totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * plain * night * (0.16 + 0.9 * step(0.72, dice) + street * 0.7);
}`);
  };
  far.traverse((o) => o.isMesh && ((o.material = ridge), (o.frustumCulled = false)));
  scene.add(far);

  // ---------- ельник: картинки вокруг игрока, дальше лес нарисован на земле ----------
  const woods = new Map(), TILE = 160;
  let reach = 520;
  function grove(i, j) {
    const list = [], n = TILE / STEP, x0 = i * TILE, z0 = j * TILE;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) for (const t of relief.trees((x0 + HALF) / STEP + a, (z0 + HALF) / STEP + b)) list.push([t.k > 1.15 ? 'silver' : 'spruce', t.x - x0, t.z - z0, t.k * 1.12, relief.height(t.x, t.z)]);
    if (!list.length) return null;
    const m = plant(list);
    m.position.set(x0, 0, z0);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    m.castShadow = false;
    scene.add(m);
    return m;
  }
  function grow(eye, now = false) {
    const i0 = Math.floor((eye.x - reach) / TILE), i1 = Math.floor((eye.x + reach) / TILE), j0 = Math.floor((eye.z - reach) / TILE), j1 = Math.floor((eye.z + reach) / TILE);
    let budget = now ? 1e9 : 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot((i + 0.5) * TILE - eye.x, (j + 0.5) * TILE - eye.z), key = `${i},${j}`;
      if (d > reach) continue;
      if (!woods.has(key)) {
        if (--budget < 0) continue;
        woods.set(key, { m: grove(i, j) });
      }
      woods.get(key).at = clock;
    }
    for (const [key, w] of woods) {
      const [i, j] = key.split(',');
      if (Math.hypot((+i + 0.5) * TILE - eye.x, (+j + 0.5) * TILE - eye.z) < reach * 1.3) continue;
      if (w.m) scene.remove(w.m), w.m.geometry.dispose(), w.m.dispose();
      woods.delete(key);
    }
  }

  // ---------- следы ----------
  const LONG = 700, lines = new Float32Array(LONG * 4 * 3), fade = new Float32Array(LONG * 4), idx = [];
  for (let i = 0; i < LONG; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const trailGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lines, 3)).setAttribute('fade', new THREE.BufferAttribute(fade, 1));
  trailGeo.setIndex(idx);
  const trail = new THREE.Mesh(trailGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { tone: shared.tone },
    vertexShader: 'attribute float fade; varying float v; varying float far; void main() { v = fade; vec4 p = modelViewMatrix * vec4(position, 1.0); far = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float v, far; uniform vec3 tone; void main() { gl_FragColor = vec4(vec3(0.42, 0.52, 0.68) * tone, v * 0.55 * smoothstep(160.0, 30.0, far));\n#include <colorspace_fragment>\n${GRADE}\n}`,
  }));
  trail.frustumCulled = false;
  scene.add(trail);
  let next = 0;
  const last = new Map();
  // key — какая лыжа, off — в сторону, wide — ширина следа; null вместо точки — след прервался
  function mark(key, x, z, h, wide, deep = 1) {
    const old = last.get(key), cx = Math.cos(h) * wide, sz = -Math.sin(h) * wide, now = [x - cx, z - sz, x + cx, z + sz];
    if (old && Math.hypot(old[0] - now[0], old[1] - now[1]) < 0.35) return;
    last.set(key, now);
    if (!old || Math.hypot(old[0] - now[0], old[1] - now[1]) > 4) return;
    const at = (next++ % LONG) * 4;
    [old[0], old[1], old[2], old[3], now[0], now[1], now[2], now[3]].forEach((v, i) => (lines[(at + (i >> 1)) * 3 + (i % 2) * 2] = v));
    for (let i = 0; i < 4; i++) {
      lines[(at + i) * 3 + 1] = relief.height(lines[(at + i) * 3], lines[(at + i) * 3 + 2]) + 0.03;
      fade[at + i] = deep;
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.fade.needsUpdate = true;
  }

  // ---------- снежная пыль из-под кантов и снегопад ----------
  const DUST = 420, dust = { pos: new Float32Array(DUST * 3).fill(-1e4), vel: new Float32Array(DUST * 3), life: new Float32Array(DUST) };
  const puff = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dust.pos, 3)).setAttribute('life', new THREE.BufferAttribute(dust.life, 1));
  const spray = new THREE.Points(puff, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tone: shared.tone, size: { value: 600 } },
    vertexShader: 'attribute float life; uniform float size; varying float v; void main() { v = life; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(90.0, size * (0.5 - life * 0.36) / max(0.6, -p.z)) * step(0.001, life); }',
    fragmentShader: `varying float v; uniform vec3 tone; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(mix(tone, vec3(1.0), 0.3), smoothstep(0.5, 0.1, d) * min(0.5, v * 0.8));\n#include <colorspace_fragment>\n${GRADE}\n}`,
  }));
  spray.frustumCulled = false;
  scene.add(spray);
  let grainAt = 0;
  function kick(x, y, z, vx, vy, vz, n) {
    for (let i = 0; i < n; i++) {
      const k = grainAt++ % DUST;
      dust.pos.set([x + (Math.random() - 0.5) * 0.5, y + 0.05, z + (Math.random() - 0.5) * 0.5], k * 3);
      dust.vel.set([vx * (0.6 + Math.random() * 0.7) + (Math.random() - 0.5), vy * (0.4 + Math.random()), vz * (0.6 + Math.random() * 0.7) + (Math.random() - 0.5)], k * 3);
      dust.life[k] = 0.7 + Math.random() * 0.5;
    }
  }
  const flakes = new THREE.BufferGeometry(), many = 7000, box = new Float32Array(many * 3).map(() => Math.random());
  flakes.setAttribute('position', new THREE.BufferAttribute(box, 3));
  const fall = new THREE.Points(flakes, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tone: shared.tone, eye: { value: new THREE.Vector3() }, time: { value: 0 }, size: { value: 60 } },
    vertexShader: `uniform vec3 eye; uniform float time, size; varying float v; void main() {
  vec3 span = vec3(46.0, 26.0, 46.0), p = position * span;
  p += vec3(sin(time * 0.7 + position.y * 30.0) * 0.7 + time * 0.9, -time * (1.0 + position.x * 0.7), cos(time * 0.6 + position.x * 30.0) * 0.7);
  p = mod(p - eye, span) - span * 0.5 + eye;
  vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; v = smoothstep(23.0, 14.0, length(p - eye)) * smoothstep(0.4, 1.6, -q.z); gl_PointSize = clamp(size * 0.03 / max(0.5, -q.z), 1.2, 7.0); }`,
    fragmentShader: `varying float v; uniform vec3 tone; void main() { gl_FragColor = vec4(mix(tone, vec3(1.0), 0.45), v * 0.8 * smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)));\n#include <colorspace_fragment>\n${GRADE}\n}`,
  }));
  fall.frustumCulled = false;
  scene.add(fall);

  const top = new THREE.Color(), low = new THREE.Color(), warm = new THREE.Color();
  let texel = 0.05;
  return {
    shape, grow, mark, kick, far, sun,
    lift: (key) => last.delete(key),
    // подробность по силе устройства: 0 … 3
    level(q) {
      fine = [0.95, 1.25, 1.6, 2.1][q];
      reach = [230, 340, 520, 760][q];
      flakes.setDrawRange(0, [700, 1800, 4200, many][q]);
      const size = [0, 0, 1024, 2048][q];
      sun.castShadow = size > 0;
      if (size) {
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        texel = (SPAN * 2) / size;
      }
    },
    set(day) {
      const { dusk } = tones(day, top, low);
      low.lerp(warm.set(0xbfd2ea), day * 0.55);
      sky.top.value.copy(top);
      sky.low.value.copy(low);
      sky.day.value = day;
      sun.color.set(0x8ea6e8).lerp(warm.set(0xfff0da), day).lerp(warm.set(0xffa05c), dusk * 0.7);
      sun.intensity = 0.35 + day * 2.7;
      hemi.color.copy(top).lerp(warm.set(0xc4cfe6), (1 - day) * 0.5).lerp(warm.set(0xffffff), 0.45 + day * 0.35);
      hemi.groundColor.copy(low).multiplyScalar(0.8);
      hemi.intensity = 1.3;
      scene.fog.color.copy(low);
      shared.night.value = 1 - day;
      shared.sunny.value = Math.max(0.05, sun.intensity * 0.18);
      // общий тон снега: днём белый, в сумерках розовый, ночью синий от луны
      shared.tone.value.set(0x5d6b88).lerp(warm.set(0xffffff), day).lerp(warm.set(0xf0b39a), dusk * 0.6);
      return top;
    },
    frame(dt, t, eye, me, height) {
      clock += dt;
      shape(eye);
      grow(eye);
      dome.position.copy(eye);
      sky.time.value = t;
      fall.material.uniforms.eye.value.copy(eye);
      fall.material.uniforms.time.value = t;
      fall.material.uniforms.size.value = spray.material.uniforms.size.value = height;
      sun.target.position.set(Math.round(me.x / texel) * texel, me.y, Math.round(me.z / texel) * texel);
      sun.position.copy(SUN).multiplyScalar(120).add(sun.target.position);
      let live = false;
      for (let k = 0; k < DUST; k++) {
        if (dust.life[k] <= 0) continue;
        live = true;
        dust.life[k] -= dt;
        dust.vel[k * 3 + 1] -= 6 * dt;
        for (let a = 0; a < 3; a++) {
          dust.vel[k * 3 + a] *= 1 - dt * 1.8;
          dust.pos[k * 3 + a] += dust.vel[k * 3 + a] * dt;
        }
      }
      spray.visible = live;
      if (live) puff.attributes.position.needsUpdate = puff.attributes.life.needsUpdate = true;
    },
    clear() {
      last.clear();
      fade.fill(0);
      trailGeo.attributes.fade.needsUpdate = true;
    },
  };
}

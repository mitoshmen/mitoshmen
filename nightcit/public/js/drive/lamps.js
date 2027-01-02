// Огни машин. Место, длину и направление каждой лампы берём с самой модели: сияние лежит ровно на фаре, фонаре и поворотнике.
import * as THREE from 'three';
import { ON, PERIOD } from './clicks.js';

// мигание: x — докуда добежала дорожка светодиодов, y — накал обычной лампы (загорается и гаснет плавно)
const own = { value: new THREE.Vector2() }, flow = { value: new THREE.Vector2() }, steady = { value: new THREE.Vector2(1, 1) }, dark = { value: 0 };
function phase(t, out) {
  const p = ((t % PERIOD) + PERIOD) % PERIOD, lit = p < ON;
  out.set(lit ? Math.min(1, 0.12 + p / 0.17) : 0, lit ? 1 - Math.exp(-p / 0.035) : Math.exp(-(p - ON) / 0.045));
}
// mine — сколько секунд мигает своя машина, rest — общие часы для остальных
export function beat(mine, rest, night) {
  phase(mine, own.value);
  phase(rest, flow.value);
  dark.value = Math.min(1, night * 1.6);
}
const LEDS = { jetpis: 1, sonata: 1, lexa: 1, malibu: 1, bestik: 1, altai: 1, tulpar: 1, qaisar: 1 }; // у новых огонёк бежит наружу, у остальных — обычная лампа
const clock = (mine) => (mine ? own : flow);

// стекло поворотника: светится по ходу мигания
export function winkMaterial(source, kind, mine) {
  const m = source.clone(), bulb = !LEDS[kind];
  m.emissive.setHex(0xff8008);
  m.emissiveIntensity = 3.2;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.wink = clock(mine);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float run; varying float vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = run;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 wink; varying float vRun;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= ${bulb ? 'wink.y' : 'smoothstep(vRun - 0.1, vRun, wink.x * 1.1) * step(0.01, wink.x)'};`);
  };
  m.customProgramCacheKey = () => `wink-${bulb}`;
  return m;
}

// сияние — карточка, повёрнутая к камере и вытянутая вдоль лампы; сбоку и сзади лампу не видно, и сияния нет
const cards = new Map();
function cardMaterial(name, color, power, uniform, bulb) {
  const key = `${name}:${bulb}`;
  if (!cards.has(key)) cards.set(key, new THREE.ShaderMaterial({
    uniforms: { wink: uniform, dark, color: { value: new THREE.Color(color) }, power: { value: power } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 far, face; attribute vec4 corner; uniform vec2 wink; varying vec3 vAt; varying vec2 vLit;
void main() {
  float r = corner.z, go = ${bulb ? '1.0' : 'max(0.05, wink.x)'};
  vec4 a = modelViewMatrix * vec4(position, 1.0), b = modelViewMatrix * vec4(mix(position, far, go), 1.0);
  vec2 along = b.xy - a.xy; float len = length(along);
  along = len > 0.004 ? along / len : vec2(1.0, 0.0);
  vec4 at = mix(a, b, corner.x * 0.5 + 0.5);
  at.xy += (along * corner.x + vec2(-along.y, along.x) * corner.y) * r;
  vAt = vec3(corner.x * r + (corner.x > 0.0 ? len : 0.0), corner.y * r, len) / r;
  float seen = dot(normalize(normalMatrix * face), normalize(-a.xyz));
  vLit = vec2(smoothstep(0.02, 0.55, seen) * ${bulb ? 'wink.y' : 'step(0.01, wink.x)'} * corner.w, 0.0);
  gl_Position = projectionMatrix * at;
  vec4 front = projectionMatrix * (at + vec4(0.0, 0.0, min(r * 0.7, 0.3), 0.0)); // сияние не режется о кузов
  if (front.w > 0.1) gl_Position.z = front.z / front.w * gl_Position.w;
}`,
    fragmentShader: `uniform vec3 color; uniform float power, dark; varying vec3 vAt; varying vec2 vLit;
void main() {
  float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vAt.z), vAt.y));
  if (d > 1.0 || vLit.x < 0.004) discard;
  float soft = (1.0 - d) * (1.0 - d), core = smoothstep(0.24, 0.0, d);
  gl_FragColor = vec4((color * soft * (0.3 + 0.7 * dark) + mix(color, vec3(1.0), 0.45) * core * 0.55) * vLit.x * power, 1.0);
  #include <colorspace_fragment>
}`,
  }));
  return cards.get(key);
}
// лампы: [начало, конец, куда светит, радиус, сила]
export function cardGeometry(list) {
  const pos = [], far = [], face = [], corner = [], index = [];
  for (const [a, b, n, r, k] of list) {
    const from = pos.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(...a);
      far.push(...b);
      face.push(...n);
      corner.push(x, y, r, k);
    }
    index.push(from, from + 1, from + 2, from, from + 2, from + 3);
  }
  const geo = new THREE.BufferGeometry().setIndex(index);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('far', new THREE.Float32BufferAttribute(far, 3));
  geo.setAttribute('face', new THREE.Float32BufferAttribute(face, 3));
  geo.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 4));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 3;
  return geo;
}
const LOOK = { head: [0xc4d6ff, 0.62], high: [0xd6e4ff, 0.7], tail: [0xc00c08, 0.7], stop: [0xff160c, 0.72], turn: [0xff8210, 1.05], back: [0xf4f6ff, 0.7] };
export function glow(name, geometry, { bulb = false, mine = false } = {}) {
  const wink = name === 'turn', [color, power] = LOOK[name];
  const mesh = new THREE.Mesh(geometry, cardMaterial(wink ? `turn${mine}` : name, color, power, wink ? clock(mine) : steady, !wink || bulb));
  mesh.visible = false;
  mesh.renderOrder = 2;
  return mesh;
}

// лучи в воздухе: два прозрачных конуса от фар; near — ближний короткий и вниз, дальний длинный и прямо
const RAY = { uniforms: { reach: { value: 0 }, power: { value: 0 } } };
let rayMaterial = null;
export function rays(heads) {
  rayMaterial ??= new THREE.ShaderMaterial({
    uniforms: RAY.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float reach; varying vec3 vN, vP; varying float vL;
void main() {
  vL = position.z;
  float wide = 0.07 + vL * mix(1.55, 2.3, reach), run = mix(7.5, 17.0, reach) * vL;
  vec3 p = vec3(position.x * wide, position.y * wide * 0.62 - run * mix(0.075, 0.012, reach), run);
  vec4 at = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * vec3(position.xy, -0.16)); vP = -at.xyz;
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `uniform float power; varying vec3 vN, vP; varying float vL;
void main() {
  float edge = abs(dot(normalize(vN), normalize(vP)));
  gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * power * pow(edge, 2.2) * pow(1.0 - vL, 2.6) * smoothstep(0.0, 0.04, vL), 1.0);
  #include <colorspace_fragment>
}`,
  });
  const cone = new THREE.CylinderGeometry(1, 1, 1, 20, 6, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), group = new THREE.Group();
  for (const [a, b] of heads ?? []) {
    const o = new THREE.Mesh(cone, rayMaterial);
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    o.frustumCulled = false;
    o.renderOrder = 3;
    group.add(o);
  }
  group.visible = false;
  return group;
}
export const airlight = (reach, power) => {
  RAY.uniforms.reach.value = reach;
  RAY.uniforms.power.value = power;
};

const KIND = { headlight: 'head', taillight: 'tail', reverse_light: 'back', indicator_l: 'left', indicator_r: 'right' };
const RADIUS = { head: 0.36, tail: 0.18, back: 0.22, left: 0.27, right: 0.27 };
const plans = new Map();
// найти лампы на модели: точки одной лампы лежат рядом, слева и справа — разные лампы
export function plan(name, model) {
  if (plans.has(name)) return plans.get(name);
  model.updateMatrixWorld(true);
  const home = model.parent ? model.parent.matrixWorld.clone().invert() : new THREE.Matrix4(), // сжатие модели записано в её собственном сдвиге и размере
     at = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Matrix4(), turn = new THREE.Matrix3(), found = {};
  model.traverse((o) => {
    const kind = o.isMesh && KIND[o.material.name];
    if (!kind) return;
    m.multiplyMatrices(home, o.matrixWorld);
    turn.getNormalMatrix(m);
    const { position: P, normal: N } = o.geometry.attributes, points = [];
    for (let i = 0; i < P.count; i++) {
      at.fromBufferAttribute(P, i).applyMatrix4(m);
      n.fromBufferAttribute(N, i).applyMatrix3(turn).normalize();
      points.push({ i, p: at.toArray(), n: n.toArray(), side: at.x > 0 ? 1 : -1 });
    }
    // соседние клетки по 8 см — одна лампа
    const cells = new Map(), key = (v, a = 0, b = 0, c = 0) => `${v.side}:${Math.floor(v.p[0] / 0.08) + a}:${Math.floor(v.p[1] / 0.08) + b}:${Math.floor(v.p[2] / 0.08) + c}`;
    for (const v of points) {
      if (!cells.has(key(v))) cells.set(key(v), { list: [] });
      cells.get(key(v)).list.push(v);
    }
    const lamps = [];
    for (const first of cells.values()) {
      if (first.done) continue;
      const lamp = [], queue = [first];
      first.done = true;
      for (const cell of queue) {
        lamp.push(...cell.list);
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
          const next = cells.get(key(cell.list[0], a, b, c));
          if (next && !next.done) queue.push(Object.assign(next, { done: true }));
        }
      }
      lamps.push(lamp);
    }
    const run = new Float32Array(P.count);
    for (const lamp of lamps) {
      const mid = [0, 1, 2].map((k) => lamp.reduce((s, v) => s + v.p[k], 0) / lamp.length), dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const face = [0, 1, 2].map((k) => lamp.reduce((s, v) => s + v.n[k], 0)), size = Math.hypot(...face) || 1;
      let out = face.map((v) => v / size);
      const end = Math.abs(mid[2]) > 1.2;
      if (end) out = [out[0] * 0.6 + Math.sign(mid[0]) * 0.12, out[1] * 0.3, Math.sign(mid[2])]; // фары светят вперёд, фонари назад
      else out = [Math.sign(mid[0]) * 0.55, 0, 0.8]; // повторитель на зеркале
      const long = Math.hypot(...out), dir = out.map((v) => v / long);
      let a = lamp[0], b = lamp[0];
      for (const v of lamp) if (dist(v.p, mid) > dist(a.p, mid)) a = v;
      for (const v of lamp) if (dist(v.p, a.p) > dist(b.p, a.p)) b = v;
      if (Math.abs(a.p[0]) > Math.abs(b.p[0])) [a, b] = [b, a]; // от середины машины наружу
      const span = dist(a.p, b.p), axis = [0, 1, 2].map((k) => (b.p[k] - a.p[k]) / (span || 1));
      for (const v of lamp) run[v.i] = span ? Math.max(0, Math.min(1, axis.reduce((s, w, k) => s + w * (v.p[k] - a.p[k]), 0) / span)) : 0;
      // концы чуть внутрь, на середину высоты лампы
      const spot = (k) => mid.map((v, q) => v + axis[q] * span * k + dir[q] * 0.03), half = Math.min(0.42, 0.5 - 0.02 / Math.max(0.05, span));
      (found[kind] ??= []).push({ a: spot(-Math.max(0, half)), b: spot(Math.max(0, half)), dir, span, side: Math.sign(mid[0]), end: end ? Math.sign(mid[2]) : 0 });
    }
    if (kind === 'left' || kind === 'right') o.geometry.setAttribute('run', new THREE.BufferAttribute(run, 1));
  });
  // светят только главные лампы, самые большие: мелкие полоски сияния не дают
  const lists = {};
  for (const [kind, lamps] of Object.entries(found)) {
    const best = [];
    for (const side of [-1, 1]) for (const end of [-1, 0, 1]) {
      let list = lamps.filter((v) => v.side === side && v.end === end);
      if (kind === 'tail' && list.length > 1) { // без верхнего стоп-сигнала у стекла и без отражателей внизу бампера
        const outer = list.filter((v) => Math.abs(v.a[0] + v.b[0]) > 0.7), high = Math.max(...outer.map((v) => v.a[1]));
        if (outer.length) list = outer.filter((v) => v.a[1] > 0.7 * high);
      }
      best.push(...list.sort((p, q) => q.span - p.span).slice(0, kind === 'tail' ? 2 : 1));
    }
    lists[kind] = best.map((v) => [v.a, v.b, v.dir, RADIUS[kind] * (v.end ? 1 : 0.5), 1]);
  }
  const made = { lamps: lists };
  for (const [kind, list] of Object.entries(lists)) made[kind] = cardGeometry(list);
  if (lists.head) made.high = cardGeometry(lists.head.map(([a, b, n, r, k]) => [a, b, n, r * 2, k * 1.5])); // дальний: ореол больше, но на той же фаре
  if (lists.tail) made.stop = cardGeometry(lists.tail.map(([a, b, n, r, k]) => [a, b, n, r * 1.25, k]));
  plans.set(name, made);
  return made;
}
export const bulbs = (kind) => !LEDS[kind];

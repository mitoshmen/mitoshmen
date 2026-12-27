// Салют. Каждый двор запускает ракеты по общим часам, поэтому друзья рядом видят одно и то же. Искры считает видеокарта.
import * as THREE from 'three';
import { newYearOf, toNewYear } from './astana.js';

const clock = () => (Date.now() / 1000) % 86400; // общие секунды: у всех одинаковые, даже если время суток выбрано вручную
const YARD = 260; // один «двор» — квадрат со стороной столько метров
const roll = (a, b, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const COLORS = [[1, 0.78, 0.36], [1, 0.22, 0.2], [0.25, 1, 0.42], [0.3, 0.55, 1], [1, 0.35, 0.9], [0.95, 0.95, 1], [0.2, 0.95, 1], [1, 0.55, 0.15]];

// Насколько густо стреляют: 0 — тихо, 1 — полночь. left — миллисекунды до Нового года, после полуночи отрицательные
export function salute(left) {
  const m = -left / 60000;
  if (m < -180 || m > 180) return 0;
  if (m < 0) return m > -60 ? 0.05 + 0.08 * (1 + m / 60) : 0.02; // самые нетерпеливые
  if (m < 12) return 1;
  if (m < 60) return 1 - ((m - 12) / 48) * 0.72;
  return 0.28 * (1 - (m - 60) / 120);
}
// Залпы двора в отрезке времени (from, to]: [{ at, x, z, h, kind, color, color2, size, seed }]
export function volleys(i, j, from, to, power) {
  const out = [], gap = 1.7 + roll(i, j, 1) * 2.6, first = Math.floor(from / gap), last = Math.floor(to / gap);
  for (let n = first; n <= last; n++) {
    const at = (n + roll(i + n, j, 2) * 0.8) * gap;
    if (at <= from || at > to || roll(i, j + n, 3) > power) continue;
    const c = Math.floor(roll(n, i, 4) * COLORS.length), size = 0.7 + roll(n, j, 5) * 0.75;
    out.push({ at, x: (i + 0.15 + roll(i, j, 6) * 0.7) * YARD + (roll(n, i, 7) - 0.5) * 14, z: (j + 0.15 + roll(j, i, 8) * 0.7) * YARD + (roll(n, j, 9) - 0.5) * 14, h: 75 + size * 55 + roll(n, i + j, 10) * 35,
      kind: ['peony', 'peony', 'willow', 'ring', 'crackle', 'palm', 'double', 'peony'][Math.floor(roll(n + i, n + j, 11) * 8)], color: COLORS[c], color2: COLORS[(c + 1 + Math.floor(roll(n, i, 12) * 6)) % COLORS.length], size, seed: roll(n, i, j) });
  }
  return out;
}

// цифры года точками: 5×7
const DIGITS = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100' };
export function figure(text) {
  const dots = [];
  [...text].forEach((d, k) => [...(DIGITS[d] ?? '')].forEach((v, i) => v === '1' && dots.push([(k - (text.length - 1) / 2) * 6.4 + (i % 5) - 2, 3 - Math.floor(i / 5)])));
  return dots;
}

export function createFireworks(scene, { sparks = 9000 } = {}) {
  const geo = new THREE.BufferGeometry(), data = {};
  for (const [name, n] of [['position', 3], ['speed', 3], ['tint', 3], ['life', 4]]) geo.setAttribute(name, data[name] = new THREE.BufferAttribute(new Float32Array(sparks * n), n).setUsage(THREE.DynamicDrawUsage));
  data.life.array.fill(-1000);
  const uniforms = { time: { value: 0 }, tall: { value: 600 }, day: { value: 0 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // life: когда вспыхнула, сколько горит, торможение, вид (1 — мерцает, 2 — золотой хвост, 3 — ракета летит вверх, 4 — зарево вспышки)
    vertexShader: `attribute vec3 speed, tint; attribute vec4 life; uniform float time, tall, day; varying vec3 vTint;
void main() { float t = time - life.x, k = t / life.y; vec3 p = position; vTint = vec3(0.0); gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (t > 0.0 && k < 1.0) {
    p += speed * (1.0 - exp(-life.z * t)) / life.z; if (life.w < 2.5) p.y -= (life.w > 1.5 ? 2.6 : 3.8) * t * t * 0.5 / (1.0 + 0.35 * t);
    vec4 at = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * at; float far = max(1.0, -at.z);
    float fade = life.w > 1.5 ? pow(1.0 - k, 1.4) : 1.0 - k * k * k;
    if (life.w > 0.5 && life.w < 1.5) fade *= k > 0.35 ? step(0.55, fract(sin(floor(time * 22.0) + position.x + speed.x * 91.7) * 4375.8)) * 2.2 : 0.7;
    vec3 hot = mix(vec3(1.0, 0.95, 0.85), tint, smoothstep(0.0, 0.16, k));
    float px = projectionMatrix[1][1] * tall * 0.5 / far, least = max(2.4, tall * 0.0058);
    if (life.w > 3.5) { vTint = tint * (1.0 - k) * (1.0 - k) * 0.4 * (1.0 - 0.7 * day); gl_PointSize = min(150.0 * px, tall * 0.7); }
    else { float size = max(least, (life.w > 1.5 ? 1.9 : 2.7) * px * (1.0 - 0.45 * k)); vTint = hot * fade * 2.6 * (1.0 - 0.45 * day); gl_PointSize = min(size, tall * 0.05); }
  } }`,
    fragmentShader: `varying vec3 vTint; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float s = 1.0 - r; gl_FragColor = vec4(vTint * (s * s * 0.8 + smoothstep(0.5, 0.1, r) * 0.9), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 12;
  points.visible = false;
  scene.add(points);

  let next = 0, last = null, base = 0, from = sparks, to = 0, till = 0, figured = false;
  const flare = new THREE.Color(0), booms = [], waiting = [];
  const spark = (x, y, z, vx, vy, vz, c, at, life, drag, kind) => {
    const i = next++ % sparks;
    data.position.setXYZ(i, x, y, z);
    data.speed.setXYZ(i, vx, vy, vz);
    data.tint.setXYZ(i, c[0], c[1], c[2]);
    data.life.setXYZW(i, at - base, life, drag, kind);
    till = Math.max(till, at + life);
    from = Math.min(from, i);
    to = Math.max(to, i + 1);
  };
  // ракета с искрящимся следом, потом разрыв
  function launch(v, share) {
    const rise = 1.35;
    for (let q = 0; q < 14 * share; q++) spark(v.x, 2, v.z, 0, (v.h - 2) * 1.6 / (1 - Math.exp(-1.6 * rise)), 0, [1, 0.72, 0.4], v.at - rise + q * 0.02, rise - q * 0.018, 1.6, 3);
    waiting.push(v);
  }
  function burst(v, at, share) {
    const n = Math.round((v.kind === 'willow' ? 130 : v.kind === 'palm' ? 110 : 170) * v.size * share * (v.main ? 1.5 : 1)), pace = 92 * v.size, tail = (v.main ? 2 : 0) + (share > 0.7 ? 3 : share > 0.45 ? 2 : 1);
    spark(v.x, v.h, v.z, 0, 0, 0, v.color, at, 0.55, 1, 4);
    for (let i = 0; i < n; i++) {
      // ровно по шару
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + v.seed * 6.28, j = 0.9 + roll(i, v.seed) * 0.2;
      let [vx, vy, vz] = [Math.cos(a) * r * j, y * j, Math.sin(a) * r * j], c = v.color, life = 2.1 + v.size * 0.7, drag = 1.55, kind = 0, k = pace;
      if (v.kind === 'ring') {
        const q = (i / n) * Math.PI * 2, tip = v.seed * 3;
        [vx, vy, vz] = [Math.cos(q), Math.sin(q) * Math.sin(tip), Math.sin(q) * Math.cos(tip)];
        if (i % 3 === 0) [c, k] = [v.color2, pace * 0.45];
      } else if (v.kind === 'double') [c, k] = i % 2 ? [v.color, pace] : [v.color2, pace * 0.55];
      else if (v.kind === 'crackle') [kind, life] = [1, 3];
      else if (v.kind === 'willow') [c, kind, life, drag, k] = [COLORS[0], 2, 4.6, 1.15, pace * 0.62];
      else if (v.kind === 'palm') {
        const arm = Math.floor(i / 10), q = arm * 0.571 + v.seed * 6, up = 0.25 + roll(arm, v.seed) * 0.7;
        [vx, vy, vz, c, kind, life, k] = [Math.cos(q), up, Math.sin(q), COLORS[0], 2, 3.1, pace * (0.35 + (i % 10) * 0.075)];
      }
      spark(v.x, v.h, v.z, vx * k, vy * k, vz * k, c, at, life * (0.8 + roll(i, 3, v.seed) * 0.3), drag, kind);
      // хвост: те же искры чуть позже и тусклее
      if (kind !== 1) for (let q = 1; q <= tail; q++) spark(v.x, v.h, v.z, vx * k, vy * k, vz * k, c.map((e) => e * 0.62 ** q), at + q * 0.055, life * (0.92 - q * 0.09), drag, kind);
    }
    if (v.kind === 'double' || v.kind === 'peony') spark(v.x, v.h, v.z, 0, 0, 0, [1, 1, 1], at, 0.4, 1, 0);
  }

  return {
    // date — часы Астаны, eye — где камера, share — сколько искр тянет телефон, show — салют по кнопке (0…1)
    update(date, eye, { share = 1, show = 0, tall = 600, day = 0 } = {}) {
      booms.length = 0;
      const left = toNewYear(date), power = Math.max(salute(left), show), t = clock();
      if (last === null || t < last || t - last > 2) last = t;
      if (t < base || (t > till && t - base > 300)) { // отсчёт от недавнего: у больших чисел на видеокарте мало знаков
        base = t;
        till = 0;
        data.life.array.fill(-1000);
        [from, to] = [0, sparks];
      }
      uniforms.time.value = t - base;
      uniforms.tall.value = tall;
      uniforms.day.value = day;
      if (power > 0) {
        const ci = Math.floor(eye.x / YARD), cj = Math.floor(eye.z / YARD), wide = 3;
        for (let i = ci - wide; i <= ci + wide; i++) for (let j = cj - wide; j <= cj + wide; j++) {
          const far = Math.hypot((i + 0.5) * YARD - eye.x, (j + 0.5) * YARD - eye.z);
          if (roll(i, j, 20) > 0.6) continue; // стреляют не из каждого двора
          for (const v of volleys(i, j, last + 1.5, t + 1.5, power * (far < 180 ? 0.55 : 0.8))) {
            launch(v, share);
          }
        }
        // главный салют — впереди, над улицей: его видно и с места водителя
        for (const v of volleys(77, 7, (last + 1.5) * 3.6, (t + 1.5) * 3.6, power)) {
          const r = 170 + roll(v.seed, 1) * 190, a = this.facing + (roll(v.seed, 2) - 0.5) * 0.62;
          launch({ ...v, at: v.at / 3.6, x: eye.x + Math.sin(a) * r, z: eye.z + Math.cos(a) * r, h: eye.y + r * (0.3 + roll(v.seed, 3) * 0.24), main: true }, share);
        }
      }
      // в полночь над дорогой загорается год
      if (left <= 0 && left > -1500 && !figured) this.year(date, eye);
      if (left > 5000) figured = false;
      for (let i = waiting.length - 1; i >= 0; i--) {
        const v = waiting[i];
        if (v.at > t + 0.05) continue;
        waiting.splice(i, 1);
        const far = Math.hypot(v.x - eye.x, v.h - eye.y, v.z - eye.z);
        burst(v, v.at, share * (far > 520 ? 0.55 : 1));
        const light = v.size * 26000 / (far * far + 14000);
        flare.r += v.color[0] * light;
        flare.g += v.color[1] * light;
        flare.b += v.color[2] * light;
        booms.push({ far, x: v.x, z: v.z, size: v.size, crackle: v.kind === 'crackle' || v.kind === 'willow' });
      }
      flare.multiplyScalar(Math.exp(-(t - last) * 3.2));
      last = t;
      points.visible = t < till;
      // на видеокарту уходят только новые искры
      if (to > from) for (const a of Object.values(data)) {
        a.clearUpdateRanges();
        a.addUpdateRange(from * a.itemSize, (to - from) * a.itemSize);
        a.needsUpdate = true;
      }
      [from, to] = [sparks, 0];
      return booms; // что грохнуло: звук придёт позже, со скоростью звука
    },
    year(date, eye, heading = this.facing) {
      figured = true;
      const y = String(newYearOf(date) + (toNewYear(date) > 12 * 3600e3 ? 1 : 0)), t = clock(), fx = Math.sin(heading), fz = Math.cos(heading);
      for (const again of [0, 4.5]) for (const [dx, dy] of figure(y)) for (let q = 0; q < 7; q++) {
        const side = dx * 4.4 + (roll(dx, dy, q) - 0.5) * 1.5;
        spark(eye.x + fx * 250, eye.y + 76, eye.z + fz * 250, (-fz * side) * 1.7, (dy * 4.4 + (roll(dy, dx, q) - 0.5) * 1.5) * 1.7, (fx * side) * 1.7, q % 2 ? [1, 0.8, 0.35] : [1, 0.95, 0.8], t + 0.6 + again, 4.4, 1.7, 2);
      }
    },
    facing: 0,
    flare,
    get busy() { return points.visible; },
    stop() {
      points.visible = false;
      flare.setRGB(0, 0, 0);
      waiting.length = 0;
      last = null;
    },
  };
}

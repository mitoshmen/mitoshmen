// Лобовое стекло от первого лица: капли копятся, дворники их сгоняют. Стекло стоит между стойками салона, размеры сняты с модели лучами.
import * as THREE from 'three';
import { pulse } from './stock.js';

const MID = -0.38, LOW = -0.25, FAR = 0.985, TALL = 1.0, HALF = [0.85, 0.7]; // ось машины, нижний край, до стекла; половина ширины внизу и вверху
const WIPERS = [[0.72, 0.68], [-0.02, 0.6]], REST = 0.05, SWING = 1.75; // где ось щётки, её длина; угол в покое и размах

// трещины от удара: лучи из точки и рваные кольца между ними. q — метры от точки удара
export const CRACK = `float cracks(vec2 q, float seed) {
  float r = length(q), a = (atan(q.y, q.x) / 6.2832 + 0.5) * 13.0 + seed, i = floor(a), f = fract(a);
  float h = fract(sin(i * 91.7 + floor(seed * 10.0)) * 437.5), wide = max(r, 0.015) * 0.483;
  float way = 0.5 + 0.3 * (h - 0.5) + 0.2 * sin(r * 21.0 + h * 40.0) * min(1.0, r * 4.0) * min(1.0, 0.07 / max(r, 0.01));
  float ray = smoothstep(0.0034, 0.0008, abs(f - way) * wide) * smoothstep(0.24 + h * 0.6, 0.12 + h * 0.4, r);
  float net = 0.0;
  for (int k = 1; k < 4; k++) { float at = float(k) * 0.062 * (0.8 + 0.5 * fract(h * float(k) * 7.3)) * (1.0 - 0.12 * cos((f - 0.5) * 3.1)); net = max(net, smoothstep(0.003, 0.0006, abs(r - at)) * step(fract(h * float(k) * 13.7), 0.72)); }
  return max(max(ray, net * 0.8), smoothstep(0.035, 0.012, r) * 0.75);
}`;

export function createGlass() {
  const root = new THREE.Group();
  root.position.set(MID, LOW, FAR);
  root.rotation.x = -Math.PI / 4;
  const uniforms = { crack: { value: new THREE.Vector4() }, much: { value: 0 }, white: { value: 0 }, cycle: { value: 2 }, at: { value: 1e3 }, clock: { value: 0 }, blow: { value: 0 }, skyTone: pulse.skyTone, night: pulse.night };
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-HALF[0], 0, 0, HALF[0], 0, 0, HALF[1], TALL, 0, -HALF[1], TALL, 0], 3)).setIndex([0, 1, 2, 0, 2, 3]);
  const pane = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${CRACK}
varying vec2 p; uniform vec4 crack; uniform float much, white, cycle, at, clock, blow, night; uniform vec3 skyTone;
float hash(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
// сколько секунд назад здесь прошла щётка: туда и обратно за 1,1 с, потом пауза
float since(vec2 pivot, float len) {
  vec2 d = p - pivot; float r = length(d), a = atan(d.y, -d.x);
  if (r < 0.07 || r > len || a < ${REST.toFixed(2)} || a > ${(REST + SWING).toFixed(2)}) return 9.0;
  float s = acos(clamp(1.0 - 2.0 * (a - ${REST.toFixed(2)}) / ${SWING.toFixed(2)}, -1.0, 1.0)) / 3.14159;
  return min(mod(at - s * 0.55, cycle), mod(at - 1.1 + s * 0.55, cycle));
}
vec4 drops(vec2 q, float size, float age, float seed) {
  vec2 i = floor(q / size), f = fract(q / size) - 0.5; float own = hash(i + seed), when = hash(i * 1.7 + seed + 3.0);
  float grown = age > 8.0 ? fract(clock * 0.07 + when) * 1.4 : age * 1.1 - when * 2.4 + 0.25; // капля падает в свой миг и потом растёт
  float r = (0.12 + 0.24 * own) * smoothstep(0.0, 0.12, grown) * step(own, much * 0.95);
  vec2 c = f - (vec2(own, when) - 0.5) * 0.45; c.y *= 0.82;
  float d = length(c); if (r < 0.03 || d > r) return vec4(0.0);
  vec2 n = c / r; float edge = smoothstep(1.0, 0.72, d / r);
  vec3 lens = skyTone * mix(1.0, 0.5, night) * mix(1.15, 0.25, smoothstep(-0.7, 0.6, n.y)) + vec3(1.0, 0.86, 0.66) * night * 0.22 * smoothstep(0.2, -0.7, n.y); // капля переворачивает вид: небо внизу
  lens += smoothstep(0.35, 0.1, length(n - vec2(-0.35, 0.42))) * mix(0.75, 0.35, night);
  return vec4(mix(lens, vec3(0.9, 0.93, 1.0) * mix(0.85, 0.22, night), white), edge * mix(0.62, 0.8, white));
}
void main() {
  float split = crack.z > 0.0 ? cracks(p - crack.xy, crack.w) * smoothstep(0.0, 0.04, p.y) : 0.0;
  if (much < 0.01 && split < 0.01) discard;
  vec2 q = p + vec2(0.0, -blow * clock * 0.02);
  float age = min(since(vec2(${WIPERS[0][0]}, -0.02), ${WIPERS[0][1]}), since(vec2(${WIPERS[1][0]}, -0.02), ${WIPERS[1][1]}));
  vec4 a = drops(q, 0.034, age, 1.0), b = drops(q + 0.013, 0.019, age, 9.0), c = drops(q + 0.03, 0.011, age, 21.0);
  vec4 o = a.a > 0.0 ? a : b.a > 0.0 ? b : c;
  float film = (1.0 - smoothstep(0.0, 0.25, age)) * 0.1; // мокрый след за щёткой
  if (o.a < 0.02) o = vec4(skyTone * mix(0.9, 0.3, night), film * much);
  o.a *= smoothstep(0.0, 0.05, p.y);
  o = mix(o, vec4(vec3(0.82, 0.88, 0.93) * mix(1.0, 0.35, night), 0.85), split);
  if (o.a < 0.01) discard;
  gl_FragColor = o;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  pane.renderOrder = 12;
  root.add(pane);
  const rubber = new THREE.MeshLambertMaterial({ color: 0x0c0d10 });
  const arms = WIPERS.map(([x, len]) => {
    const arm = new THREE.Group();
    arm.position.set(x, -0.02, 0.012);
    arm.add(new THREE.Mesh(new THREE.BoxGeometry(len, 0.009, 0.012).translate(-len / 2 - 0.05, 0, 0), rubber), new THREE.Mesh(new THREE.BoxGeometry(len * 0.55, 0.016, 0.008).translate(-len * 0.275, 0.004, 0.012), rubber));
    root.add(arm);
    return arm;
  });
  let at = 9, wet = 0, heard = true;
  const turn = (a) => arms.forEach((arm) => (arm.rotation.z = -a));
  turn(REST);
  return {
    root,
    // трещина от удара: x — где по ширине, seed — рисунок; без x стекло целое
    split(x, seed = 1) { uniforms.crack.value.set(Math.max(-0.6, Math.min(0.6, x ?? 0)), 0.36, x === null ? 0 : 1, seed); },
    update(dt, t, { rain, snow }, under, speed, night, sweep) {
      const fall = under ? 0 : Math.max(rain, snow * 0.45);
      wet += (fall - wet) * Math.min(1, dt * (fall > wet ? 0.8 : 0.35));
      uniforms.much.value = wet < 0.02 ? 0 : wet;
      uniforms.white.value = snow > 0.02 ? snow / (snow + rain * 1.6) : 0;
      uniforms.clock.value = t % 600;
      uniforms.blow.value = Math.min(1, speed / 20);
      const cycle = (uniforms.cycle.value = wet > 0.75 ? 1.35 : wet > 0.4 ? 2 : 3.6);
      at += dt;
      if (at > cycle && fall > 0.05) at = 0;
      if (at < 0.1 && !heard) sweep();
      heard = at < 0.1;
      uniforms.at.value = at;
      turn(REST + SWING * (at < 1.1 ? 0.5 - 0.5 * Math.cos((at / 0.55) * Math.PI) : 0));
    },
  };
}

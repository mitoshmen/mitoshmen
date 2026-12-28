// Дождь, брызги капель о землю и то, что летит по ветру: лепестки, пух, листья. Всё считает видеокарта, фонари и фары подсвечивают капли.
import * as THREE from 'three';
import { GRADE } from '../grade.js';
import { glow } from '../glow.js';
import { sheen } from './shine.js';

const LIGHT = `uniform vec3 air, nose, eye; uniform vec4 beam, glowBox; uniform sampler2D glowMap; uniform float base;
vec3 lit(vec3 p) {
  vec3 lamp = texture2D(glowMap, (p.xz - glowBox.xy) * glowBox.z).rgb;
  float up = p.y - base;
  vec3 light = air + lamp * max(lamp.r, lamp.b) * glowBox.w * 6.0 * smoothstep(8.4, 7.2, up);
  vec3 ahead = p - nose; float along = dot(ahead.xz, beam.xy), aside = abs(ahead.x * beam.y - ahead.z * beam.x);
  return light + vec3(1.0, 0.97, 0.9) * beam.z * step(0.5, along) * smoothstep(along * 0.42 + 0.7, along * 0.2, aside) * smoothstep(2.6 + along * 0.05, 0.4, abs(ahead.y)) * exp(-along * 0.06);
}`;
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${GRADE}
}`;

export function createRain(scene, most = 5000) {
  const BOX = 44, TALL = 18, FALL = 9.5, n4 = most * 4, at = new Float32Array(n4 * 3), corner = new Float32Array(n4 * 3), index = [];
  for (let i = 0; i < most; i++) {
    const p = [Math.random(), Math.random(), Math.random()], own = Math.random();
    for (let k = 0; k < 4; k++) {
      at.set(p, (i * 4 + k) * 3);
      corner.set([k % 2 ? 1 : -1, k > 1 ? 1 : 0, own], (i * 4 + k) * 3);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  }
  const uniforms = { ...glow, tall: sheen.tall, time: { value: 0 }, much: { value: 0 }, gone: { value: new THREE.Vector2() }, wind: { value: new THREE.Vector2() }, near: { value: 1.5 }, base: { value: 0 }, air: { value: new THREE.Color(1, 1, 1) }, beam: { value: new THREE.Vector4() }, nose: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, screen: { value: new THREE.Vector2(800, 600) } };
  const drops = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('corner', new THREE.BufferAttribute(corner, 3)).setIndex(index), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 corner; uniform float time, much, near; uniform vec2 wind, gone, screen; varying vec4 vTint; ${LIGHT}
void main() {
  float fast = ${FALL} * (0.85 + corner.z * 0.35);
  vec3 p; p.xz = eye.xz + (fract((position.xz * ${BOX}.0 + gone - eye.xz) / ${BOX}.0 + 0.5) - 0.5) * ${BOX}.0;
  p.y = base + fract(position.y - time * fast / ${TALL}.0) * ${TALL}.0;
  vec3 tail = p - vec3(wind.x, -fast, wind.y) * 0.055;
  mat4 all = projectionMatrix * viewMatrix; vec4 a = all * vec4(p, 1.0), b = all * vec4(tail, 1.0), me = corner.y > 0.5 ? b : a;
  vec2 line = normalize((b.xy / max(0.01, b.w) - a.xy / max(0.01, a.w)) * screen + vec2(0.0, 1e-4));
  float far = max(0.05, a.w), wide = max(1.1, 0.0045 * projectionMatrix[1][1] * screen.y / far);
  me.xy += vec2(-line.y, line.x) * corner.x * wide / screen * me.w;
  gl_Position = corner.z < much && a.w > 0.2 && b.w > 0.2 ? me : vec4(2.0, 2.0, 2.0, 1.0);
  vTint = vec4(lit(p), (1.0 - corner.y) * 0.5 * smoothstep(near, near + 1.2, far) * smoothstep(${BOX / 2}.0, ${BOX / 2 - 9}.0, far));
}`,
    fragmentShader: `varying vec4 vTint; void main() { gl_FragColor = vec4(vTint.rgb * vec3(0.78, 0.84, 0.92), vTint.a);${END}`,
  }));
  // венчики там, где капля ударила о землю
  const many = Math.floor(most / 4), seat = new Float32Array(many * 3).map(() => Math.random());
  const hits = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(seat, 3)), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, much, tall; varying vec4 vTint; varying float vAge; ${LIGHT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float t = time * 2.6 + position.y * 9.0, turn = floor(t); vAge = fract(t);
  vec2 spot = vec2(hash(position.xz + turn * 0.17), hash(position.zx + turn * 0.31)) * 26.0;
  vec3 p; p.xz = eye.xz + (fract((spot - eye.xz) / 26.0 + 0.5) - 0.5) * 26.0; p.y = base + 0.05 + 0.05 * vAge;
  vec4 at = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * at; float far = max(0.05, -at.z);
  gl_PointSize = position.y < much ? min(40.0, (0.05 + 0.1 * vAge) * projectionMatrix[1][1] * tall * 0.5 / far) : 0.0;
  if (position.y >= much) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vTint = vec4(lit(p), (1.0 - vAge) * 0.5 * smoothstep(13.0, 7.0, far) * smoothstep(1.0, 2.0, far));
}`,
    fragmentShader: `varying vec4 vTint; varying float vAge; void main() { vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, 3.4); float r = length(q), a = smoothstep(0.35, 0.1, abs(r - 0.65)) * vTint.a; if (a < 0.02) discard; gl_FragColor = vec4(vTint.rgb, a);${END}`,
  }));
  for (const o of [drops, hits]) {
    Object.assign(o, { frustumCulled: false, renderOrder: 11, visible: false });
    scene.add(o);
  }
  return {
    uniforms,
    count(n) {
      drops.geometry.setDrawRange(0, Math.min(most, n) * 6);
      hits.geometry.setDrawRange(0, Math.min(many, Math.floor(n / 4)));
    },
    update(dt, eye, base, { rain, wind }, under, inside, screen) {
      drops.visible = hits.visible = rain > 0.02 && !under;
      if (!drops.visible) return;
      uniforms.time.value = (uniforms.time.value + dt) % 3600;
      uniforms.much.value = rain;
      uniforms.wind.value.set(1 + wind * 4.5, 0.4 + wind * 1.6);
      uniforms.gone.value.addScaledVector(uniforms.wind.value, dt);
      uniforms.near.value = inside ? 2.4 : 0.5;
      uniforms.base.value = base;
      uniforms.eye.value.copy(eye);
      uniforms.screen.value.copy(screen);
    },
  };
}

// лепестки весной, тополиный пух летом, листья осенью: цвет, размер, скорость падения, сколько из тысячи, круглое или листом
const FLIGHT = {
  winter: null,
  spring: { a: [1, 0.66, 0.74], b: [1, 0.9, 0.92], size: 0.05, fall: 0.55, much: 0.45, leaf: 1 },
  summer: { a: [1, 1, 0.97], b: [0.92, 0.92, 0.88], size: 0.045, fall: 0.16, much: 0.3, leaf: 0 },
  autumn: { a: [0.95, 0.5, 0.06], b: [0.62, 0.16, 0.04], size: 0.12, fall: 0.95, much: 0.6, leaf: 1 },
};
export function createFlight(scene, most = 700) {
  const BOX = 40, TALL = 12, uniforms = { ...glow, tall: sheen.tall, time: { value: 0 }, much: { value: 0 }, fall: { value: 1 }, size: { value: 0.1 }, leaf: { value: 1 }, tintA: { value: new THREE.Color() }, tintB: { value: new THREE.Color() }, gone: { value: new THREE.Vector2() }, base: { value: 0 }, air: { value: new THREE.Color(1, 1, 1) }, beam: { value: new THREE.Vector4() }, nose: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } };
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(most * 3).map(() => Math.random()), 3)), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, much, fall, size, tall; uniform vec2 gone; uniform vec3 tintA, tintB; varying vec4 vTint; varying vec2 vTurn; ${LIGHT}
void main() {
  float own = fract(position.x * 71.3 + position.z * 37.9), a = time * (1.1 + own) + own * 50.0;
  vec2 way = position.xz * ${BOX}.0 + gone * (0.7 + own * 0.6) + vec2(sin(a), cos(a * 0.8)) * 0.7;
  vec3 p; p.xz = eye.xz + (fract((way - eye.xz) / ${BOX}.0 + 0.5) - 0.5) * ${BOX}.0;
  p.y = base + 0.05 + fract(position.y - time * fall * (0.7 + own * 0.6) / ${TALL}.0) * ${TALL}.0;
  vec4 at = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * at; float far = max(0.05, -at.z);
  gl_PointSize = clamp(size * (0.7 + own * 0.6) * projectionMatrix[1][1] * tall * 0.5 / far, 1.5, tall * 0.04);
  if (own >= much) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vTurn = vec2(a * 1.3, 0.35 + 0.65 * abs(sin(a * 1.7)));
  vTint = vec4(mix(tintA, tintB, fract(own * 7.0)) * lit(p), smoothstep(1.5, 2.6, far) * smoothstep(${BOX / 2}.0, ${BOX / 2 - 8}.0, far));
}`,
    fragmentShader: `uniform float leaf; varying vec4 vTint; varying vec2 vTurn;
void main() { vec2 q = (gl_PointCoord - 0.5) * 2.0; float c = cos(vTurn.x), s = sin(vTurn.x); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  float shape = leaf > 0.5 ? abs(q.y) / (vTurn.y * 0.55 * (1.0 - q.x * q.x) + 0.001) : length(q), a = leaf > 0.5 ? step(shape, 1.0) : smoothstep(1.0, 0.1, shape) * 0.8;
  if (a * vTint.a < 0.02) discard; gl_FragColor = vec4(vTint.rgb * (leaf > 0.5 ? 0.75 + 0.25 * step(0.0, q.y) : 1.0), a * vTint.a);${END}`,
  }));
  Object.assign(points, { frustumCulled: false, renderOrder: 11, visible: false });
  scene.add(points);
  let kind = null;
  return {
    uniforms,
    dress(season) {
      kind = FLIGHT[season];
      if (!kind) return;
      uniforms.tintA.value.setRGB(...kind.a);
      uniforms.tintB.value.setRGB(...kind.b);
      uniforms.fall.value = kind.fall;
      uniforms.size.value = kind.size;
      uniforms.leaf.value = kind.leaf;
    },
    update(dt, eye, base, { rain, cover, wind }, under, share) {
      const much = kind ? kind.much * (1 - rain * 0.8) * (1 - cover) * share : 0;
      points.visible = much > 0.01 && !under;
      if (!points.visible) return;
      uniforms.much.value = much;
      uniforms.time.value = (uniforms.time.value + dt) % 3600;
      uniforms.gone.value.x += dt * (0.4 + wind * 3.5);
      uniforms.gone.value.y += dt * (0.15 + wind * 1.2);
      uniforms.base.value = base;
      uniforms.eye.value.copy(eye);
    },
  };
}

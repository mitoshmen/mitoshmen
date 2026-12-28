// Ночное сияние: головы фонарей, конусы света под ними, красные огни на высотках. И сколько окон горит в этот час.
import * as THREE from 'three';
import { GRADE } from '../grade.js';
import { TONES, glow } from '../glow.js';

// доля квартир, где горит свет, по часам: утром встают, днём почти темно, вечером все дома, ночью спят
const HOURS = [0.3, 0.17, 0.09, 0.06, 0.05, 0.08, 0.22, 0.42, 0.32, 0.17, 0.12, 0.1, 0.1, 0.1, 0.11, 0.13, 0.2, 0.46, 0.64, 0.74, 0.78, 0.74, 0.61, 0.45];
export function awakeAt(hour, eve = false) {
  const a = Math.floor(hour) % 24, k = hour - Math.floor(hour), v = HOURS[a] + (HOURS[(a + 1) % 24] - HOURS[a]) * k;
  return eve ? Math.max(v, 0.86) : v; // в новогоднюю ночь не спит почти никто
}

export const sheen = { tall: { value: 600 }, power: { value: 0 }, time: { value: 0 }, haze: { value: 1 } };
const LIGHTS = [...TONES, '#ff2a18']; // последний — красный огонь на крыше, мигает
export const RED = LIGHTS.length - 1;
const shades = LIGHTS.map((v) => new THREE.Color(v));

// сияние вокруг ламп: вблизи мягкое пятно с ярким ядром, вдали — точка, которая не пропадает
export function haloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: sheen, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 lamp; uniform float tall, power, time; varying vec3 vTone; varying float vCore;
void main() { vec4 at = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * at; float far = max(1.0, -at.z);
  float size = lamp.w * projectionMatrix[1][1] * tall * 0.5 / far; vCore = smoothstep(10.0, 60.0, size);
  float blink = lamp.w < 2.0 ? step(0.45, fract(time * 0.6 + position.x * 0.13)) : 1.0;
  vTone = lamp.rgb * power * blink * exp(-far * 0.0016) * min(1.0, size / 5.0 + 0.25);
  gl_PointSize = clamp(size, 3.0, tall * 0.5); gl_Position.z -= 0.0006 * gl_Position.w; }`,
    fragmentShader: `varying vec3 vTone; varying float vCore;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float soft = 1.0 - r;
  float light = soft * soft * soft * mix(1.3, 0.42, vCore) + smoothstep(mix(0.9, 0.16, vCore), 0.0, r) * 1.6;
  gl_FragColor = vec4(vTone * light, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
// heads: [x, y, z, какой свет]
export function halos(heads, material) {
  const pos = new Float32Array(heads.length * 3), lamp = new Float32Array(heads.length * 4);
  heads.forEach(([x, y, z, tone], i) => {
    const c = shades[tone];
    pos.set([x, y, z], i * 3);
    lamp.set([c.r, c.g, c.b, tone === RED ? 1.6 : tone === 6 ? 2.6 : 5], i * 4);
  });
  const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('lamp', new THREE.BufferAttribute(lamp, 4)), material);
  dots.renderOrder = 10; // после неба: сияние видно и на его фоне
  return dots;
}

// конус света в морозном воздухе
export const beamShape = new THREE.CylinderGeometry(0.22, 4.4, 7.6, 14, 1, true).translate(0, -3.8, 0);
export function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: sheen, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vDeep, vEdge, vFar; varying vec3 vTone;
void main() { vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vDeep = -position.y / 7.6; vFar = -at.z;
  vEdge = abs(dot(normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal), normalize(-at.xyz)));
#ifdef USE_INSTANCING_COLOR
  vTone = instanceColor;
#else
  vTone = vec3(1.0);
#endif
  gl_Position = projectionMatrix * at; }`,
    fragmentShader: `uniform float power, haze; varying float vDeep, vEdge, vFar; varying vec3 vTone;
void main() { float light = pow(vEdge, 2.2) * pow(1.0 - vDeep, 1.35) * 0.16 * smoothstep(3.0, 11.0, vFar) * exp(-vFar * 0.007);
  gl_FragColor = vec4(vTone * light * power * haze, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
const place = new THREE.Matrix4();
export function beams(heads, material) {
  const list = heads.filter((h) => h[3] < 2), mesh = new THREE.InstancedMesh(beamShape, material, list.length);
  list.forEach(([x, y, z, tone], i) => {
    mesh.setMatrixAt(i, place.makeTranslation(x, y - 0.1, z));
    mesh.setColorAt(i, shades[tone]);
  });
  mesh.computeBoundingSphere();
  mesh.renderOrder = 10;
  return mesh;
}

// Снегопад целиком на видеокарте. Каждая снежинка сама смотрит на карту света и в луч фар: под фонарём золотая, в фарах белая, в темноте почти не видна
export function createFlakes(scene, most = 16000) {
  const BOX = 56, TALL = 20, at = new Float32Array(most * 3), own = new Float32Array(most);
  for (let i = 0; i < most; i++) {
    at.set([Math.random(), Math.random(), Math.random()], i * 3);
    own[i] = Math.random();
  }
  const uniforms = { ...glow, box: { value: BOX }, rage: { value: 0 }, tall: sheen.tall, time: { value: 0 }, wind: { value: new THREE.Vector2() }, base: { value: 0 }, air: { value: new THREE.Color(1, 1, 1) }, beam: { value: new THREE.Vector4() }, nose: { value: new THREE.Vector3() }, share: { value: 1 }, eye: { value: new THREE.Vector3() } };
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('own', new THREE.BufferAttribute(own, 1)), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float own; uniform float tall, time, base, share, box, rage; uniform vec2 wind; uniform vec3 air, nose, eye; uniform vec4 beam, glowBox; uniform sampler2D glowMap; varying vec4 vTint;
void main() {
  float slow = 0.75 + own * 0.7;
  vec2 way = position.xz * box + wind * slow + vec2(sin(time * (0.9 + own) + own * 40.0), cos(time * (0.7 + own * 0.8) + own * 70.0)) * 0.45;
  vec3 p; p.xz = eye.xz + (fract((way - eye.xz) / box + 0.5) - 0.5) * box;
  p.y = base + fract(position.y - time * slow * 1.5 / ${TALL}.0) * ${TALL}.0;
  vec4 at = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * at; float far = max(0.05, -at.z);
  vec3 lamp = texture2D(glowMap, (p.xz - glowBox.xy) * glowBox.z).rgb;
  float up = p.y - base;
  vec3 light = air + lamp * max(lamp.r, lamp.b) * glowBox.w * 7.0 * smoothstep(8.4, 7.2, up) * (0.55 + 0.08 * up); // под колпаком светло, выше темно
  vec3 ahead = p - nose; float along = dot(ahead.xz, beam.xy), aside = abs(ahead.x * beam.y - ahead.z * beam.x);
  light += vec3(1.0, 0.97, 0.9) * beam.z * step(0.5, along) * smoothstep(along * 0.42 + 0.7, along * 0.2, aside) * smoothstep(2.6 + along * 0.05, 0.4, abs(ahead.y)) * exp(-along * 0.06) * 1.5;
  float size = (0.05 + own * 0.07) * (1.0 + rage * 0.45) * projectionMatrix[1][1] * tall * 0.5 / far, thin = min(1.0, size / 2.0);
  gl_PointSize = own < share ? clamp(size, 2.0, tall * 0.03) : 0.0;
  if (own >= share) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vTint = vec4(light, min(1.0, 0.25 + max(light.r, light.b)) * thin * smoothstep(0.4, 1.6, far) * smoothstep(box * 0.5, box * 0.36, far) * 0.95);
}`,
    fragmentShader: `varying vec4 vTint;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.25, r) * vTint.a; if (a < 0.01) discard; gl_FragColor = vec4(vTint.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${GRADE}
}`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 11;
  scene.add(points);
  return {
    points, uniforms,
    count(n) { points.geometry.setDrawRange(0, Math.min(most, n)); },
    // gust — порывы 0…1: снег то гуще, то реже; much — сила снегопада
    update(dt, eye, base, gust, under, much = 1) {
      points.visible = !under && much > 0.02 && points.geometry.drawRange.count > 0;
      uniforms.time.value += dt;
      // метель: снег ближе и гуще, летит почти вбок
      const rage = uniforms.rage.value = Math.max(0, Math.min(1, (much - 0.7) / 0.25)), box = uniforms.box.value = rage > 0.5 ? 32 : BOX;
      uniforms.wind.value.x = (uniforms.wind.value.x + dt * (0.5 + gust * 2.6 + rage * 6)) % (box * 400);
      uniforms.wind.value.y = (uniforms.wind.value.y + dt * (0.2 + gust * 0.9 + rage * 2)) % (box * 400);
      uniforms.base.value = base;
      uniforms.share.value = Math.max(0.35 + 0.65 * gust, rage) * Math.min(1, much * 1.25);
      uniforms.eye.value.copy(eye);
    },
  };
}

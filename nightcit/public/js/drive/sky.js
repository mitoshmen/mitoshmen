// Небо над Алматы: облака, солнце, звёзды — и настоящий рельеф гор на юге
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { prop } from '../props.js';
import { GRADE } from '../grade.js';
import { light } from './streets.js';

const DAY = { top: 0x3f7cc4, low: 0xd3dbe2 }, DUSK = { top: 0x3b4a86, low: 0xf0a878 }, NIGHT = { top: 0x0b1020, low: 0x393a48 }; // зимой ночное небо над городом рыжее: облака подсвечены снизу
const c = (hex) => new THREE.Color(hex);

// купол неба: облака, солнце, звёзды. Им же накрыты горы (js/tau)
export function createDome() {
  const uniforms = { top: { value: c(DAY.top) }, low: { value: c(DAY.low) }, sun: { value: new THREE.Vector3(0.5, 0.45, 0.4).normalize() }, day: { value: 1 }, time: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 dir; uniform vec3 top, low, sun; uniform float day, time;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 11.0; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(dir); float h = max(d.y, 0.0);
  vec3 col = mix(low, top, pow(h, 0.55));
  float s = max(dot(d, sun), 0.0);
  col += vec3(1.0, 0.85, 0.6) * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.18) * day;
  float clouds = smoothstep(0.42, 0.85, fbm(d.xz / (h + 0.16) * 1.1 + time * 0.004)) * smoothstep(0.0, 0.18, h);
  col = mix(col, mix(low * mix(0.62, 1.25, day), vec3(1.0), 0.35 * day), clouds * mix(0.8, 0.65, day));
  col += vec3(0.17, 0.115, 0.075) * (1.0 - day) * exp(-h * 6.0) * 0.45; // зарево у горизонта
  vec2 cell = floor(d.xz / (d.y + 0.35) * 130.0);
  col += step(0.9965, hash(cell)) * (1.0 - clouds) * (1.0 - day) * smoothstep(0.15, 0.5, h) * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${GRADE}
}` }));
  dome.renderOrder = 9; // небо рисуем последним: облака считаются только там, где их видно
  dome.frustumCulled = false;
  return { dome, uniforms };
}
// цвета неба: day 0…1
export function tones(day, top = c(0), low = c(0)) {
  const dusk = Math.max(0, 1 - Math.abs(day - 0.5) * 2);
  top.copy(c(NIGHT.top)).lerp(c(DAY.top), day).lerp(c(DUSK.top), dusk * 0.6);
  low.copy(c(NIGHT.low)).lerp(c(DAY.low), day).lerp(c(DUSK.low), dusk * 0.7);
  return { top, low, dusk };
}

export function createSky(scene, renderer) {
  const { dome, uniforms } = createDome();
  scene.add(dome);

  // горы в треть настоящего размера и втрое ближе: на вид то же самое, а видеокарте легче
  const range = new THREE.Group();
  prop(range, 'mountain', 0, -40, 1500, Math.PI);
  // в файле снег и скалы — два куска с зубчатой границей: сшиваем их и красим плавно, по высоте и крутизне
  const pieces = [];
  range.updateMatrixWorld(true);
  range.traverse((o) => {
    if (!o.isMesh) return;
    const geo = new THREE.BufferGeometry(), from = o.geometry.attributes.position, flat = new Float32Array(from.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < from.count; i++) v.fromBufferAttribute(from, i).applyMatrix4(o.matrixWorld).toArray(flat, i * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(flat, 3));
    geo.setIndex(o.geometry.index.clone());
    pieces.push(geo);
  });
  range.clear();
  const slopes = mergeVertices(mergeGeometries(pieces), 2);
  slopes.computeVertexNormals();
  if (slopes.attributes.normal.array.reduce((sum, v, i) => sum + (i % 3 === 1 ? v : 0), 0) < 0) { // лицом вверх
    slopes.index.array.reverse();
    slopes.computeVertexNormals();
  }
  const cover = new THREE.MeshLambertMaterial({ color: 0xffffff, fog: false });
  const haze = { value: new THREE.Color() }; // у подножия горы тают в городской дымке
  cover.onBeforeCompile = (s) => {
    s.uniforms.haze = haze;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSlope; varying float vSteep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlope = position; vSteep = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSlope; varying float vSteep; uniform vec3 haze;
float bump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ // ельник внизу, выше снег, на крутых гранях проступает скала
  float n = bump(vSlope.xz / 95.0) * 0.55 + bump(vSlope.xz / 31.0) * 0.3 + bump(vSlope.xz / 11.0) * 0.15;
  float high = vSlope.y + (n - 0.5) * 150.0, snow = smoothstep(165.0, 235.0, high) * smoothstep(0.42, 0.62, vSteep + (n - 0.5) * 0.35);
  vec3 wood = mix(vec3(0.075, 0.105, 0.115), vec3(0.2, 0.24, 0.29), smoothstep(40.0, 230.0, high));
  diffuseColor.rgb *= mix(wood, vec3(0.84, 0.9, 1.0), snow);
}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(haze, outgoingLight, 0.12 + 0.88 * smoothstep(-10.0, 170.0, vSlope.y));\n#include <opaque_fragment>');
  };
  const ridge = new THREE.Mesh(slopes, cover), rock = [{ material: cover, own: cover.color.clone() }];
  ridge.renderOrder = 8;
  range.add(ridge);
  scene.add(range);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa2b4, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, sun, sun.target);
  const SPAN = 58; // метров вокруг машины, где тени настоящие
  Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 10, far: 420 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  let texel = 0.1;
  scene.fog = new THREE.Fog(0xffffff, 100, 400);

  // отражения на кузове и стёклах: то же небо и тёмный асфальт снизу
  const mirror = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const copy = new THREE.Mesh(dome.geometry, dome.material);
  const asphalt = new THREE.Mesh(new THREE.CircleGeometry(5000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  asphalt.position.y = -160;
  // дома на горизонте: без них краска отражает пустое небо и выглядит пластмассовой
  const skyline = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    uniforms: { wall: { value: c(0) }, day: uniforms.day },
    vertexShader: `varying vec2 at; varying float own, tint; void main() {
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  at = uv * vec2(floor(size.x / 3.4), floor(size.y / 3.0)); own = instanceMatrix[3].x + instanceMatrix[3].z * 3.0 + normal.x * 7.0; tint = instanceColor.r;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    // окна: ночью часть светится, днём тёмные стёкла — на борту машины видны дома, а не пустота
    fragmentShader: `varying vec2 at; varying float own, tint; uniform vec3 wall; uniform float day; void main() {
  vec2 f = fract(at), i = floor(at); float pane = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.8), dice = fract(sin(dot(i + own, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 lamp = mix(vec3(1.0, 0.62, 0.28), vec3(0.95, 0.9, 0.8), step(0.8, fract(dice * 7.0)));
  gl_FragColor = vec4(wall * tint * (1.0 - 0.6 * pane) + lamp * pane * step(0.5, dice) * (1.0 - day) * 6.0, 1.0); }`,
  }), 46);
  const block = new THREE.Object3D(), tone = new THREE.Color();
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + Math.sin(i * 7.1) * 0.05, r = 120 + ((i * 53) % 90), h = 16 + ((i * 37) % 11) * 6;
    block.position.set(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r);
    block.scale.set(14 + (i % 4) * 5, h, 14 + (i % 3) * 6);
    block.rotation.y = -a;
    block.updateMatrix();
    skyline.setMatrixAt(i, block.matrix);
    skyline.setColorAt(i, tone.setScalar(0.45 + ((i * 29) % 13) / 13));
  }
  // рядом с машиной дорога, за ней снег: на борту появляется светлая полоса, как на настоящем лаке
  const road = new THREE.Mesh(new THREE.CircleGeometry(13, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  const verge = new THREE.Mesh(new THREE.RingGeometry(13, 150, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  road.position.y = verge.position.y = -1.3;
  // вереница фонарей вдоль улицы: ночью они бегут бликами по крыше и капоту
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial(), 14);
  for (let i = 0; i < 14; i++) lamps.setMatrixAt(i, block.matrix.makeTranslation(i % 2 ? 10 : -10, 7, (Math.floor(i / 2) - 3) * 24 + (i % 2) * 12));
  mirror.add(copy, asphalt, skyline, road, verge, lamps);
  scene.environmentIntensity = 0.85;
  let reflected = -1, env = null;

  const top = c(0), low = c(0);
  return {
    // 0 — без теней, иначе сторона карты теней в точках
    shadows(size) {
      sun.castShadow = size > 0;
      if (!size || sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      texel = (SPAN * 2) / size;
    },
    // day: 0 ночь … 1 день; hour — чтобы солнце шло с востока на запад
    set(day, hour, see) {
      const { dusk } = tones(day, top, low);
      uniforms.top.value.copy(top);
      uniforms.low.value.copy(low);
      uniforms.day.value = day;
      const a = ((hour - 6) / 12) * Math.PI;
      uniforms.sun.value.set(Math.cos(a), 0.18 + Math.max(0, Math.sin(a)) * 0.55, 0.55).normalize();
      sun.position.copy(uniforms.sun.value).multiplyScalar(100);
      light.sun.value.copy(uniforms.sun.value);
      sun.color.copy(c(0x8ea6e8)).lerp(c(0xffe3bd), day).lerp(c(0xffa05c), dusk * 0.7);
      sun.intensity = 0.35 + day * 3.1;
      hemi.color.copy(top).lerp(c(0xf6e6d8).lerp(c(0xffffff), day), 0.45 + day * 0.35);
      hemi.groundColor.copy(low).multiplyScalar(0.62);
      hemi.intensity = 1.4 - day * 0.28;
      scene.fog.color.copy(low);
      haze.value.copy(low);
      scene.fog.near = see * 200 * 0.3;
      scene.fog.far = see * 200 + 40;
      if (Math.abs(day - reflected) > 0.04) {
        reflected = day;
        asphalt.material.color.copy(low).multiplyScalar(0.3);
        road.material.color.copy(low).multiplyScalar(0.13);
        verge.material.color.copy(low).multiplyScalar(0.35 + day * 0.75);
        skyline.material.uniforms.wall.value.copy(low).multiplyScalar(0.34 + (1 - day) * 0.5);
        lamps.material.color.setRGB(26, 19, 12).multiplyScalar(1 - day);
        const old = env;
        env = pmrem.fromScene(mirror, 0, 1, 6000);
        scene.environment = env.texture;
        old?.dispose();
      }
      light.sky.value.copy(low).lerp(top, 0.35);
      for (const { material, own } of rock) {
        material.color.copy(own).lerp(low, 0.35);
        material.emissive?.copy(low).multiplyScalar(0.28);
        if (material.emissive) material.emissiveIntensity = 1;
      }
    },
    follow(x, z, t) {
      dome.position.set(x, 0, z);
      range.position.set(x, 0, z);
      // шаг в целое число точек карты теней: иначе края теней дрожат на ходу
      sun.target.position.set(Math.round(x / texel) * texel, 0, Math.round(z / texel) * texel);
      sun.position.copy(uniforms.sun.value).multiplyScalar(200).add(sun.target.position);
      uniforms.time.value = t;
    },
  };
}

// Небо над Алматы: облака, солнце, звёзды — и настоящий рельеф гор на юге
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { prop } from '../props.js';
import { GRADE } from '../grade.js';
import { light } from './streets.js';
import { AIR, air } from './season.js';
import { lacquer } from './lacquer.js';
import { shades } from './trees.js';
import { town } from './towns.js';

const DAY = { top: 0x3f7cc4, low: 0xd3dbe2 }, DUSK = { top: 0x3b4a86, low: 0xf0a878 }, NIGHT = { top: 0x0b1020, low: 0x393a48 }; // зимой ночное небо над городом рыжее: облака подсвечены снизу
const c = (hex) => new THREE.Color(hex);

// купол неба: облака, солнце, звёзды. Им же накрыты горы (js/tau)
export function createDome() {
  const uniforms = { top: { value: c(DAY.top) }, low: { value: c(DAY.low) }, sun: { value: new THREE.Vector3(0.5, 0.45, 0.4).normalize() }, day: { value: 1 }, time: { value: 0 }, veil: { value: 0.3 }, flash: { value: 0 }, bow: { value: 0 }, fine: { value: 1 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 dir; uniform vec3 top, low, sun; uniform float day, time, veil, flash, bow, fine;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 11.0; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(dir); float h = max(d.y, 0.0), s = max(dot(d, sun), 0.0), dusk = max(0.0, 1.0 - abs(day - 0.5) * 2.0);
  // воздух: у горизонта белёсый, в зените глубокий; к солнцу теплее, напротив него холоднее
  vec3 col = mix(low, top, pow(h, 0.55));
  col = mix(col, top * 0.72, smoothstep(0.35, 1.0, h) * 0.55 * day);
  float aim = clamp(dot(d.xz, normalize(sun.xz + 1e-4)) / max(1e-3, length(d.xz)) * 0.5 + 0.5, 0.0, 1.0), clear = 1.0 - smoothstep(0.55, 1.0, veil);
  col += (vec3(1.0, 0.42, 0.12) * pow(aim, 5.0) * exp(-h * 7.0) * 0.75 + vec3(0.55, 0.2, 0.32) * (1.0 - aim) * exp(-abs(h - 0.12) * 14.0) * 0.16) * dusk * clear; // заря и розовый пояс напротив
  col += vec3(1.0, 0.86, 0.66) * (pow(s, 6.0) * 0.1 + pow(s, 48.0) * 0.26 + pow(s, 420.0) * 0.9 + pow(s, 3000.0) * 2.5) * day * clear;
  col += vec3(1.0, 0.9, 0.72) * smoothstep(0.9997, 0.99985, s) * 9.0 * day * clear;
  vec2 lie = d.xz / (h + 0.16);
  float drift = time * (0.004 + 0.006 * veil), puffs = fbm(lie * 1.1 + drift) + (fine > 0.5 ? (fbm(lie * 4.3 + drift * 1.6) - 0.47) * 0.42 : 0.0), over = smoothstep(0.45, 1.0, veil), rim0 = smoothstep(0.0, 0.18, h);
  float clouds = max(smoothstep(0.56 - 0.42 * veil, 0.78 - 0.34 * veil, puffs), over) * rim0, lit = 0.6, wisps = 0.0;
  if (fine > 0.5) {
    // сторона облака к солнцу светлая, другая в тени; выше — тонкие перистые
    vec2 off = normalize(sun.xz + 1e-4) * 0.14;
    lit = clamp(0.52 + (puffs - fbm((lie + off) * 1.1 + drift) - (fbm((lie + off * 0.5) * 4.3 + drift * 1.6) - 0.47) * 0.42) * 3.4 - 0.35 * smoothstep(0.55, 0.95, puffs), 0.0, 1.0);
    vec2 veins = vec2(dot(lie, vec2(0.8, 0.6)) * 0.55, dot(lie, vec2(-0.6, 0.8)) * 2.6) + drift * 0.5;
    veins.y += noise(veins * 1.7) * 0.8;
    wisps = smoothstep(0.42, 0.85, fbm(veins)) * 0.22 * rim0 * (1.0 - over) * (1.0 - clouds);
  }
  vec3 bright = mix(low * 1.05, vec3(1.0), 0.72) * mix(0.16, 1.12, day), shade0 = mix(low, top, 0.35) * mix(0.42, 0.82, day);
  bright = mix(bright, vec3(1.0, 0.62, 0.38) * 1.05, dusk * 0.7 * (0.35 + 0.65 * aim));
  vec3 fleece = mix(mix(shade0, bright, lit), low * mix(0.55, 0.62 + 0.7 * puffs, day), over);
  fleece += vec3(1.0, 0.85, 0.62) * pow(s, 10.0) * (1.0 - clouds * 0.75) * 0.7 * day * (1.0 - over); // против солнца край облака горит
  col = mix(col, bright, wisps * mix(0.5, 1.0, day));
  col = mix(col, fleece, clouds * mix(mix(0.8, 0.82, day), 0.96, over));
  col += vec3(0.75, 0.8, 1.0) * flash * (0.25 + 1.3 * puffs * clouds);
  float ring = acos(clamp(dot(d, normalize(vec3(-sun.x, -sun.y, -sun.z))), -1.0, 1.0)) - 0.733; // радуга напротив солнца, 42°
  vec3 hue = clamp(vec3(1.0 - abs(ring - 0.022) * 62.0, 1.0 - abs(ring) * 62.0, 1.0 - abs(ring + 0.022) * 62.0), 0.0, 1.0);
  col += hue * bow * 0.3 * smoothstep(0.0, 0.08, h);
  float dark = 1.0 - day;
  if (dark > 0.01) {
    col += vec3(0.17, 0.115, 0.075) * dark * exp(-h * 6.0) * 0.45; // зарево у горизонта
    vec2 net = d.xz / (d.y + 0.35) * 130.0, cell = floor(net);
    float who = hash(cell), spark = smoothstep(0.5, 0.05, length(fract(net) - 0.5)) * step(0.9955, who) * (0.35 + 0.65 * hash(cell + 7.0)) * (0.8 + 0.2 * sin(time * 40.0 * (0.5 + who) + who * 900.0));
    float open = (1.0 - clouds) * dark * dark;
    col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), step(0.7, hash(cell + 3.0))) * spark * open * smoothstep(0.08, 0.4, h) * 1.1;
    // луна: светлый диск с морями и мягкое сияние
    float moon = smoothstep(0.99984, 0.99989, s);
    vec3 sea = d * 210.0;
    col = mix(col, vec3(0.92, 0.9, 0.82) * (0.72 + 0.5 * noise(sea.xy + sea.z)), moon * dark * (1.0 - 0.85 * clouds));
    col += vec3(0.5, 0.56, 0.72) * (pow(s, 900.0) * 0.32 + pow(s, 40.0) * 0.07) * dark * (1.0 - 0.6 * over);
  }
  // небо отражается во всём городе: одна испорченная точка сделала бы его чёрным
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(12.0)), 1.0);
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
  const haze = { value: new THREE.Color() }, veiled = { value: 0 }; // у подножия горы тают в городской дымке
  cover.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { haze, veiled });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSlope; varying float vSteep;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlope = position; vSteep = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSlope; varying float vSteep; uniform vec3 haze, uWoodA, uWoodB; uniform float veiled, uLine; ${AIR}
float bump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ // ельник внизу, выше снег, на крутых гранях проступает скала
  float n = bump(vSlope.xz / 95.0) * 0.55 + bump(vSlope.xz / 31.0) * 0.3 + bump(vSlope.xz / 11.0) * 0.15;
  float high = vSlope.y + (n - 0.5) * 150.0, snow = smoothstep(165.0 + uLine, 235.0 + uLine, high) * smoothstep(0.42, 0.62, vSteep + (n - 0.5) * 0.35);
  vec3 wood = mix(uWoodA, uWoodB, smoothstep(40.0, 230.0 + uLine * 0.5, high));
  diffuseColor.rgb *= mix(wood, vec3(0.84, 0.9, 1.0), snow);
}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(haze, outgoingLight, (0.3 + 0.7 * smoothstep(-20.0, 120.0, vSlope.y)) * (1.0 - veiled));\n#include <opaque_fragment>');
  };
  const ridge = new THREE.Mesh(slopes, cover), rock = [{ material: cover, own: cover.color.clone() }];
  ridge.renderOrder = 8;
  range.add(ridge);
  range.scale.y = town.tall; // в степи гор нет, у Шымкента они ниже
  if (town.tall) scene.add(range);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa2b4, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, sun, sun.target);
  const SPAN = 58; // метров вокруг машины, где тени настоящие
  Object.assign(sun.shadow.camera, { left: -SPAN, right: SPAN, top: SPAN, bottom: -SPAN, near: 10, far: 420 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 2.4; // край тени мягкий
  let texel = 0.1, treed = true;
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
  let reflected = '', env = null;
  const grey = c(0), snowy = c(0), green = c(0);

  const top = c(0), low = c(0), view = { sun: uniforms.sun.value, beams: 0, tone: c(0), dark: c(0), light: c(0), wet: 0, rain: 0, day: 1 };
  return {
    view,
    // 0 — без теней, иначе сторона карты теней в точках
    shadows(size, fine, trees) {
      treed = trees;
      uniforms.fine.value = fine ? 1 : 0;
      shades.from.value = size ? SPAN : 0;
      sun.castShadow = size > 0;
      if (!size || sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      texel = (SPAN * 2) / size;
    },
    // day: 0 ночь … 1 день; hour — чтобы солнце шло с востока на запад
    // sky — состояние погоды (weather.js)
    high: 0, // на сколько метров дальше видно с высоты
    set(day, hour, see, { cloud, fog, rain, snow, soak, cover }, flash = 0) {
      const { dusk: glowing } = tones(day, top, low), dull = Math.max(0, (cloud - 0.45) / 0.55), dusk = glowing * (1 - dull * 0.8);
      // пасмурно: небо серое и темнее; без снега ночью внизу не так светло
      grey.setRGB(0.42, 0.46, 0.52).multiplyScalar((0.05 + 0.95 * day) * (1 - 0.3 * rain));
      if (cover < 1) low.multiplyScalar(1 - (1 - cover) * (1 - day) * 0.3);
      low.lerp(grey, dull * (0.25 + 0.45 * day));
      top.lerp(grey, dull * 0.8).lerp(low, Math.min(1, fog * 1.1));
      uniforms.veil.value = cloud;
      uniforms.flash.value = flash;
      uniforms.bow.value = Math.max(0, Math.min(1, soak * 2 - 0.4)) * Math.max(0, 1 - rain * 8) * Math.max(0, 1 - cloud * 1.6) * Math.max(0, day * 2 - 1);
      veiled.value = Math.min(0.98, fog * 1.15 + rain * 0.35 + snow * 0.35);
      uniforms.top.value.copy(top);
      uniforms.low.value.copy(low);
      uniforms.day.value = day;
      const a = ((hour - 6) / 12) * Math.PI;
      uniforms.sun.value.set(Math.cos(a), 0.18 + (Math.sin(a) > 0 ? Math.sin(a) : -Math.sin(a) * (1 - day)) * 0.55, 0.55).normalize();
      sun.position.copy(uniforms.sun.value).multiplyScalar(100);
      light.sun.value.copy(uniforms.sun.value);
      sun.color.copy(c(0x8ea6e8)).lerp(c(0xffe3bd), day).lerp(c(0xffa05c), dusk * 0.7);
      sun.intensity = (0.35 + day * 3.1) * (1 - dull * 0.88) * (1 - fog * 0.5);
      // куда и насколько ложатся тени деревьев и что делает объектив (lens.js)
      const { x, y, z } = uniforms.sun.value, open = (1 - dull) * (1 - Math.min(1, fog * 1.3)), stretch = Math.min(2.4, Math.hypot(x, z) / Math.max(0.05, y));
      shades.way.value.set(-x, -z).normalize().multiplyScalar(stretch);
      shades.power.value = !treed ? 0 : open * (0.6 * day + 0.2 * (1 - day)) * (1 - 0.7 * snow);
      view.beams = day * (1 - dull * 0.95) * (0.62 + 0.3 * dusk + 0.5 * Math.min(1, fog)) * (1 - rain);
      view.tone.setRGB(1, 0.86, 0.62).lerp(c(0xff9a50), dusk * 0.6);
      view.wet = Math.min(1, soak * 1.6) * (1 - cover);
      view.rain = rain;
      view.day = day;
      const night = 1 - day, blend = (a, b, c, d) => a.map((v, i) => (v * day * (1 - dusk) + b[i] * dusk + c[i] * night * (1 - dusk)) * (1 - dull * 0.5) + d[i] * dull * day);
      view.dark.fromArray(blend([-0.014, 0, 0.03], [-0.01, -0.006, 0.055], [-0.012, 0.004, 0.045], [-0.01, 0.004, 0.02]));
      view.light.fromArray(blend([0.028, 0.014, -0.018], [0.07, 0.022, -0.045], [0.045, 0.018, -0.03], [-0.006, 0, 0.008]));
      hemi.color.copy(top).lerp(c(0xf6e6d8).lerp(c(0xffffff), day), 0.45 + day * 0.35);
      hemi.groundColor.copy(low).multiplyScalar(0.62);
      hemi.intensity = (1.4 - day * 0.28) * (1 + dull * day * 0.35);
      scene.fog.color.copy(low).lerp(top, 0.1 + 0.16 * dusk);
      haze.value.copy(scene.fog.color);
      scene.fog.far = (see * 200 + 40 + this.high) * (1 - 0.78 * Math.min(1, fog * 1.05));
      scene.fog.near = scene.fog.far * 0.42 * (1 - 0.92 * Math.min(1, fog * 1.2));
      const key = [day * 25, dull * 5, cover * 4, fog * 3].map(Math.round).join();
      if (key !== reflected) {
        reflected = key;
        asphalt.material.color.copy(low).multiplyScalar(0.3);
        road.material.color.copy(low).multiplyScalar(0.13);
        snowy.copy(low).multiplyScalar(0.35 + day * 0.75);
        verge.material.color.copy(green.copy(air.uGrassA.value).lerp(air.uGrassB.value, 0.5).multiplyScalar(0.12 + day * 1.3)).lerp(snowy, cover);
        skyline.material.uniforms.wall.value.copy(low).multiplyScalar(0.34 + (1 - day) * 0.5);
        lamps.material.color.setRGB(26, 19, 12).multiplyScalar(1 - day);
        const old = env;
        env = pmrem.fromScene(mirror, 0, 1, 6000);
        scene.environment = env.texture;
        old?.dispose();
      }
      light.sky.value.copy(low).lerp(top, 0.35);
      lacquer.light(low, day, cover);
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

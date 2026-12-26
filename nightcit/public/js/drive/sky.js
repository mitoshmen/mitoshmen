// Небо над Алматы: облака, солнце, звёзды — и настоящий рельеф гор на юге
import * as THREE from 'three';
import { prop } from '../props.js';
import { light } from './streets.js';

const DAY = { top: 0x4f8fd6, low: 0xc9dcee }, DUSK = { top: 0x3b4a86, low: 0xf0a878 }, NIGHT = { top: 0x050818, low: 0x34355a };
const c = (hex) => new THREE.Color(hex);

export function createSky(scene, renderer) {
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
  col = mix(col, mix(low * 1.25, vec3(1.0), 0.35 * day), clouds * 0.65);
  vec2 cell = floor(d.xz / (d.y + 0.35) * 130.0);
  col += step(0.9965, hash(cell)) * (1.0 - clouds) * (1.0 - day) * smoothstep(0.05, 0.3, h) * 0.8;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  scene.add(dome);

  // горы в треть настоящего размера и втрое ближе: на вид то же самое, а видеокарте легче
  const range = new THREE.Group();
  prop(range, 'mountain', 0, -40, 1500, Math.PI);
  const rock = [];
  range.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Object.assign(o.material.clone(), { fog: false, envMapIntensity: 0 });
    rock.push({ material: o.material, own: o.material.color.clone() });
    o.renderOrder = -1;
  });
  scene.add(range);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9aa2b4, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, 100, 400);

  // отражения на кузове и стёклах: то же небо и тёмный асфальт снизу
  const mirror = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const copy = new THREE.Mesh(dome.geometry, dome.material);
  const asphalt = new THREE.Mesh(new THREE.CircleGeometry(5000, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  asphalt.position.y = -160;
  mirror.add(copy, asphalt);
  scene.environmentIntensity = 0.75;
  let reflected = -1, env = null;

  const top = c(0), low = c(0);
  return {
    // day: 0 ночь … 1 день; hour — чтобы солнце шло с востока на запад
    set(day, hour, see) {
      const dusk = Math.max(0, 1 - Math.abs(day - 0.5) * 2);
      top.copy(c(NIGHT.top)).lerp(c(DAY.top), day).lerp(c(DUSK.top), dusk * 0.6);
      low.copy(c(NIGHT.low)).lerp(c(DAY.low), day).lerp(c(DUSK.low), dusk * 0.7);
      uniforms.top.value.copy(top);
      uniforms.low.value.copy(low);
      uniforms.day.value = day;
      const a = ((hour - 6) / 12) * Math.PI;
      uniforms.sun.value.set(Math.cos(a), 0.18 + Math.max(0, Math.sin(a)) * 0.55, 0.55).normalize();
      sun.position.copy(uniforms.sun.value).multiplyScalar(100);
      sun.color.copy(c(0x8ea6e8)).lerp(c(0xfff0d8), day).lerp(c(0xffa05c), dusk * 0.7);
      sun.intensity = 0.35 + day * 2.1;
      hemi.color.copy(top).lerp(c(0xffffff), 0.45 + day * 0.35);
      hemi.groundColor.copy(low).multiplyScalar(0.75);
      hemi.intensity = 1.4 + day * 0.4;
      scene.fog.color.copy(low);
      scene.fog.near = see * 200 * 0.3;
      scene.fog.far = see * 200 + 40;
      if (Math.abs(day - reflected) > 0.04) {
        reflected = day;
        asphalt.material.color.copy(low).multiplyScalar(0.3);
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
      sun.target.position.set(x, 0, z);
      sun.position.copy(uniforms.sun.value).multiplyScalar(100).add(sun.target.position);
      uniforms.time.value = t;
    },
  };
}

// Свет ночного города. Все лампы вокруг машины рисуются на одну маленькую картинку-карту, и каждый материал берёт из неё свет в своей точке:
// снег, стены, деревья, люди и машины освещены фонарями по-настоящему, а стоит это одно чтение текстуры на точку.
import * as THREE from 'three';

export const SPAN = 640; // метров накрывает карта
export const TONES = ['#ffe3bd', '#ffa354', '#fff0d6', '#ffb566', '#ff4fa3', '#4f7dff', '#ffe9c9']; // 0 светодиод, 1 натриевый, 2 витрина, 3 подъезд, 4 неон, 5 синий, 6 парк
const HIGH = 7.85; // высота фонарей

// общие значения для всех материалов: копия — это тот же самый объект, поэтому меняем один раз для всех
const same = (o) => Object.assign(o, { clone: () => o });
const box = same(new THREE.Vector4(0, 0, 1 / SPAN, 0)), flash = same(new THREE.Color(0)), map = same(new THREE.Texture());
Object.assign(map, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace });
export const glow = { glowMap: { value: map }, glowBox: { value: box }, glowFlash: { value: flash } };

// Снег пропускает свет внутрь: край тени на нём мягкий и голубой, против солнца сугроб светится, под фонарём тоже. Сколько снега в точке, говорит сам материал: snowMass, а snowGlint — блёстки
const SNOW = `
if (snowMass > 0.01) {
  vec3 toEye9 = normalize(vViewPosition);
#if NUM_DIR_LIGHTS > 0
  vec3 toSun9 = directionalLights[0].direction, sunTone9 = directionalLights[0].color * RECIPROCAL_PI;
  float face9 = dot(normalize(normal), toSun9), seep9 = max(0.0, (face9 + 0.5) / 1.5) - max(0.0, face9), behind9 = pow(max(0.0, dot(toEye9, -normalize(toSun9 + normalize(normal) * 0.35))), 3.0);
  reflectedLight.indirectDiffuse += material.diffuseColor * sunTone9 * snowMass * (seep9 * vec3(0.5, 0.72, 1.0) * 0.8 + behind9 * vec3(1.0, 0.9, 0.78) * 0.45);
  totalEmissiveRadiance += sunTone9 * snowGlint * min(1.0, reflectedLight.directDiffuse.g * 2.5) * 3.0;
#endif
}
`;
const FRAGMENT = `${SNOW}
if (glowBox.w > 0.0) {
  vec2 glowAt = (vGlow.xz - glowBox.xy) * glowBox.z;
  vec3 lampFall = texture2D(glowMap, glowAt).rgb, upward = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float facing = dot(normalize(normal), upward), drop = vGlow.y < 0.0 ? smoothstep(-2.0, -0.4, vGlow.y) : exp(-max(0.0, vGlow.y - 4.5) * 0.2);
  reflectedLight.indirectDiffuse += material.diffuseColor * lampFall * max(lampFall.r, lampFall.b) * (glowBox.w * 3.0 * drop * (0.6 + 0.4 * facing));
  if (snowMass > 0.01) { // свет фонаря расходится внутри снега, на нём вспыхивают крупинки
    reflectedLight.indirectDiffuse += material.diffuseColor * lampFall * sqrt(max(lampFall.r, lampFall.b)) * (glowBox.w * 0.7 * drop * snowMass);
    totalEmissiveRadiance += lampFall * snowGlint * glowBox.w * 1.6 * drop;
  }
  reflectedLight.indirectDiffuse += material.diffuseColor * glowFlash * (0.65 + 0.35 * facing);
#if defined(PHONG) || defined(STANDARD)
  // лампы отражаются в мокром асфальте и в лаке кузова: луч доходит до высоты фонарей и смотрит, есть ли там лампа
  #ifdef PHONG
    float gloss = specularStrength;
    vec3 out3 = vec3(0.0, 1.0, 0.0);
  #else
    float gloss = roughnessFactor < 0.4 ? 1.6 : 0.0;
    vec3 out3 = inverseTransformDirection(normalize(normal), viewMatrix);
  #endif
  if (gloss > 0.15) {
    vec3 toward = normalize(vGlow - cameraPosition), back3 = reflect(toward, out3);
    if (back3.y > 0.03) {
      float reach = min((${HIGH.toFixed(2)} - vGlow.y) / back3.y, 60.0), edge = pow(1.0 - max(0.0, dot(-toward, out3)), 4.0);
      vec3 a = texture2D(glowMap, glowAt + back3.xz * reach * glowBox.z).rgb;
      #ifdef PHONG
        // асфальт шершавый: отражение рассыпается на блёстки и тянется к нам полосой
        vec2 gi = floor(vGlow.xz * 13.0), gf = fract(vGlow.xz * 13.0); gf *= gf * (3.0 - 2.0 * gf);
        vec4 gr = fract(sin(vec4(dot(gi, vec2(12.9898, 78.233))) + vec4(0.0, 12.9898, 78.233, 91.2228)) * 43758.5453);
        float grit = mix(mix(gr.x, gr.y, gf.x), mix(gr.z, gr.w, gf.x), gf.y);
        vec3 b = texture2D(glowMap, glowAt + back3.xz * reach * (0.5 + 0.9 * grit) * glowBox.z).rgb;
        float la = max(a.r, a.b), lb = max(b.r, b.b);
        a = (a * la * la + b * lb * lb * (0.5 + grit)) * 1.5;
      #else
        float la = max(a.r, a.b) * 1.75;
        a *= la * la * la * la * 1.75;
      #endif
      reflectedLight.directSpecular += a * gloss * glowBox.w * (0.03 + 0.55 * edge);
    }
  }
#endif
}
#include <aomap_fragment>`;

for (const name of ['lambert', 'phong', 'standard', 'physical']) {
  const lib = THREE.ShaderLib[name];
  Object.assign(lib.uniforms, glow);
  lib.vertexShader = lib.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
    .replace('#include <fog_vertex>', `#include <fog_vertex>
vec4 glowSpot = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
glowSpot = instanceMatrix * glowSpot;
#endif
vGlow = (modelMatrix * glowSpot).xyz;`);
  lib.fragmentShader = lib.fragmentShader.replace('#include <common>', '#include <common>\nfloat snowMass = 0.0, snowGlint = 0.0; varying vec3 vGlow; uniform sampler2D glowMap; uniform vec4 glowBox; uniform vec3 glowFlash;')
    .replace('#include <aomap_fragment>', FRAGMENT);
}

// карта: lights — [x, z, радиус, какой свет, сила]
export function createGlow(size = 512) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = canvas.getContext('2d');
  map.image = canvas;
  const spots = TONES.map((color) => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), q = c.getContext('2d'), grad = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, `${color}${Math.round(255 * (1 - (i / 10) ** 1.5) ** 1.6).toString(16).padStart(2, '0')}`);
    q.fillStyle = grad;
    q.fillRect(0, 0, 64, 64);
    return c;
  });
  const k = size / SPAN;
  let cx = Infinity, cz = 0, version = -1;
  return {
    canvas,
    // перерисовать, если уехали или рядом построился новый квартал
    update(x, z, lights, stamp) {
      if (Math.hypot(x - cx, z - cz) < 45 && stamp === version) return false;
      [cx, cz, version] = [Math.round(x * k) / k, Math.round(z * k) / k, stamp];
      const x0 = cx - SPAN / 2, z0 = cz - SPAN / 2;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = '#000';
      g.fillRect(0, 0, size, size);
      g.globalCompositeOperation = 'lighter';
      for (const [lx, lz, r, tone = 0, power = 1] of lights()) {
        const u = (lx - x0) * k, v = (lz - z0) * k, w = r * k;
        // к краю карты свет сходит на нет, чтобы не появлялся рывком
        const rim = Math.min(u, v, size - u, size - v) / k;
        if (rim < 20) continue;
        g.globalAlpha = Math.min(1, 0.56 * power * Math.min(1, (rim - 20) / 50));
        g.drawImage(spots[tone], u - w, v - w, w * 2, w * 2);
      }
      map.needsUpdate = true;
      box.set(x0, z0, 1 / SPAN, box.w);
      return true;
    },
    power(v) { box.w = v; },
    flash(color) { flash.copy(color); },
    off() {
      box.w = 0;
      flash.setRGB(0, 0, 0);
    },
  };
}

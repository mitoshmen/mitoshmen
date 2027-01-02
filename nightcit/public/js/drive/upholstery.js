// Обивка салона: зерно пластика и кожи, плетение ткани, тень внизу и под панелью. Рисунок ложится по трём осям, развёртка не нужна.
import * as THREE from 'three';

const SIDE = 256;
// карта: r, g — наклон поверхности, b — высота (в ямках темнее)
export function sheet(height) {
  const h = new Float32Array(SIDE * SIDE), data = new Uint8Array(SIDE * SIDE * 4), at = (x, y) => h[((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)];
  height(h);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const i = (y * SIDE + x) * 4;
    data[i] = 128 + Math.max(-127, Math.min(127, (at(x - 1, y) - at(x + 1, y)) * 220));
    data[i + 1] = 128 + Math.max(-127, Math.min(127, (at(x, y - 1) - at(x, y + 1)) * 220));
    data[i + 2] = Math.max(0, Math.min(255, at(x, y) * 255));
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, SIDE, SIDE);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}
// кожа и мягкий пластик: ячейки неправильной формы с бороздками между ними
export function grain(cells, seed) {
  return (h) => {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), size = SIDE / cells, px = [], py = [];
    for (let i = 0; i < cells * cells; i++) px.push((i % cells + 0.15 + rnd() * 0.7) * size), py.push((Math.floor(i / cells) + 0.15 + rnd() * 0.7) * size);
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
      let a = 1e9, b = 1e9;
      const cx = Math.floor(x / size), cy = Math.floor(y / size);
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const k = ((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells);
        const dx = Math.abs(x - px[k]), dy = Math.abs(y - py[k]), d = Math.hypot(Math.min(dx, SIDE - dx), Math.min(dy, SIDE - dy));
        if (d < a) b = a, a = d;
        else if (d < b) b = d;
      }
      h[y * SIDE + x] = Math.min(1, (b - a) / size * 2.4) ** 0.6;
    }
  };
}
export const weave = (h) => {
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const u = x / 8, v = y / 8, over = (Math.floor(u) + Math.floor(v)) % 2;
    h[y * SIDE + x] = 0.35 + 0.65 * Math.abs(Math.sin((over ? u : v) * Math.PI)) * (0.7 + 0.3 * Math.abs(Math.sin((over ? v : u) * Math.PI)));
  }
};
// вид отделки: рисунок, метров на плитку, глубина, шероховатость
const KINDS = {
  soft: { draw: grain(26, 7), size: 0.075, deep: 0.55, rough: 0.72 },
  skin: { draw: grain(20, 31), size: 0.1, deep: 0.5, rough: 0.5 },
  cloth: { draw: weave, size: 0.09, deep: 0.4, rough: 0.95 },
};
const OF = { rest_seat: 'skin', rest_door: 'soft', rest_lining: 'cloth', cab_soft: 'soft', dash_soft: 'soft', dash_low: 'soft', own_top: 'soft', own_low: 'soft', own_face: 'soft', cab_skin: 'skin', leather: 'skin', seat: 'skin', lining: 'cloth', lining_beige: 'cloth', lining_black: 'cloth', sleeve: 'cloth', cuff: 'cloth', denim: 'cloth' };
const sheets = {};
export const dayInside = { value: 1 }; // ночью салон темнее, чтобы светились приборы

/** Материал салона: свой слабый свет берёт цвет и тени из вершин, поэтому углы остаются тёмными. */
export function upholster(m, name, { person = false } = {}) {
  const kind = OF[name], k = KINDS[kind];
  if (k && !person) m.roughness = k.rough;
  m.emissive?.set(0);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.dayInside = dayInside;
    if (k) shader.uniforms.grain = { value: (sheets[kind] ??= sheet(k.draw)) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCab, vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCab = position; vWay = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCab, vWay; uniform float dayInside;${k ? '\nuniform highp mat3 normalMatrix; uniform sampler2D grain;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 way = normalize(vWay);
        ${k ? `vec3 side = abs(way);
        bool isX = side.x > side.y && side.x > side.z, isY = !isX && side.y > side.z;
        vec2 spot = (isX ? vCab.zy : isY ? vCab.xz : vCab.xy) / ${k.size.toFixed(3)};
        vec3 weft = texture2D(grain, spot).rgb;
        diffuseColor.rgb *= 0.84 + 0.24 * weft.b;` : ''}
        ${person ? '' : 'diffuseColor.rgb *= mix(0.74, 1.06, smoothstep(-0.8, 0.8, way.y)) * mix(0.42, 1.0, smoothstep(-1.05, -0.4, vCab.y));'}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * (0.34 * dayInside);');
    if (k) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 dent = (weft.rg * 2.0 - 1.0) * ${k.deep.toFixed(2)};
        vec3 push = isX ? vec3(0.0, dent.y, dent.x) : isY ? vec3(dent.x, 0.0, dent.y) : vec3(dent, 0.0);
        normal = normalize(normal + normalMatrix * push * (gl_FrontFacing ? 1.0 : -1.0));`);
  };
  m.customProgramCacheKey = () => `cab:${kind}:${person}`;
  return m;
}

// Отделка квартиры: плетение ткани, кожа, волокна дерева, свет из окна и блики на полу. Всё считается на месте, развёртка не нужна.
import * as THREE from 'three';
import { grain, sheet, weave } from '../drive/upholstery.js';
import { ROOM } from './rules.js';
import { SCALE } from './plan.js';

const SIDE = 256;
// волокна вдоль: полосы разной ширины, чуть волнистые, с редкими тёмными порами
const fibre = (h) => {
  let s = 77;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rows = [16, 64, 128].map((n) => Array.from({ length: n }, rnd)), at = (row, v) => {
    const f = (((v % 1) + 1) % 1) * row.length, i = Math.floor(f), t = f - i;
    return row[i] * (1 - t) + row[(i + 1) % row.length] * t;
  };
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    const v = y / SIDE + 0.02 * Math.sin((x / SIDE) * Math.PI * 2) + 0.007 * Math.sin((x / SIDE) * Math.PI * 6 + 1);
    h[y * SIDE + x] = 0.42 * at(rows[0], v) + 0.33 * at(rows[1], v + 0.3) + 0.25 * at(rows[2], v);
  }
};
// рисунок, метров на плитку (вдоль, поперёк), рельеф, насколько темнеет, ворс на просвет
const KINDS = {
  cloth: { draw: weave, size: [0.13, 0.13], deep: 0.5, dark: 0.26, fuzz: 0.3 },
  skin: { draw: grain(20, 31), size: [0.17, 0.17], deep: 0.45, dark: 0.18, fuzz: 0 },
  wood: { draw: fibre, size: [1.5, 0.34], deep: 0.12, dark: 0.55, fuzz: 0 },
  floor: {}, wall: {}, lid: {}, plain: {},
};
const OF = [
  [/^(linen|grey|grey_dark|sand|navy|green|mustard|curtain|snow|fluff|felt_\w+|basket)$/, 'cloth'], [/^leather/, 'skin'], [/^(oak|oak_dark|walnut)$/, 'wood'],
  [/^floor$/, 'floor'], [/^wall$/, 'wall'], [/^ceiling$/, 'lid'],
];
export const kindOf = (name) => OF.find(([test]) => test.test(name))?.[1] ?? 'plain';
// в модели дерево рыжее, а ткани кричат: здесь всё спокойнее, белое не слепит
export const TONES = {
  oak: 0xb08c64, oak_dark: 0x6b4e38, walnut: 0x513a2b, mustard: 0xb8924e, navy: 0x3a4a63, green: 0x41584c, terracotta: 0xa0644c, clay: 0xa87058, leather: 0x6a4431, leather_dark: 0x46291b,
  gloss_white: 0xd9d9d6, marble: 0xd6d4d0, white: 0xdeddda,
};

// окна по классам жилья (x0, x1, низ, верх) — как в build_flat.py; глухая ли стена спальни; блеск пола
const WINDOWS = [
  [[-5, -3, 0.84, 2.26], [-1.75, -0.35, 0.84, 2.26], [0.75, 2.75, 0.84, 2.26], [2.78, 3.6, 0.03, 2.26]],
  [[-5.75, 5.75, 0.3, 2.75]], [[-5.7, -2.45, 0.1, 2.8], [-2.05, 5.7, 0.1, 2.8]], [[-5.75, 5.75, 0.05, 2.9]],
  [[-5.1, -3.1, 0.55, 2.5], [-1.7, 0.1, 0.55, 2.5], [0.9, 4.7, 0.06, 2.5]], [[-5.4, -2.5, 0.3, 4], [-1.9, 5.4, 0.3, 4]],
];
const SOLID = [1, 0, 0, 1, 0, 1];
const lit = {
  day: { value: 1 }, glow: { value: 1 }, solid: { value: 0 }, gloss: { value: 0.4 },
  panes: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
};
export function openings(cls, ground) {
  lit.solid.value = SOLID[cls];
  lit.gloss.value = [0.5, 0.42, 0.22, 1][ground]; // ламинат, дуб, бетон, мрамор
  lit.panes.value.forEach((v, i) => v.set(...(WINDOWS[cls][i] ?? [0, 0, 0, 0])));
}
export function shine(day, glow) {
  lit.day.value = day;
  lit.glow.value = glow;
}

const sheets = {};
export function surface(m, name) {
  const kind = kindOf(name), k = KINDS[kind], tex = !!k.draw, wood = kind === 'wood';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uDay: lit.day, uGlow: lit.glow, uSolid: lit.solid, uGloss: lit.gloss, uPanes: lit.panes });
    if (tex) shader.uniforms.uGrain = { value: (sheets[kind] ??= sheet(k.draw)) };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvRoom = ((modelMatrix * vec4(transformed, 1.0)).xyz - vec3(${ROOM.x.toFixed(1)}, 0.0, ${ROOM.z.toFixed(1)})) / ${SCALE.toFixed(2)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRoom; uniform float uDay, uGlow, uSolid, uGloss; uniform vec4 uPanes[4];${tex ? '\nuniform sampler2D uGrain;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 way = normalize(cross(dFdx(vRoom), dFdy(vRoom)));
        ${tex ? `vec3 side = abs(way);
        bool isX = side.x > side.y && side.x > side.z, isY = !isX && side.y > side.z;
        vec2 spot = ${wood ? 'isX ? vRoom.yz : isY ? vRoom.xz : vRoom.yx' : 'isX ? vRoom.zy : isY ? vRoom.xz : vRoom.xy'};
        ${wood ? 'spot.y += floor(spot.y / 0.16) * 0.37; spot.x += floor(spot.y / 0.16) * 0.61;' : ''}
        vec3 weft = texture2D(uGrain, spot / vec2(${k.size.map((v) => v.toFixed(3))})).rgb;
        diffuseColor.rgb *= ${(1 - k.dark * 0.55).toFixed(3)} + ${k.dark.toFixed(3)} * weft.b;` : ''}
        ${kind === 'floor' || kind === 'wood' ? 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.74);' : ''}
        ${kind === 'lid' ? '' : 'diffuseColor.rgb *= mix(0.84, 1.0, smoothstep(0.0, 0.9, vRoom.y) + step(vRoom.y, 0.03));'}`);
    if (tex) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 dent = (weft.rg * 2.0 - 1.0) * ${k.deep.toFixed(2)};
        vec3 push = isX ? vec3(0.0, dent.y, dent.x) : isY ? vec3(dent.x, 0.0, dent.y) : vec3(dent, 0.0);
        normal = normalize(normal + (viewMatrix * vec4(push, 0.0)).xyz);`);
    // окно светит внутрь: ближе к нему и лицом к нему светлее; потолок не пересвечен лампой
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        ${kind === 'lid' ? 'reflectedLight.directDiffuse = diffuseColor.rgb * (1.0 - exp(-0.9 * dot(reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.05)), vec3(0.333)))) * vec3(0.66, 0.6, 0.52) + diffuseColor.rgb * vec3(0.07, 0.06, 0.05) * uGlow;' : ''}
        // общий свет города сиреневый: в комнате он почти белый, вечером тёплый
        float all = dot(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02)), vec3(0.333));
        reflectedLight.indirectDiffuse = diffuseColor.rgb * all * mix(vec3(1.08, 0.98, 0.88), vec3(1.0, 0.995, 0.98), uDay);
        vec3 inRoom = inverseTransformDirection(normal, viewMatrix);
        float near = 1.0 - smoothstep(-4.2, 3.4, vRoom.z);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.86, 0.95, 1.08) * (uDay * near * near * (0.16 + 0.3 * max(0.0, -inRoom.z)));
        ${k.fuzz ? `float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (edge * edge * ${k.fuzz.toFixed(2)} * (0.4 + 0.6 * max(uDay, uGlow)));` : ''}`);
    if (kind === 'floor') shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 eye = (cameraPosition - vec3(${ROOM.x.toFixed(1)}, 0.0, ${ROOM.z.toFixed(1)})) / ${SCALE.toFixed(2)};
        vec3 ray = normalize(vRoom - eye); ray.y = abs(ray.y);
        float skim = pow(1.0 - ray.y, 3.0), mirror = 0.0;
        if (ray.z < -0.02) {
          float go = (-4.25 - vRoom.z) / ray.z, soft = 0.06 + go * 0.05;
          vec2 hit = vRoom.xy + ray.xy * go;
          for (int i = 0; i < 4; i++) { vec4 w = uPanes[i]; if (w.y > w.x) mirror += smoothstep(w.x - soft, w.x + soft, hit.x) * (1.0 - smoothstep(w.y - soft, w.y + soft, hit.x)) * smoothstep(w.z - soft, w.z + soft, hit.y) * (1.0 - smoothstep(w.w - soft * 2.0, w.w + soft * 2.0, hit.y)); }
          // стена спальни закрывает чужое окно
          if ((vRoom.x + 2.2) * (hit.x + 2.2) < 0.0) { float z = vRoom.z + ray.z * (-2.2 - vRoom.x) / ray.x; mirror *= 1.0 - uSolid * smoothstep(0.4, 0.6, -z); }
        }
        outgoingLight += vec3(0.82, 0.92, 1.0) * (min(mirror, 1.0) * uGloss * (0.05 + 0.75 * skim) * (0.06 + 0.94 * uDay));
        vec3 lamps = vec3(0.0);
        vec3 a = vec3(2.6, 1.95, -1.9) - vRoom, b = vec3(2.4, 1.95, 1.5) - vRoom, c = vec3(-3.9, 1.95, -1.5) - vRoom;
        lamps.x = exp(-7.0 * dot(cross(a, ray), cross(a, ray))); lamps.y = exp(-7.0 * dot(cross(b, ray), cross(b, ray))); lamps.z = exp(-7.0 * dot(cross(c, ray), cross(c, ray)));
        outgoingLight += vec3(1.0, 0.82, 0.6) * (dot(lamps, vec3(1.0)) * uGlow * uGloss * (0.05 + 0.5 * skim));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `flat:${kind}`;
  return m;
}

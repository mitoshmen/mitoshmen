// Дома Алматы: стены по настоящему контуру с фасадами из Blender, рельеф с тенями, крыши, балконы, дворы.
import * as THREE from 'three';
import { L, dice, styleOf } from './style.js';
import { TILE } from './city.js';
import { PARKED } from './stock.js';
import { garden, doorOn, frontOf } from './plots.js';
import { air } from './season.js';

export const light = { night: { value: 0 }, sky: { value: new THREE.Color(0x9fc4ee) }, sun: { value: new THREE.Vector3(0.4, 0.6, 0.6) }, day: { value: 1 }, awake: { value: 0.6 }, festive: { value: 0 }, clock: { value: 0 } }; // общие для всех материалов
const COATS = [0xe9ecf2, 0x15161c, 0x8b929e, 0x5e141a, 0x1a2f55, 0xc9c2b2, 0x2f4d42, 0x5a6470]; // краска машин во дворах
const PANELS = [0x8a7264, 0x70828e, 0xc2bcae, 0x87927f, 0xd4d0c8, 0x74563f]; // цвет балконов: краска выгорела
const RENEWED = 0x8c6656;
const METAL = [[0.36, 0.13, 0.1], [0.13, 0.27, 0.2], [0.2, 0.25, 0.33], [0.4, 0.22, 0.13]]; // крашеное железо крыш
const TIN = [[0.3, 0.085, 0.055], [0.09, 0.17, 0.105], [0.19, 0.11, 0.07], [0.1, 0.15, 0.22], [0.3, 0.31, 0.32]], TAR = [[0.15, 0.145, 0.14], [0.2, 0.19, 0.18], [0.24, 0.23, 0.215], [0.17, 0.155, 0.14]]; // летом: железо скатов и битум плоских крыш
const LAYERS = 24, TOP = 3.4; // высота нижнего этажа

const image = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

// лист 4×6 фасадов превращается в слои одной текстуры; прозрачность хранит, где стекло, отдельные слои — насколько что выступает
export async function facadeTexture(small) {
  const [color, mask, deep] = await Promise.all(['facades', 'facades_mask', 'facades_deep'].map((n) => image(`img/almaty/${n}${small ? '_s' : ''}.jpg`)));
  const size = color.width / 4, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(size * size * 4 * LAYERS), relief = new Uint8Array(size * size * LAYERS);
  const read = (img, i) => {
    // переворачиваем: у текстуры низ — первая строка
    g.setTransform(1, 0, 0, -1, 0, size);
    g.drawImage(img, (i % 4) * size, Math.floor(i / 4) * size, size, size, 0, 0, size, size);
    return g.getImageData(0, 0, size, size).data;
  };
  for (let i = 0; i < LAYERS; i++) {
    const base = i * size * size;
    data.set(read(color, i), base * 4);
    const m = read(mask, i);
    for (let k = 0; k < m.length; k += 4) data[base * 4 + k + 3] = m[k];
    const d = read(deep, i);
    for (let k = 0; k < size * size; k++) relief[base + k] = d[k * 4];
  }
  const make = (from, format) => Object.assign(new THREE.DataArrayTexture(from, size, size, LAYERS), { format, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: format === THREE.RedFormat ? 1 : 4, needsUpdate: true });
  return { color: Object.assign(make(data, THREE.RGBAFormat), { anisotropy: 8 }), relief: make(relief, THREE.RedFormat) };
}

export function facadeMaterial(facade, relief) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.customProgramCacheKey = () => `facade-${relief}`;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { facade: { value: facade.color }, relief: { value: facade.relief }, night: light.night, skyTone: light.sky, sunWay: light.sun, awakeNow: light.awake, festive: light.festive, clock: light.clock, uCover: air.uCover });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 wall; varying vec4 vWall; varying vec3 vSpot; varying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall; vSpot = (modelMatrix * vec4(position, 1.0)).xyz; vOut = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray facade; uniform highp sampler2DArray relief; uniform float night, awakeNow, festive, clock, uCover; uniform vec3 skyTone, sunWay;
varying vec4 vWall; varying vec3 vSpot; varying vec3 vOut;
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
float layer = floor(vWall.z + 0.5);
vec4 tex = texture(facade, vec3(vWall.xy, layer));
diffuseColor.rgb *= pow(tex.rgb, vec3(2.2));
// у каждого дома своя погода: потёки, выцветшие места, грязь у земли
float along = dot(vSpot.xz, vec2(-vOut.z, vOut.x));
diffuseColor.rgb *= 0.86 + 0.2 * soft(vec2(along * 0.35, vSpot.y * 0.06) + vWall.w * 40.0);
diffuseColor.rgb *= mix(vec3(0.62, 0.6, 0.58), vec3(1.0), smoothstep(-0.2, 1.6, vSpot.y + soft(vec2(along * 1.3, 1.0)) * 0.7));
float glass = tex.a, afar = distance(cameraPosition, vSpot);
bool shopfront = (layer > 6.5 && layer < 7.5) || (layer > 10.5 && layer < 11.5);
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.84 - 0.34 * glass);
diffuseColor.rgb *= 1.0 - glass * 0.45; // за стеклом темнее, чем на улице
${relief ? `
if (afar < 110.0) { // износ виден вблизи
  float fine = smoothstep(110.0, 45.0, afar), fresh = layer > 12.5 || layer == 3.0 || layer == 6.0 || layer == 9.0 ? 0.35 : 1.0, tallest = shopfront || (layer > 7.5 && layer < 9.5) ? 3.4 : 12.0;
  vec2 at = vec2(along, vSpot.y);
  // вода стекает с подоконников и оставляет тёмные полосы
  float over = 0.0;
  for (int i = 1; i <= 3; i++) over = max(over, texture(facade, vec3(vWall.x, vWall.y + float(i) * 0.36 / tallest, layer)).a * (1.0 - float(i) * 0.24));
  float drip = smoothstep(0.42, 0.85, soft(vec2(along * 7.0, vSpot.y * 0.35 + vWall.w * 9.0))), wash = smoothstep(0.5, 0.9, soft(vec2(along * 1.9 + 7.0, vSpot.y * 0.12)));
  float dirt = (over * drip * 0.42 + wash * drip * 0.2) * fresh;
  // штукатурка и бетон: зерно, заплаты другого тона, волосяные трещины
  float grain = soft(at * 38.0) * 0.6 + soft(at * 90.0) * 0.4, patchy = smoothstep(0.7, 0.72, soft(at * vec2(0.32, 0.45) + vWall.w * 21.0));
  float vein = abs(soft(at * 0.9 + vec2(soft(at * 3.1), soft(at.yx * 2.7)) * 0.9) - 0.5), crack = smoothstep(0.012, 0.002, vein) * smoothstep(0.55, 0.75, soft(at * 0.23 + 4.0)) * fresh * smoothstep(40.0, 15.0, afar);
  // у земли — соль, брызги и слякоть
  float splash = smoothstep(1.1, 0.0, vSpot.y + (soft(vec2(along * 3.0, 2.0)) - 0.5) * 0.9);
  vec3 worn = diffuseColor.rgb * (1.0 - dirt) * (1.0 + (grain - 0.5) * 0.2) * mix(vec3(1.0), vec3(1.09, 1.07, 1.02), patchy * fresh) * (1.0 - crack * 0.5);
  worn = mix(worn, vec3(0.16, 0.15, 0.14) * (0.7 + 0.6 * grain), splash * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, worn, fine * (1.0 - glass));
  // снег лежит на всём, что выступает: подоконники, плиты балконов, козырьки
  float lod = max(0.0, log2(afar / 14.0)), here = textureLod(relief, vec3(vWall.xy, layer), lod).r, rise = textureLod(relief, vec3(vWall.x, vWall.y + 0.11 / tallest, layer), lod).r;
  float cap = smoothstep(0.045, 0.11, here - rise) * (1.0 - glass) * uCover * (0.75 + 0.35 * soft(vec2(along * 2.3, floor(vSpot.y / 3.0) * 5.0))) * smoothstep(90.0, 50.0, afar);
  cap = max(cap, uCover * smoothstep(0.24, 0.1, vSpot.y + (soft(vec2(along * 1.7, 5.0)) - 0.5) * 0.24) * step(-0.3, vSpot.y)); // наметённый у стены
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.92), clamp(cap, 0.0, 0.95));
}` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${relief ? `{ // грани рам, плит и балконов: наклон считаем по той же карте высот
  float away = distance(cameraPosition, vSpot);
  if (away < 120.0) {
    float lod = max(0.0, log2(away / 14.0)), e = 0.0022 * exp2(lod), h0 = textureLod(relief, vec3(vWall.xy, layer), lod).r;
    vec2 slope = vec2(h0 - textureLod(relief, vec3(vWall.xy + vec2(e, 0.0), layer), lod).r, h0 - textureLod(relief, vec3(vWall.xy + vec2(0.0, e), layer), lod).r);
    vec3 n = normalize(vOut);
    slope = clamp(slope * 0.055 / e, -0.9, 0.9) * (1.0 - glass) * smoothstep(120.0, 60.0, away);
    normal = normalize(normal + (viewMatrix * vec4(vec3(n.z, 0.0, -n.x) * slope.x + vec3(0.0, slope.y, 0.0), 0.0)).xyz);
  }
}` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${relief ? `
{
  vec3 n = normalize(vOut);
  float toSun = dot(sunWay, n), away = distance(cameraPosition, vSpot);
  if (toSun > 0.03 && away < 170.0) {
    // тень от балконов, рёбер и откосов: идём от точки к солнцу по карте высот
    float tallest = (layer > 6.5 && layer < 9.5) || (layer > 10.5 && layer < 11.5) ? 3.4 : 12.0;
    vec2 way = vec2(dot(sunWay, vec3(n.z, 0.0, -n.x)), sunWay.y) / max(0.22, toSun) / vec2(12.0, tallest);
    float lod = max(0.0, log2(away / 14.0)), here = textureLod(relief, vec3(vWall.xy, layer), lod).r * 1.4 - 0.3, lit = 1.0;
    for (int i = 1; i <= 7; i++) {
      float up = float(i) * 0.15;
      float there = textureLod(relief, vec3(vWall.xy + way * up, layer), lod).r * 1.4 - 0.3;
      lit = min(lit, 1.0 - smoothstep(0.02, 0.1, there - here - up));
    }
    reflectedLight.directDiffuse *= mix(lit, 1.0, smoothstep(110.0, 170.0, away));
  }
}` : ''}`)
      .replace('#include <emissivemap_fragment>', `
vec2 room = floor(vWall.xy * 4.0) + floor(fract(vWall.w) * 97.0);
bool street = (layer > 6.5 && layer < 9.5) || (layer > 10.5 && layer < 11.5);
// в каждой квартире своя жизнь: свет загорается и гаснет в свой час, лампы разные, где-то работает телевизор
float own = roll(room + 0.5), awake = street ? 1.0 : smoothstep(-0.004, 0.004, awakeNow - own), kindOf = roll(room + 3.7);
vec3 lamp = kindOf < 0.62 ? mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.72, 0.4), roll(room + 6.1)) : kindOf < 0.93 ? vec3(1.0, 0.86, 0.66) : vec3(0.72, 0.85, 1.0);
float tv = street ? 0.0 : step(0.93, roll(room + 11.3));
if (street) lamp = mix(vec3(0.5, 0.49, 0.46), lamp, 0.2 + 0.8 * night); // днём витрины не горят, а просто светлее стены
lamp = mix(lamp, vec3(0.3, 0.5, 1.0) * (0.55 + 0.45 * soft(vec2(clock * 3.1 + own * 50.0, own * 9.0))), tv);
vec2 cell = fract(vWall.xy * 4.0);
float bright = (0.45 + 0.6 * roll(room + 1.3)) * (0.34 + 0.66 * night), near = 1.0 - smoothstep(45.0, 85.0, distance(cameraPosition, vSpot));
vec3 inside = vec3(0.72 + 0.4 * tex.r);
if (near > 0.0 && awake > 0.0 && !street) {
  // за стеклом настоящая комната: луч доходит до стены, пола или потолка
  vec3 n0 = normalize(vOut), look = normalize(vSpot - cameraPosition), ray = vec3(dot(look, vec3(n0.z, 0.0, -n0.x)), look.y, max(0.05, -dot(look, n0)));
  vec3 from = vec3(cell * 3.0, 0.0), wide = vec3(3.0, 3.0, 3.6), t = vec3(((ray.x > 0.0 ? wide.x : 0.0) - from.x) / (abs(ray.x) < 1e-3 ? 1e-3 : ray.x), ((ray.y > 0.0 ? wide.y : 0.0) - from.y) / (abs(ray.y) < 1e-3 ? 1e-3 : ray.y), wide.z / ray.z);
  float reach = min(t.x, min(t.y, t.z));
  vec3 hit = from + ray * reach, wallpaper = mix(vec3(0.9, 0.78, 0.6), vec3(0.75, 0.82, 0.78), roll(room + 8.8)), tone;
  if (reach == t.z) tone = wallpaper * (hit.y < 1.1 + 0.5 * roll(room + 2.2) && abs(hit.x - 1.5) < 0.9 ? 0.4 : 1.0); // у дальней стены шкаф или диван
  else if (reach == t.y) tone = ray.y > 0.0 ? vec3(1.05) : vec3(0.42, 0.3, 0.2);
  else tone = wallpaper * 0.8;
  inside = tone * (0.35 + 1.3 / (1.0 + 0.8 * dot(hit - vec3(1.5, 2.6, 1.8), hit - vec3(1.5, 2.6, 1.8))));
  float chandelier = length(cross(ray, vec3(1.5, 2.45, 1.7) - from)) / length(ray);
  inside += smoothstep(0.24, 0.14, chandelier) * 1.6 * step(0.35, roll(room + 4.9));
  // шторы по бокам, у некоторых задёрнуты совсем
  float shut = roll(room + 13.1), half0 = shut > 0.72 ? 0.5 : 0.12 + 0.2 * shut, drape = smoothstep(half0, half0 - 0.02, min(cell.x, 1.0 - cell.x));
  vec3 cloth = mix(vec3(0.95, 0.8, 0.55), mix(vec3(0.85, 0.45, 0.35), vec3(0.6, 0.72, 0.6), roll(room + 15.0)), step(0.5, roll(room + 14.0)));
  inside = mix(inside, cloth * (0.5 + 0.12 * sin(cell.x * 95.0)), drape * 0.92);
  inside = mix(vec3(0.72 + 0.4 * tex.r), inside, near);
}
// витрина: за стеклом магазин с полками, светильниками и прилавком
if (shopfront && glass > 0.3 && afar < 70.0) {
  vec3 n0 = normalize(vOut), look = normalize(vSpot - cameraPosition), ray = vec3(dot(look, vec3(n0.z, 0.0, -n0.x)), look.y, max(0.08, -dot(look, n0)));
  ray += step(abs(ray), vec3(1e-4)) * 1e-4;
  float shop = floor(vWall.x * 4.0), sort = mod(shop, 4.0) + (layer > 9.0 ? 4.0 : 0.0);
  vec3 from = vec3(cell.x * 3.0, vWall.y * 3.4, 0.0), wide = vec3(3.0, 3.0, 4.6);
  vec3 t = vec3(((ray.x > 0.0 ? wide.x : 0.0) - from.x) / ray.x, ((ray.y > 0.0 ? wide.y : 0.0) - from.y) / ray.y, wide.z / ray.z);
  float reach = min(t.x, min(t.y, t.z));
  vec3 hit = from + ray * reach, wood = sort == 1.0 || sort == 2.0 || sort == 7.0 ? vec3(0.34, 0.2, 0.11) : vec3(0.78, 0.77, 0.74), tone;
  if (reach == t.y) tone = ray.y > 0.0 ? vec3(0.8) + 2.2 * step(abs(fract(hit.x / 1.5) - 0.5), 0.12) * step(abs(fract(hit.z / 1.6) - 0.5), 0.36)
    : mix(vec3(0.5, 0.48, 0.45), vec3(0.42, 0.4, 0.38), mod(floor(hit.x / 0.5) + floor(hit.z / 0.5), 2.0)) * 0.8;
  else {
    vec2 q = reach == t.z ? vec2(hit.x, hit.y) : vec2(hit.z + 11.0, hit.y);
    float row = floor((q.y - 0.25) / 0.42), up = fract((q.y - 0.25) / 0.42), slot = q.x / (0.11 + 0.09 * roll(vec2(row, sort))), thing = floor(slot), fx = abs(fract(slot) - 0.5);
    float dice1 = roll(vec2(thing, row + sort * 7.0)), dice2 = roll(vec2(floor(thing / 3.0), row + sort * 5.0));
    // краски товара: аптека, кофейня, пекарня, цветы, книги, продукты, оптика, столовая
    vec3 good = sort == 0.0 ? mix(vec3(0.9), mix(vec3(0.25, 0.6, 0.45), vec3(0.3, 0.45, 0.8), dice1), step(0.45, dice2) * 0.8) : sort == 1.0 ? mix(vec3(0.16, 0.09, 0.05), vec3(0.75, 0.66, 0.5), dice1)
      : sort == 2.0 ? mix(vec3(0.75, 0.45, 0.18), vec3(0.45, 0.22, 0.08), dice1) : sort == 3.0 ? mix(mix(vec3(0.8, 0.12, 0.25), vec3(0.95, 0.8, 0.85), dice1), vec3(0.14, 0.32, 0.1), step(0.6, dice2))
      : 0.2 + 0.6 * cos(6.283 * (dice2 + vec3(0.0, 0.33, 0.62))) * vec3(0.5) + 0.3 * dice1;
    float tall = 0.45 + 0.42 * roll(vec2(thing, row + 3.0)), is = step(fx, 0.44) * step(up, tall) * step(0.0, row) * step(row, 4.0) * step(0.07, dice1);
    tone = wood * (row >= 0.0 && row <= 4.0 && up < 0.06 ? 1.15 : 0.5);
    tone = mix(tone, max(good, 0.03) * (0.75 + 0.5 * (0.44 - fx)), is);
    tone *= row > 4.0 ? 1.5 : 1.0;
  }
  // прилавок посреди зала
  float tk = (2.6 - from.z) / ray.z; vec3 k0 = from + ray * tk;
  if (tk < reach && k0.y < 1.02 && k0.x > 0.55 && k0.x < 2.3 && k0.y > 0.0) tone = k0.y > 0.97 ? vec3(0.9) : wood * (0.55 + 0.2 * step(0.5, fract(k0.x * 2.3)));
  tone *= 0.35 + 0.9 / (1.0 + 0.1 * dot(hit - vec3(1.5, 2.9, 2.0), hit - vec3(1.5, 2.9, 2.0)));
  float show = smoothstep(70.0, 45.0, afar) * smoothstep(0.3, 0.8, glass);
  diffuseColor.rgb *= 1.0 - show;
  inside = mix(inside, tone * (0.42 + 0.14 * night) / max(0.4, bright), show);
  lamp = mix(lamp, vec3(1.0, 0.95, 0.88), show);
}
totalEmissiveRadiance += lamp * inside * glass * awake * bright * (street ? 1.0 : 1.15);
// перед Новым годом в окнах мигают гирлянды
if (festive > 0.5 && !street) {
  float mine = step(0.8, roll(room + 21.0)), wave = 0.86 - 0.05 * abs(sin(cell.x * 9.42)), bulb = fract(cell.x * 9.0);
  float beadNear = smoothstep(0.34, 0.1, length(vec2(bulb - 0.5, (cell.y - wave) * 9.0))), order0 = floor(cell.x * 9.0);
  vec3 hue = 0.5 + 0.5 * cos(6.283 * (order0 * 0.25 + vec3(0.0, 0.33, 0.67)));
  totalEmissiveRadiance += hue * mine * glass * mix(0.12, beadNear * 2.2, near) * (0.35 + 0.65 * step(0.5, fract(clock * 0.8 + order0 * 0.5 + own))) * (0.15 + 0.85 * night);
}
// светящаяся линия по карнизу новых домов
if (vWall.w > 5.0) totalEmissiveRadiance += (vWall.w > 15.0 ? vec3(0.75, 0.88, 1.0) : vec3(1.0, 0.7, 0.36)) * (0.05 + night * 1.5);
// в стёклах — небо с облаками, а ниже дома напротив; каждое окно чуть повёрнуто по-своему
vec3 toEye = normalize(cameraPosition - vSpot), face = normalize(vOut);
vec3 back = reflect(-toEye, normalize(face + (vec3(roll(room + 5.1), roll(room + 7.7), roll(room + 9.3)) - 0.5) * 0.05));
float slant = pow(1.0 - max(0.0, dot(toEye, face)), 3.0), big = layer == 3.0 || layer == 9.0 ? 1.0 : 0.0;
float skyward = smoothstep(-0.03, 0.05, back.y - 0.1 - 0.16 * roll(floor(vec2(atan(back.x, back.z) * 9.0, 2.0))));
float puffs = smoothstep(0.35, 0.75, soft(back.xz / max(0.2, abs(back.y) + 0.2) * 2.2));
totalEmissiveRadiance += skyTone * glass * mix(0.05, 0.55 + 0.4 * puffs, skyward) * (0.1 + 0.32 * big + 0.55 * slant) * (1.0 - night * 0.88);`);
  };
  return m;
}

// тень у подножия стен: дома стоят на земле, а не висят над ней
export const footMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0d14, vertexColors: true, transparent: true, depthWrite: false });

export function* raise(t, { city, rich, put, tree, free, yard, shine, beacon }) {
  const ox = t.i * TILE, oz = t.j * TILE;
  const W = { pos: [], nor: [], wall: [], col: [] }, R = { pos: [], nor: [], uv: [], col: [], dry: [] }, F = { pos: [], col: [] };
  // с улицы стена b→a идёт слева направо: так вывески читаются
  const quad = (ax, az, bx, bz, y0, y1, u, v0, v1, layer, seed, tint, u0 = 0) => {
    const len = Math.hypot(bx - ax, bz - az), nx = (bz - az) / len, nz = -(bx - ax) / len;
    for (const [x, z, y, uu, vv] of [[bx, bz, y0, u0, v0], [ax, az, y0, u, v0], [ax, az, y1, u, v1], [bx, bz, y0, u0, v0], [ax, az, y1, u, v1], [bx, bz, y1, u0, v1]]) {
      W.pos.push(x - ox, y, z - oz);
      W.nor.push(nx, 0, nz);
      W.wall.push(uu, vv, layer, seed);
      W.col.push(...tint);
    }
  };
  const SNOW = [0.84, 0.85, 0.88];
  let under = TAR[0]; // кровля под снегом: у каждого дома своя
  const roof = (x, y, z, nx = 0, ny = 1, nz = 0, col = SNOW) => {
    R.pos.push(x - ox, y, z - oz);
    R.nor.push(nx, ny, nz);
    R.uv.push((x - ox) / 8, (z - oz) / 8);
    R.col.push(...col);
    R.dry.push(...under);
  };
  let built = 0;
  for (const house of t.houses) {
    if (!house.h) continue; // известное здание: стоит отдельной моделью
    if (++built % 3 === 0) yield;
    const { pts, area, h } = house, size = Math.abs(area), n = pts.length / 2;
    const ring = Array.from({ length: n }, (_, i) => [pts[i * 2], pts[i * 2 + 1]]);
    if (area < 0) ring.reverse();
    const r = dice(house.x, house.z), style = styleOf(house), small = style === L.cottage || style === L.brickhome, shed = house.kind === 5 && h < 8;
    const storey = style === L.stalin ? 4 : 3, block = dice(Math.floor(house.x / 280), Math.floor(house.z / 280), 8), soft = 0.9 + dice(house.x, house.z, 4) * 0.12;
    const tint = (style === L.cottage ? [[1, 0.97, 0.9], [1.02, 0.9, 0.7], [0.86, 0.96, 0.9], [0.84, 0.93, 1.02], [0.98, 0.8, 0.68], [1.04, 1.04, 1.02], [0.86, 0.82, 0.76]][Math.floor(r * 7)] : style === L.renewed || style === L.stalin || small ? [[1, 1, 1], [1, 0.93, 0.86], [0.9, 0.98, 0.93], [0.93, 0.97, 1.05], [1.02, 0.96, 0.8]][Math.floor((small ? r : block) * 5)] : style === L.ribs ? [1.2, 1.16, 1.08] : [1, 0.985, 0.96]).map((v) => v * soft);
    const own = dice(house.x, house.z, 17);
    under = TAR[Math.floor(own * TAR.length)];
    if (h > 42) beacon(house.x, h + 3.2, house.z);
    const base = small || shed ? 0 : TOP, gap = city.roadAt(house.x, house.z).gap;
    const shop = !small && !house.civic && gap < 30 && (house.kind === 3 || r > 0.3);
    const ground = style === L.glass || style === L.office ? L.lobby : shop ? (r * 53 % 1 > 0.5 ? L.shops : L.shops2) : L.entrance;
    const lived = [L.panel, L.renewed, L.brick].includes(style), paint = style === L.renewed ? RENEWED : PANELS[Math.floor(block * 97) % PANELS.length], detail = rich > 0.3 && !small && !shed;
    const loggia = style === L.brick ? 1 : 2; // в каком по счёту пролёте балкон
    const floors = Math.max(1, Math.round((h - base) / storey)), top = Math.max(h, base + 2.6);
    const sides = ring.map(([ax, az], i) => Math.hypot(ring[(i + 1) % n][0] - ax, ring[(i + 1) % n][1] - az)), longest = Math.max(...sides);
    const pitched = n === 4 && h < 17 && !shed && (small || style === L.stalin || (style === L.brick && block < 0.6) || (style === L.olive && block < 0.75));
    const gable = small && pitched && own < 0.5, ways = sides.map((len, i) => [(ring[(i + 1) % n][0] - ring[i][0]) / (len || 1), (ring[(i + 1) % n][1] - ring[i][1]) / (len || 1)]);
    // крыльцо частного дома смотрит на улицу
    const front = small ? frontOf(ring, (x, z) => city.roadAt(x, z).gap) : -1;
    if (small && size > 45 && rich > 0.3) for (const [x, z] of garden(house, free)) tree(x, z, 0.62, 'ash');
    ring.forEach(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % n], len = sides[i];
      if (len < 0.1) return;
      const nx = (bz - az) / len, nz = -(bx - ax) / len, tx = (bx - ax) / len, tz = (bz - az) / len;
      // мягкая тень на земле вдоль стены
      const reach = Math.min(3.2, 1 + h * 0.12);
      const f = [[ax, az, 0.62], [bx, bz, 0.62], [bx + (nx + tx * 0.4) * reach, bz + (nz + tz * 0.4) * reach, 0], [ax + (nx - tx * 0.4) * reach, az + (nz - tz * 0.4) * reach, 0]];
      for (const k of [0, 2, 1, 0, 3, 2]) {
        F.pos.push(f[k][0] - ox, 0.15, f[k][1] - oz);
        F.col.push(1, 1, 1, f[k][2]);
      }
      if (shed) return quad(ax, az, bx, bz, 0, top, len / 60, 0.2, 0.2 + top / 60, L.entrance, r, tint);
      // короткая стена — глухая, длинная — целое число окон
      const bays = len < 2.2 ? len / 40 : Math.max(1, Math.round(len / 3)) / 4;
      // панно — только на настоящем торце: оба соседних угла прямые и наружу
      const [px, pz] = ways[(i + n - 1) % n], [qx, qz] = ways[(i + 1) % n], gableEnd = px * nx + pz * nz > 0.93 && qx * nx + qz * nz < -0.93;
      const end = style === L.panel && gableEnd && block > 0.45 && len > 8.5 && len < 17 && len < longest * 0.6 && h > 11;
      if (base) quad(ax, az, bx, bz, 0, base, end ? 0.24 : bays, 0, 1, end ? L.entrance : ground, r, tint);
      if (end) quad(ax, az, bx, bz, base, top, 1, 0, (floors * 3) / 12, L.end, r, tint);
      else quad(ax, az, bx, bz, base, top, bays, 0, (floors * storey) / 12, style, r, tint);
      if (small) {
        quad(ax + nx * 0.05 - tx * 0.05, az + nz * 0.05 - tz * 0.05, bx + nx * 0.05 + tx * 0.05, bz + nz * 0.05 + tz * 0.05, 0, 0.45, 0.32, 0.01, 0.17, L.entrance, r, tint.map((v) => 0.5 + v * 0.35)); // каменный цоколь
        if (i !== front) return;
        // дверь стоит в простенке между окнами, над ней козырёк
        const d = doorOn(len, bays), at = (o, out) => [bx - tx * o + nx * out, bz - tz * o + nz * out];
        quad(...at(d + 0.62, 0.05), ...at(d - 0.62, 0.05), 0, 2.25, 0.4292, 0.008, 0.665, L.entrance, r, tint, 0.3292);
        if (rich > 0.15 && !city.claimed(...at(d, 0))) put('porch', ...at(d, 0), Math.atan2(nx, nz), 0.72);
        return;
      }
      // карниз: крыша выступает над стеной, поверху лежит снег
      const out = pitched ? 0.5 : 0.24, e = out;
      const c = [ax - tx * e + nx * out, az - tz * e + nz * out, bx + tx * e + nx * out, bz + tz * e + nz * out];
      quad(...c, top - (pitched ? 0.2 : 0.45), top + (pitched ? 0.05 : 0.65), 0.03, 0.002, 0.02, L.renewed, r, tint.map((v) => v * 0.9));
      if (!pitched) for (const [x, z] of [[c[0], c[1]], [ax - nx * 0.3, az - nz * 0.3], [bx - nx * 0.3, bz - nz * 0.3], [c[0], c[1]], [bx - nx * 0.3, bz - nz * 0.3], [c[2], c[3]]]) roof(x, top + 0.65, z);
      // подсветка новых домов: линия по карнизу, а у высоких ещё и по углам
      const modern = [L.dark, L.clinker, L.white, L.loft, L.glass, L.stone, L.ribs].includes(style) && h > 17 && own < 0.7;
      if (modern) {
        const seed = r + (own < 0.28 ? 20 : 10), o = out + 0.03, edge = [ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o];
        quad(...edge, top - 0.62, top - 0.47, 0.01, 0, 0.01, L.renewed, seed, tint);
        if (h > 34 && len > 6) for (const k of [0.004, 0.996]) {
          const px = bx + (ax - bx) * k + nx * 0.06, pz = bz + (az - bz) * k + nz * 0.06;
          quad(px + tx * 0.09, pz + tz * 0.09, px - tx * 0.09, pz - tz * 0.09, base + 0.4, top - 0.5, 0.01, 0, 0.01, L.renewed, seed, tint);
        }
      }
      if (len < 6) return;
      // витрины освещают тротуар, над подъездами горят лампы
      if (shop || ground === L.lobby) for (let d = 5; d < len - 2; d += 11) shine(bx - tx * d + nx * 2.6, bz - tz * d + nz * 2.6, 9, 2, 0.75);
      const face = Math.atan2(nx, nz), whole = Math.max(1, Math.round(len / 3)), spotAt = (k, o) => [bx - tx * (len * k) / whole + nx * o, bz - tz * (len * k) / whole + nz * o];
      // двор: проезд вдоль подъездов, машины, деревья и изгородь под окнами
      if (len > 14 && gap < 90) {
        const row = dice(house.x, house.z, i + 20), clear = (o) => (x0) => free(...spotAt(x0, o), 0.8);
        if (row < 0.6 && rich > 0.2) for (let k = 0; k < whole; k += 2) {
          const till = Math.min(whole, k + 2);
          if (![k + 0.1, till - 0.1].every((v) => clear(4.2)(v) && clear(9.8)(v))) continue;
          const a = spotAt(k, 3.9), b = spotAt(till, 3.9), c2 = spotAt(till, 10), d = spotAt(k, 10);
          yard(a, b, c2, d);
        }
        for (let k = 1.2; k < whole - 0.8; k += 1.05) {
          const [x, z] = spotAt(k, row < 0.6 ? 7.6 : 5.6), m = dice(x, z, 11), here = city.roadAt(x, z);
          if (row < 0.6) {
            if (m > 0.62 * Math.min(1, rich + 0.2) || !free(x, z, 1.2) || here.gap < (here.segment?.level < 3 ? 9 : 1.2) || !free(x + nx * 2, z + nz * 2, 0.6)) continue;
            put(PARKED[Math.floor(m * 311) % 6], x, z, face + (m < 0.3 ? 0 : Math.PI), 1, COATS[Math.floor(m * 173) % COATS.length]);
          } else if (Math.floor(k) % 2 && m < 0.6 * rich + 0.1 && free(x, z, 2.5) && here.gap > (here.segment?.level < 3 ? 9 : 2)) tree(x, z, 0.85);
        }
        if (rich > 0.2) for (let k = 0.5; k < whole; k += 0.85) {
          const [x, z] = spotAt(k, 2.6);
          if (dice(x, z, 5) < 0.5 && free(x, z, 0.6)) tree(x, z, 0.75 + dice(x, z) * 0.5, 'hedge');
        }
      }
      if (!detail) return;
      // балконы стоят ровно там, где они нарисованы на фасаде
      if (lived && !end && h < 50) for (let k = loggia; k < whole; k += 4) for (let f = 0; f < floors; f++) {
        const m = dice(house.x + k, house.z + i, f), [x, z] = spotAt(k + 0.5, 0);
        if (m < 0.06) continue;
        put(m < 0.2 && style !== L.renewed ? 'balcony_open' : 'balcony', x, z, face, 1, m < 0.72 || style === L.renewed ? paint : PANELS[Math.floor(m * 41) % PANELS.length], base + f * storey + 0.12);
      }
      if (style !== L.glass && style !== L.renewed && !end) for (let k = 0; k < whole; k++) {
        const m = dice(house.x + k * 3, house.z + i, 9);
        if (m > (rich > 0.6 ? 0.42 : 0.22) || (lived && k % 4 === loggia)) continue;
        const [x, z] = spotAt(k + 0.86, 0);
        put('aircon_far', x, z, face, 1, null, base + Math.floor(m * 97 % floors) * storey + 0.75);
      }
      const [mx, mz] = spotAt(whole / 2, 5.4);
      if (ground === L.entrance && !end && whole > 3 && city.roadAt(mx, mz).gap > 0.5) for (let k = 1; k < whole; k += 4) {
        if (!city.claimed(...spotAt(k + 0.52, 0))) put('porch', ...spotAt(k + 0.52, 0), face);
        shine(...spotAt(k + 0.52, 2.4), 7, 3, 0.8);
      }
    });
    if (pitched) {
      // скатная крыша с коньком вдоль длинной стороны; снизу железо, выше снег
      const s = sides[0] >= sides[1] ? 0 : 1, p = [0, 1, 2, 3].map((k) => ring[(k + s) % 4]), thin = Math.min(sides[0], sides[1]), long = Math.max(sides[0], sides[1]);
      const rise = Math.min(small ? 2.6 : 3.2, thin * 0.32), over = small ? 0.55 : 0.6, inset = gable ? 0 : Math.min(0.5, (thin * 0.5) / long);
      const grow = p.map(([x, z]) => { const dx = x - house.x, dz = z - house.z, d = Math.hypot(dx, dz) || 1; return [x + (dx / d) * over * 1.3, z + (dz / d) * over * 1.3]; });
      const midA = [(p[0][0] + p[3][0]) / 2, (p[0][1] + p[3][1]) / 2], midB = [(p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2];
      const past = gable ? -over / long : inset, ridgeA = [midA[0] + (midB[0] - midA[0]) * past, midA[1] + (midB[1] - midA[1]) * past], ridgeB = [midB[0] + (midA[0] - midB[0]) * past, midB[1] + (midA[1] - midB[1]) * past];
      const bare = r > 0.45 ? METAL[Math.floor(r * 77) % METAL.length] : [0.92, 0.94, 0.98], low = top - 0.12, peak = top + rise;
      under = r > 0.45 ? bare : TIN[Math.floor(own * 91) % TIN.length];
      const slope = (list) => {
        let [a, b, c] = list;
        if ((b[2] - a[2]) * (c[0] - a[0]) < (b[0] - a[0]) * (c[2] - a[2])) [b, c] = [c, b]; // лицом вверх
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const d = Math.hypot(nx, ny, nz) || 1;
        for (const [x, y, z] of [a, b, c]) roof(x, y, z, nx / d, ny / d, nz / d, y > low + 0.1 ? SNOW : bare);
      };
      const e = grow.map(([x, z]) => [x, low, z]), A = [ridgeA[0], peak, ridgeA[1]], B = [ridgeB[0], peak, ridgeB[1]];
      slope([e[1], e[0], A]);
      slope([e[1], A, B]);
      slope([e[3], e[2], B]);
      slope([e[3], B, A]);
      if (!gable) {
        slope([e[2], e[1], B]);
        slope([e[0], e[3], A]);
      } else for (const [a, b, m] of [[p[3], p[0], midA], [p[1], p[2], midB]]) { // фронтон с чердачным окошком
        const wide = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / wide, nz = -(b[0] - a[0]) / wide, v0 = 0.02, up = peak - low - 0.12;
        for (const [x, z, y, u, v] of [[...b, low, 0, 0], [...a, low, wide / 12, 0], [...m, low + up, wide / 24, up / 12]]) {
          W.pos.push(x - ox, y, z - oz);
          W.nor.push(nx, 0, nz);
          W.wall.push(u * 0.01, v0 + v * 0.01, style, r);
          W.col.push(...tint);
        }
        const tx = (b[0] - a[0]) / wide, tz = (b[1] - a[1]) / wide, o = 0.04;
        if (up > 1.5) quad(m[0] - tx * 0.42 + nx * o, m[1] - tz * 0.42 + nz * o, m[0] + tx * 0.42 + nx * o, m[1] + tz * 0.42 + nz * o, low + 0.35, low + 1.25, 0.179, 0.0708, 0.1917, L.cottage, r, tint, 0.0708);
      }
      if (small && rich > 0.15) { // печная труба у конька
        const t0 = 0.3 + own * 0.4, cx = midA[0] + (midB[0] - midA[0]) * t0 + (p[0][0] - midA[0]) * 0.25, cz = midA[1] + (midB[1] - midA[1]) * t0 + (p[0][1] - midA[1]) * 0.25;
        const c = [[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]].map(([x, z]) => [cx + x, cz + z]);
        c.forEach((a, i) => quad(...a, ...c[(i + 1) % 4], peak - rise * 0.35, peak + 0.55, 0.045, 0.8, 0.94, L.brickhome, r, tint, 0));
        for (const i of [0, 2, 1, 0, 3, 2]) roof(c[i][0], peak + 0.55, c[i][1]);
      }
      // подшивка свеса
      for (let k = 0; k < 4; k++) quad(...grow[k], ...grow[(k + 1) % 4], low - 0.16, low, 0.02, 0.002, 0.01, L.entrance, r, tint.map((v) => v * 0.7));
    } else {
      const outline = ring.map(([x, z]) => new THREE.Vector2(x, z));
      for (const f of THREE.ShapeUtils.triangulateShape(outline, [])) for (const i of [f[0], f[2], f[1]]) roof(ring[i][0], top - 0.3, ring[i][1]);
      if (h > 20 && city.blocked(house.x, house.z)) {
        // будка лифта на крыше
        const c = [[-2.6, -2], [2.6, -2], [2.6, 2], [-2.6, 2]].map(([x, z]) => [house.x + x, house.z + z]);
        c.forEach(([ax, az], i) => quad(ax, az, c[(i + 1) % 4][0], c[(i + 1) % 4][1], top - 0.5, top + 2.7, 0.04, 0, 0.05, L.panel, r, tint));
        for (const i of [0, 2, 1, 0, 3, 2]) roof(c[i][0], top + 2.7, c[i][1]);
      }
      if (detail) for (const n of [1, 2, 3, 4]) { // вытяжки и антенны
        const x = house.x + (dice(house.x, n) - 0.5) * Math.sqrt(size) * 0.8, z = house.z + (dice(house.z, n) - 0.5) * Math.sqrt(size) * 0.8;
        if (city.blocked(x, z)) put(n === 3 ? 'antenna' : 'vent', x, z, r * 6, 1, null, top - 0.3);
      }
    }
  }
  const geo = (list) => {
    const g = new THREE.BufferGeometry();
    for (const [name, from, k] of list) g.setAttribute(name, new THREE.Float32BufferAttribute(from, k));
    return g;
  };
  if (!W.pos.length) return null;
  return {
    walls: geo([['position', W.pos, 3], ['normal', W.nor, 3], ['wall', W.wall, 4], ['color', W.col, 3]]),
    roofs: geo([['position', R.pos, 3], ['normal', R.nor, 3], ['uv', R.uv, 2], ['color', R.col, 3], ['dry', R.dry, 3]]),
    foot: geo([['position', F.pos, 3], ['color', F.col, 4]]),
  };
}

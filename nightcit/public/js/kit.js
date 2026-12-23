import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawHorns } from './textures.js';

export const colliders = []; // {x1,x2,z1,z2,h}
export const benches = [];   // {x,z,ry}
export const glows = [];     // материалы, которые гаснут днём
export const doors = [];     // створки, которые открываются перед игроком
export const animated = [];  // то, что движется само: fn(t, camera)

// Зернистость по мировым координатам и мягкое затемнение у земли: плоские стены перестают быть «пластиком»
export function grain(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrain;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGrain = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vGrain;
float grainAt(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 0.93 + 0.08 * grainAt(vGrain * 9.0) + 0.06 * grainAt(vGrain * 1.7);
diffuseColor.rgb *= mix(0.76, 1.0, smoothstep(0.05, 1.5, vGrain.y) + step(vGrain.y, 0.16));`);
  };
  material.customProgramCacheKey = () => 'grain';
  return material;
}

const mats = new Map();
const mat = (color, glow = 0) => {
  const key = color + ':' + glow;
  if (!mats.has(key)) {
    mats.set(key, grain(new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow })));
    if (glow) glows.push({ material: mats.get(key), glow });
  }
  return mats.get(key);
};
export const boxGeo = new THREE.BoxGeometry(1, 1, 1);

export function box(parent, color, w, h, d, x, y, z, glow = 0) {
  const m = new THREE.Mesh(boxGeo, mat(color, glow));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function shape(parent, geo, color, x, y, z, glow = 0) {
  const m = new THREE.Mesh(geo, mat(color, glow));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Свет, который горит всегда (в залах и на гирляндах)
const lamps = new Map();
export const lamp = (color) => {
  if (!lamps.has(color)) lamps.set(color, new THREE.MeshBasicMaterial({ color }));
  return lamps.get(color);
};
export function add(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Мягкая тень под предметом: без неё мебель будто парит над полом
let blob;
export function shadow(parent, x, z, rx, rz = rx, y = 0.13) {
  if (!blob) {
    const map = canvasTexture(64, 64, (g) => {
      const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
      grad.addColorStop(0, 'rgba(0,0,0,.5)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    });
    blob = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  add(parent, new THREE.PlaneGeometry(rx * 2, rz * 2).rotateX(-Math.PI / 2), blob, x, y, z);
}

// h — верх препятствия (камера проходит над низкой мебелью), base — этаж, на котором оно стоит
export const collide = (x, z, w, d, h = 9, base = 0) => colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, h, base });
export function solid(parent, color, w, h, d, x, z) {
  collide(x, z, w, d, h);
  return box(parent, color, w, h, d, x, h / 2, z);
}

export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function label(text, size = 1, color = '#fff') {
  const font = 'bold 48px system-ui, sans-serif';
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const width = Math.ceil(probe.measureText(text).width) + 32;
  const tex = canvasTexture(width, 72, (g) => {
    g.font = font;
    g.fillStyle = '#000a';
    g.roundRect(0, 0, width, 72, 18);
    g.fill();
    g.fillStyle = color;
    g.textBaseline = 'middle';
    g.fillText(text, 16, 38);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  s.scale.set((size * width) / 72, size, 1);
  return s;
}

// Вывеска на фасаде: плоская доска со светящейся надписью
export function sign(scene, text, w, h, x, y, z, ry, color, background = '#14162b') {
  const tex = canvasTexture(1024, Math.round((1024 * h) / w), (g, cw, ch) => {
    g.fillStyle = background;
    g.fillRect(0, 0, cw, ch);
    g.strokeStyle = color;
    g.lineWidth = 10;
    g.strokeRect(14, 14, cw - 28, ch - 28);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Math.round(ch * 0.5)}px Georgia, serif`;
    g.fillText(text, cw / 2, ch * 0.53, cw - 80);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  scene.add(m);
}

// Лента с орнаментом «қошқар мүйіз»
let horns;
export function frieze(scene, length, height, x, y, z, ry, background = '#7a1f2b') {
  horns ??= new Map();
  if (!horns.has(background)) horns.set(background, canvasTexture(256, 128, (g, w, h) => drawHorns(g, w, h, background)));
  const tex = horns.get(background).clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = Math.round(length / (height * 2));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(length, height),
    new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  scene.add(m);
}

export function window_(g, x, y, z, side, lit, frame = 0xe9e2d0) {
  // окно на стене, смотрящей вдоль оси X (side = +1 или -1)
  box(g, frame, 0.16, 1.6, 1.25, x + side * 0.02, y, z);
  box(g, lit ? 0xffd68a : 0x26365c, 0.1, 1.38, 1.04, x + side * 0.08, y, z, lit ? 0.85 : 0.25);
  box(g, frame, 0.04, 1.38, 0.07, x + side * 0.14, y, z);
  box(g, frame, 0.04, 0.07, 1.04, x + side * 0.14, y + 0.15, z);
  box(g, frame, 0.3, 0.12, 1.45, x + side * 0.1, y - 0.86, z);
}

// Двустворчатая дверь: петли по краям проёма, створки уходят внутрь
export function door(scene, x, z, width, height, alongZ, inward, color = 0x6b3a22) {
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(alongZ ? x : x + (side * width) / 2, 0, alongZ ? z + (side * width) / 2 : z);
    const leaf = width / 2 - 0.04;
    const dx = alongZ ? 0 : (-side * leaf) / 2, dz = alongZ ? (-side * leaf) / 2 : 0;
    const part = (c, w, h, t, ox, y, oz, glow = 0) =>
      box(pivot, c, alongZ ? t : w, h, alongZ ? w : t, dx + (alongZ ? oz : ox), y, dz + (alongZ ? ox : oz), glow);
    part(color, leaf, height, 0.14, 0, height / 2, 0, 0.12);
    for (const y of [height * 0.28, height * 0.7]) part(0xffc54d, leaf * 0.7, height * 0.28, 0.2, 0, y, 0, 0.35);
    for (const y of [height * 0.28, height * 0.7]) part(color, leaf * 0.55, height * 0.22, 0.22, 0, y, 0, 0.12);
    part(0xffe9a8, 0.1, 0.35, 0.34, (side * -leaf) / 2 + side * 0.16, height * 0.48, 0, 0.6);
    const hinge = pivot.position.clone();
    pivot.position.set(0, 0, 0);
    const leafGroup = new THREE.Group();
    merge(pivot, leafGroup);
    leafGroup.position.copy(hinge);
    scene.add(leafGroup);
    // знак угла: куда поворачивать, чтобы свободный край ушёл внутрь
    const turn = alongZ ? side * inward : -side * inward;
    doors.push({ pivot: leafGroup, x, z, turn: (turn * Math.PI) / 2.1 });
  }
}

// Склеивает неподвижные детали одного материала: телефону легче рисовать
export function merge(group, scene) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(geo);
  });
  for (const [material, list] of byMaterial) scene.add(new THREE.Mesh(mergeGeometries(list), material));
}


// Кирпичная кладка снаружи: плоскость с нарисованными кирпичами разных оттенков
let bricks;
export function brickWall(scene, width, height, x, y, z, ry, tint = 0xffffff) {
  bricks ??= canvasTexture(256, 256, (c) => {
    c.fillStyle = '#d9c9b4';
    c.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 16; row++)
      for (let i = -1; i < 4; i++) {
        const shade = ((row * 7 + i * 13) % 5) * 7;
        c.fillStyle = `rgb(${150 - shade}, ${72 - shade / 2}, ${56 - shade / 2})`;
        c.fillRect(i * 64 + (row % 2) * 32 + 2, row * 16 + 2, 60, 12);
      }
  });
  const map = bricks.clone();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(width / 3, height / 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), grain(new THREE.MeshLambertMaterial({ map, color: tint })));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  scene.add(m);
}

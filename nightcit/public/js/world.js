import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawHorns } from './textures.js';

export const colliders = []; // {x1,x2,z1,z2}
export const benches = [];   // {x,z,ry}
export const HALL = { x: 0, z: -30, w: 26, d: 20 };
export const LIBRARY = { x: -19, z: -4, w: 14, d: 14 };
export const READING = { x: -23, z: -4 }; // аналой с книгой

const mats = new Map();
const mat = (color, glow = 0) => {
  const key = color + ':' + glow;
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow }));
  return mats.get(key);
};
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

export function box(parent, color, w, h, d, x, y, z, glow = 0) {
  const m = new THREE.Mesh(boxGeo, mat(color, glow));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function shape(parent, geo, color, x, y, z, glow = 0) {
  const m = new THREE.Mesh(geo, mat(color, glow));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const collide = (x, z, w, d) => colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
function solid(parent, color, w, h, d, x, z) {
  collide(x, z, w, d);
  return box(parent, color, w, h, d, x, h / 2, z);
}

function canvasTexture(w, h, draw) {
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
function sign(scene, text, w, h, x, y, z, ry, color, background = '#14162b') {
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
function frieze(scene, length, height, x, y, z, ry, background = '#7a1f2b') {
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

function window_(g, x, y, z, side, lit, frame = 0xe9e2d0) {
  // окно на стене, смотрящей вдоль оси X (side = +1 или -1)
  box(g, frame, 0.16, 1.6, 1.25, x + side * 0.02, y, z);
  box(g, lit ? 0xffd68a : 0x26365c, 0.1, 1.38, 1.04, x + side * 0.08, y, z, lit ? 0.85 : 0.25);
  box(g, frame, 0.04, 1.38, 0.07, x + side * 0.14, y, z);
  box(g, frame, 0.04, 0.07, 1.04, x + side * 0.14, y + 0.15, z);
  box(g, frame, 0.3, 0.12, 1.45, x + side * 0.1, y - 0.86, z);
}

function building(g, scene, { x, z, w, h, d, wall, trim, name, accent }) {
  solid(g, wall, w, h, d, x, z);
  const face = x + w / 2;
  box(g, 0x1c1f33, w + 0.1, 0.8, d + 0.1, x, 0.4, z); // цоколь
  box(g, trim, w + 0.6, 0.35, d + 0.6, x, h + 0.17, z); // карниз
  box(g, trim, w + 0.3, 0.2, d + 0.3, x, 4.1, z);
  for (let y = 5.6; y < h - 0.8; y += 2.3)
    for (let o = -d / 2 + 1.5; o <= d / 2 - 1.4; o += 2.25)
      window_(g, face, y, z + o, 1, Math.abs(Math.sin(y * 7 + o * 3)) > 0.35, trim);
  // вход
  box(g, trim, 0.2, 3.3, 3.4, face, 1.65, z);
  box(g, 0x2b1d18, 0.1, 3, 1.4, face + 0.12, 1.5, z - 0.75);
  box(g, 0x2b1d18, 0.1, 3, 1.4, face + 0.12, 1.5, z + 0.75);
  for (const s of [-0.2, 0.2]) box(g, 0xffd68a, 0.08, 0.5, 0.08, face + 0.2, 1.5, z + s, 1);
  box(g, accent, 1.4, 0.18, 4.4, face + 0.7, 3.55, z, 0.35); // козырёк
  sign(scene, name, d - 1.5, 1.15, face + 0.2, 4.75, z, Math.PI / 2, '#' + accent.toString(16).padStart(6, '0'));
}

function cinema(g, scene) {
  const b = { x: -17, z: 16, w: 10, h: 10, d: 12, wall: 0x6b3550, trim: 0xf0d9b5, accent: 0xff5ca8, name: 'КИНОТЕАТР · скоро' };
  building(g, scene, b);
  const face = b.x + b.w / 2;
  for (let o = -2.1; o <= 2.15; o += 0.42) box(g, 0xfff2b0, 0.14, 0.14, 0.14, face + 1.42, 3.55, b.z + o, 1);
  for (const s of [-1, 1]) {
    box(g, 0xf0d9b5, 0.1, 2.5, 1.8, face + 0.03, 2.1, b.z + s * 3.9);
    box(g, s < 0 ? 0x2b6cb0 : 0xc05621, 0.06, 2.2, 1.5, face + 0.1, 2.1, b.z + s * 3.9, 0.45);
  }
}

function club(g, scene) {
  const b = { x: -17, z: 36, w: 10, h: 8, d: 12, wall: 0x25213d, trim: 0x4b4370, accent: 0x9d6bff, name: 'НОЧНОЙ КЛУБ · скоро' };
  building(g, scene, b);
  const face = b.x + b.w / 2;
  [0xff4fd8, 0x4fd8ff, 0x9d6bff].forEach((c, i) => {
    for (const s of [-1, 1]) box(g, c, 0.1, 3.2, 0.1, face + 0.15, 2, b.z + s * (2.4 + i * 0.7), 1);
    box(g, c, 0.1, 0.1, b.d - 0.4, face + 0.34, b.h - 0.15 - i * 0.3, b.z, 1);
  });
}

function hall(g, scene) {
  const { x, z, w, d } = HALL;
  const front = z + d / 2;
  box(g, 0x6e1e2a, w, 0.1, d, x, 0.05, z, 0.25);
  box(g, 0x8d2b38, 6, 0.02, d - 2, x, 0.11, z + 1, 0.3);
  const wall = 0xefe3c6, gold = 0xffc54d;
  solid(g, wall, w, 6, 0.6, x, z - d / 2);
  solid(g, wall, 0.6, 6, d, x - w / 2, z);
  solid(g, wall, 0.6, 6, d, x + w / 2, z);
  for (const s of [-1, 1]) {
    const cx = x + s * (w / 4 + 1.5);
    solid(g, wall, w / 2 - 3, 6, 0.6, cx, front);
    frieze(scene, w / 2 - 3, 0.9, cx, 5.2, front + 0.32, 0);
    box(g, 0xb89a6a, w / 2 - 2.8, 0.8, 0.8, cx, 0.4, front);
    for (const o of [-2.4, 1.6]) {
      box(g, gold, 1.7, 2.8, 0.1, cx + o, 2.6, front + 0.31);
      box(g, 0xffd68a, 1.45, 2.55, 0.12, cx + o, 2.6, front + 0.33, 0.75);
      box(g, gold, 0.08, 2.55, 0.14, cx + o, 2.6, front + 0.34);
    }
    // колонны у входа
    shape(g, new THREE.CylinderGeometry(0.35, 0.42, 6.4, 12), wall, x + s * 3.4, 3.2, front + 0.5);
    box(g, gold, 1, 0.3, 1, x + s * 3.4, 6.5, front + 0.5, 0.4);
  }
  // портал и купол с шаңырақом
  box(g, wall, 8, 1.6, 0.9, x, 6.1, front);
  frieze(scene, 7.6, 0.9, x, 6.1, front + 0.47, 0, '#14506b');
  const ring = (r, tube, y) => shape(g, new THREE.TorusGeometry(r, tube, 8, 28), gold, x, y, front, 0.7);
  ring(1.5, 0.14, 8.4);
  ring(0.55, 0.08, 8.4);
  for (let i = 0; i < 8; i++) box(g, gold, 2.9, 0.09, 0.09, x, 8.4, front, 0.7).rotation.z = (i * Math.PI) / 8;
  sign(scene, 'ТОЙХАНА «ШАҢЫРАҚ»', 7, 0.9, x, 4.75, front + 0.55, 0, '#ffc54d', '#3a0f18');
  // гирлянды
  for (let i = 0; i <= 26; i++) {
    const gx = x - w / 2 + i;
    box(g, [0xffc54d, 0xff5c7a, 0x4ad7ff][i % 3], 0.16, 0.16, 0.16, gx, 6.15 - Math.abs(Math.sin(i * 0.72)) * 0.45, front + 0.45, 1);
  }
  frieze(scene, w - 1, 1.2, x, 4.6, z - d / 2 + 0.32, 0, '#14506b');
  box(g, 0x3b2416, 10, 0.5, 3, x, 0.25, z - d / 2 + 2);
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const tx = x + s * 8, tz = z - 3 + i * 7;
      solid(g, 0xfaf3e3, 4, 0.9, 2, tx, tz);
      box(g, 0x9c2436, 4.05, 0.12, 2.05, tx, 0.86, tz);
      for (let k = -1; k <= 1; k++) {
        shape(g, new THREE.CylinderGeometry(0.34, 0.2, 0.14, 12), 0xf7f2e8, tx + k * 1.25, 1.0, tz);
        for (let n = 0; n < 4; n++)
          shape(g, new THREE.SphereGeometry(0.11, 8, 6), [0xffa53b, 0xd9432f, 0x8bc34a, 0xffd54f][n], tx + k * 1.25 + Math.cos(n * 1.6) * 0.13, 1.14, tz + Math.sin(n * 1.6) * 0.13, 0.3);
      }
    }
  const light = new THREE.PointLight(0xffb870, 180, 40);
  light.position.set(x, 6, z);
  scene.add(light);
}

function library(g, scene) {
  const { x, z, w, d } = LIBRARY;
  const face = x + w / 2, stone = 0xd9cdb4, dark = 0x3b2416, gold = 0xffc54d;
  box(g, 0x7a5232, w, 0.1, d, x, 0.05, z, 0.12);
  box(g, 0x14506b, 7, 0.02, 5, x, 0.11, z, 0.2);
  solid(g, stone, 0.6, 6, d, x - w / 2, z);
  solid(g, stone, w, 6, 0.6, x, z - d / 2);
  solid(g, stone, w, 6, 0.6, x, z + d / 2);
  const part = d / 2 - 1.8;
  for (const s of [-1, 1]) {
    const cz = z + s * (1.8 + part / 2);
    solid(g, stone, 0.6, 6, part, face, cz);
    for (const o of [-1.2, 1.2]) window_(g, face + 0.3, 2.5, cz + o, 1, true, 0xf4ead6);
  }
  // колоннада и фронтон
  for (const cz of [-6.2, -2.3, 2.3, 6.2]) {
    shape(g, new THREE.CylinderGeometry(0.34, 0.42, 5.6, 14), 0xf4ead6, face + 1.1, 2.8, z + cz);
    box(g, 0xf4ead6, 0.95, 0.25, 0.95, face + 1.1, 5.7, z + cz);
    collide(face + 1.1, z + cz, 0.7, 0.7);
  }
  box(g, 0xf4ead6, 2.2, 0.7, d + 0.8, face + 0.6, 6.15, z);
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.4, 0), new THREE.Vector2(d / 2 + 0.4, 0), new THREE.Vector2(0, 2.4)]);
  const pediment = shape(g, new THREE.ExtrudeGeometry(tri, { depth: 0.7, bevelEnabled: false }), stone, face + 0.6, 6.5, z);
  pediment.rotation.y = Math.PI / 2;
  sign(scene, 'КІТАПХАНА · БИБЛИОТЕКА', 9, 1, face + 1.34, 7.05, z, Math.PI / 2, '#ffd479');
  frieze(scene, d, 0.55, face + 1.72, 6.15, z, Math.PI / 2, '#14506b');
  box(g, 0xbfb29a, 1.6, 0.1, 4.4, face + 1.1, 0.05, z);
  // книжные шкафы вдоль трёх стен
  const spines = [0x9c2436, 0x1f6f8b, 0x2f7d4f, 0xb7791f, 0x5b3f8c, 0xd8cba8];
  const shelf = (cx, cz, along) => {
    collide(cx, cz, along ? 0.6 : 3, along ? 3 : 0.6);
    box(g, dark, along ? 0.55 : 3, 3.6, along ? 3 : 0.55, cx, 1.8, cz);
    for (let row = 0; row < 4; row++) {
      let p = -1.35;
      for (let i = 0; p < 1.3; i++) {
        const bw = 0.1 + ((i * 7 + row * 3) % 5) * 0.025, bh = 0.55 + ((i * 5 + row) % 4) * 0.06;
        const color = spines[(i * 5 + row * 2) % spines.length];
        const y = 0.35 + row * 0.85 + bh / 2;
        if (along) box(g, color, 0.1, bh, bw, cx + (cx < x ? 0.3 : -0.3), y, cz + p, 0.12);
        else box(g, color, bw, bh, 0.1, cx + p, y, cz + (cz < z ? 0.3 : -0.3), 0.12);
        p += bw + 0.02;
      }
    }
  };
  for (const cz of [z - 4.6, z + 4.6]) shelf(x - w / 2 + 0.6, cz, true);
  for (const cx of [x - 4, x, x + 4]) {
    shelf(cx, z - d / 2 + 0.6, false);
    shelf(cx, z + d / 2 - 0.6, false);
  }
  // аналой с раскрытой книгой
  solid(g, dark, 0.7, 1.1, 0.9, READING.x, READING.z);
  for (const s of [-1, 1]) {
    const page = box(g, 0xfff8e6, 0.55, 0.05, 0.42, READING.x + 0.05, 1.17, READING.z + s * 0.22, 0.35);
    page.rotation.x = -s * 0.14;
  }
  sign(scene, 'Абай Құнанбайұлы', 5.4, 0.9, x - w / 2 + 0.33, 4.6, z, Math.PI / 2, '#ffd479', '#2a1a10');
  // столы для чтения
  for (const s of [-1, 1]) {
    const tz = z + s * 2.9;
    solid(g, 0x5c3a22, 2.6, 0.85, 1.2, x + 1, tz);
    shape(g, new THREE.ConeGeometry(0.32, 0.28, 12), 0x2f7d4f, x + 1, 1.4, tz, 0.6);
    box(g, gold, 0.06, 0.45, 0.06, x + 1, 1.07, tz);
    box(g, 0xfff8e6, 0.5, 0.05, 0.36, x + 0.3, 0.9, tz, 0.3);
  }
  const light = new THREE.PointLight(0xffdca8, 90, 26);
  light.position.set(x, 5, z);
  scene.add(light);
}

function yurt(g, x, z) {
  collide(x, z, 5.4, 5.4);
  shape(g, new THREE.CylinderGeometry(3, 3, 2.2, 24), 0xf2ead8, x, 1.1, z, 0.12);
  shape(g, new THREE.ConeGeometry(3.15, 1.9, 24), 0xe8ddc4, x, 3.15, z, 0.12);
  shape(g, new THREE.CylinderGeometry(3.04, 3.04, 0.35, 24), 0x9c2436, x, 2.05, z, 0.25);
  const top = shape(g, new THREE.TorusGeometry(0.55, 0.1, 8, 20), 0xffc54d, x, 4.05, z, 0.6);
  top.rotation.x = Math.PI / 2;
  box(g, 0x6e1e2a, 0.2, 1.8, 1.3, x - 3, 0.9, z, 0.2);
  box(g, 0xffc54d, 0.1, 1.95, 0.12, x - 3.05, 0.97, z - 0.72, 0.5);
  box(g, 0xffc54d, 0.1, 1.95, 0.12, x - 3.05, 0.97, z + 0.72, 0.5);
}

function tree(g, x, z, i) {
  collide(x, z, 0.6, 0.6);
  shape(g, new THREE.CylinderGeometry(0.2, 0.32, 2.4, 8), 0x5a3a26, x, 1.2, z);
  const green = i % 3 ? 0x2c7a4b : 0x3c9460;
  for (const [dx, dy, dz, r] of [[0, 3.3, 0, 1.45], [0.8, 2.9, 0.3, 0.95], [-0.7, 3.0, -0.4, 1.0], [0.1, 4.3, 0.1, 1.0]])
    shape(g, new THREE.IcosahedronGeometry(r, 1), green, x + dx, dy, z + dz, 0.06);
}

// Склеивает неподвижные детали одного материала: телефону легче рисовать
function merge(group, scene) {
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

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x0b0e22);
  scene.fog = new THREE.Fog(0x0b0e22, 55, 140);
  scene.add(new THREE.HemisphereLight(0x8fa2ff, 0x2a1c30, 1.5));
  const moon = new THREE.DirectionalLight(0xbfcaff, 0.9);
  moon.position.set(20, 40, 10);
  scene.add(moon);

  const g = new THREE.Group();
  box(g, 0x252a3e, 130, 0.1, 130, 0, -0.06, 0);
  box(g, 0x1a1d2b, 9, 0.02, 100, 0, 0.01, 30);
  for (let z = -16; z < 60; z += 6) box(g, 0xe8e8c0, 0.22, 0.02, 2.4, 0, 0.03, z, 0.5);
  for (const s of [-1, 1]) {
    box(g, 0x4a4f68, 2.4, 0.04, 100, s * 5.8, 0.02, 30);
    box(g, 0x8a8fa8, 0.2, 0.1, 100, s * 4.55, 0.05, 30);
  }
  for (let z = -18.5; z < -16; z += 0.9) box(g, 0xe8e8e0, 9, 0.02, 0.45, 0, 0.035, z, 0.35); // переход

  hall(g, scene);
  library(g, scene);
  cinema(g, scene);
  club(g, scene);

  // Парк справа от дороги
  box(g, 0x1f4a33, 32, 0.04, 62, 23, 0.02, 17);
  box(g, 0x6b6250, 22, 0.02, 2, 18, 0.05, 14);
  for (let i = 0; i < 20; i++) {
    const x = 12 + ((i * 11) % 24), z = -11 + ((i * 17) % 55);
    if (Math.abs(z - 14) < 4 || (x > 17 && x < 29 && z > 20 && z < 34)) continue;
    tree(g, x, z, i);
  }
  yurt(g, 23, 27);
  for (let i = 0; i < 70; i++) {
    const x = 10 + ((i * 13) % 26), z = -12 + ((i * 29) % 58);
    shape(g, new THREE.IcosahedronGeometry(0.13, 0), [0xff5c7a, 0xffd54f, 0xc084fc, 0xffffff][i % 4], x, 0.14, z, 0.5);
  }
  for (const z of [-4, 8, 20, 32]) {
    const b = new THREE.Group();
    b.position.set(8.5, 0, z);
    b.rotation.y = -Math.PI / 2;
    for (let k = 0; k < 3; k++) box(b, 0x8a5a32, 2.6, 0.08, 0.22, 0, 0.55, -0.26 + k * 0.27);
    for (let k = 0; k < 2; k++) box(b, 0x8a5a32, 2.6, 0.22, 0.08, 0, 0.9 + k * 0.3, -0.4);
    for (const s of [-1.1, 1.1]) {
      box(b, 0x222233, 0.12, 0.55, 0.75, s, 0.27, 0);
      box(b, 0x222233, 0.12, 0.8, 0.1, s, 0.9, -0.46);
    }
    g.add(b);
    benches.push({ x: 8.5, z, ry: -Math.PI / 2 });
  }
  for (let z = -14; z <= 52; z += 13)
    for (const x of [-6.6, 6.6]) {
      shape(g, new THREE.CylinderGeometry(0.07, 0.12, 4.2, 8), 0x555a70, x, 2.1, z);
      box(g, 0x555a70, 0.9, 0.1, 0.1, x - Math.sign(x) * 0.4, 4.2, z);
      shape(g, new THREE.SphereGeometry(0.24, 10, 8), 0xffe2a0, x - Math.sign(x) * 0.8, 4.05, z, 1);
    }
  // дальний силуэт города
  for (let i = 0; i < 26; i++) {
    const x = -62 + i * 5, h = 9 + ((i * 7) % 13);
    for (const z of [-56, 62]) {
      box(g, 0x171b36, 4.2, h, 3, x, h / 2, z);
      for (let k = 0; k < 4; k++)
        box(g, 0xffd68a, 0.5, 0.6, 0.1, x - 1.2 + ((i + k) % 3), 2 + ((k * 5 + i) % (h - 2)), z - Math.sign(z) * 1.55, 0.7);
    }
  }
  merge(g, scene);

  const stars = new Float32Array(900);
  for (let i = 0; i < stars.length; i += 3) {
    stars.set([(Math.random() - 0.5) * 200, 25 + Math.random() * 40, (Math.random() - 0.5) * 200], i);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  moonDisc.position.set(45, 55, -90);
  scene.add(moonDisc);
}

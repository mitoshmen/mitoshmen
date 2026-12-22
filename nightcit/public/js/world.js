import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawHorns } from './textures.js';
import { daylight, sunElevation } from './astana.js';

export const colliders = []; // {x1,x2,z1,z2}
export const benches = [];   // {x,z,ry}
export const HALL = { x: 0, z: -30, w: 26, d: 20 };
export const LIBRARY = { x: -19, z: -4, w: 14, d: 14 };
export const READING = { x: -23, z: -4 }; // аналой с книгой
export const CLUB = { x: -19, z: 36, w: 14, d: 14 };
export const RINK = { x: 23, z: 2, rx: 11, rz: 9 };
export const onRink = (x, z) => ((x - RINK.x) / RINK.rx) ** 2 + ((z - RINK.z) / RINK.rz) ** 2 < 1;

const glows = []; // материалы, которые гаснут днём
const doors = []; // створки, которые открываются перед игроком
const animated = []; // то, что движется само

const mats = new Map();
const mat = (color, glow = 0) => {
  const key = color + ':' + glow;
  if (!mats.has(key)) {
    mats.set(key, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow }));
    if (glow) glows.push({ material: mats.get(key), glow });
  }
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

// Двустворчатая дверь: петли по краям проёма, створки уходят внутрь
function door(scene, x, z, width, height, alongZ, inward, color = 0x6b3a22) {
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
  const b = { x: -17, z: 16, w: 10, h: 10, d: 12, wall: 0xb23a6e, trim: 0xffe3b0, accent: 0xff5ca8, name: 'КИНОТЕАТР · скоро' };
  building(g, scene, b);
  const face = b.x + b.w / 2;
  for (let o = -2.1; o <= 2.15; o += 0.42) box(g, 0xfff2b0, 0.14, 0.14, 0.14, face + 1.42, 3.55, b.z + o, 1);
  for (const s of [-1, 1]) {
    box(g, 0xffe3b0, 0.1, 2.5, 1.8, face + 0.03, 2.1, b.z + s * 3.9);
    box(g, s < 0 ? 0x1e90ff : 0xff7a1a, 0.06, 2.2, 1.5, face + 0.1, 2.1, b.z + s * 3.9, 0.55);
  }
  box(g, 0xffffff, b.w + 0.7, 0.18, b.d + 0.7, b.x, b.h + 0.43, b.z); // снег на крыше
}

function club(g, scene) {
  const { x, z, w, d } = CLUB;
  const face = x + w / 2, wall = 0x3b2a78;
  box(g, 0x14122a, w, 0.1, d, x, 0.05, z);
  solid(g, wall, 0.6, 6, d, x - w / 2, z);
  solid(g, wall, w, 6, 0.6, x, z - d / 2);
  solid(g, wall, w, 6, 0.6, x, z + d / 2);
  const part = d / 2 - 1.6;
  for (const s of [-1, 1]) {
    const cz = z + s * (1.6 + part / 2);
    solid(g, wall, 0.6, 6, part, face, cz);
    [0xff2fd0, 0x22e0ff, 0x9d5cff].forEach((c, i) => box(g, c, 0.12, 4.4, 0.14, face + 0.36, 2.6, z + s * (2.3 + i * 1.3), 1));
  }
  box(g, wall, 0.8, 1.8, d, face, 5.3, z);
  box(g, 0xffffff, 1, 0.2, d + 0.2, face, 6.3, z);
  for (const [i, c] of [0xff2fd0, 0x22e0ff].entries()) box(g, c, 0.1, 0.1, d, face + 0.45, 4.45 + i * 1.7, z, 1);
  sign(scene, 'ASTANA NIGHT CLUB', 8, 1.2, face + 0.46, 5.35, z, Math.PI / 2, '#ff6fe0', '#140b2e');
  door(scene, face, z, 3.2, 4.3, true, -1, 0x241a52);

  // танцпол из цветных плиток
  const colors = [0xff2fd0, 0x22e0ff, 0x9d5cff, 0xffd23f];
  const tiles = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  for (let i = 0; i < 6; i++)
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(boxGeo, tiles[(i + k) % 4]);
      m.scale.set(1.15, 0.03, 1.15);
      m.position.set(x - 3 + i * 1.22, 0.12, z - 3.05 + k * 1.22);
      scene.add(m);
    }
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x445577 }));
  ball.position.set(x, 5, z);
  scene.add(ball);
  const lamp = new THREE.PointLight(0xff4fd8, 60, 22);
  lamp.position.set(x, 4.2, z);
  scene.add(lamp);
  animated.push((t) => {
    tiles.forEach((m, i) => m.color.setHex(colors[(i + Math.floor(t * 2)) % 4]).multiplyScalar(0.75));
    ball.rotation.y = t;
    lamp.color.setHex(colors[Math.floor(t * 2) % 4]);
  });

  // пульт диджея и колонки
  solid(g, 0x22223a, 1, 1.1, 3, x - w / 2 + 1.2, z);
  box(g, 0x22e0ff, 0.06, 0.5, 2.6, x - w / 2 + 1.73, 0.6, z, 1);
  for (const s of [-1, 1]) {
    box(g, 0x1a1a1a, 0.9, 2.2, 0.9, x - w / 2 + 0.8, 1.1, z + s * 2.4);
    for (const y of [0.6, 1.5]) box(g, 0x666680, 0.06, 0.6, 0.6, x - w / 2 + 1.27, y, z + s * 2.4);
  }
  // VIP-зона: подиум, диваны и столбики с канатом
  const vz = z + d / 2 - 2.2;
  box(g, 0x5a1035, 9, 0.16, 3.4, x - 1, 0.14, vz, 0.3);
  for (const cx of [x - 4, x + 0.6]) {
    solid(g, 0xc2185b, 3, 0.55, 0.9, cx, vz + 1.1);
    box(g, 0xc2185b, 3, 0.8, 0.3, cx, 0.95, vz + 1.45, 0.15);
    solid(g, 0xffc54d, 1.1, 0.5, 0.7, cx, vz - 0.2);
  }
  for (let i = 0; i <= 4; i++) box(g, 0xffc54d, 0.1, 1, 0.1, x - 5.5 + i * 2.25, 0.5, vz - 1.7, 0.4);
  for (const i of [0, 1, 3]) box(g, 0xb3123f, 2.25, 0.07, 0.07, x - 4.375 + i * 2.25, 0.9, vz - 1.7, 0.35);
  sign(scene, 'VIP', 1.8, 0.9, x - 1, 3.6, z + d / 2 - 0.32, Math.PI, '#ffd23f', '#3a0a22');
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
  door(scene, x, front, 6, 4.2, false, -1, 0x7a1f2b);
  // голубые купола по углам
  for (const s of [-1, 1]) {
    const dx = x + s * (w / 2 - 1.6);
    shape(g, new THREE.CylinderGeometry(1.2, 1.3, 1, 20), wall, dx, 6.5, front - 1);
    shape(g, new THREE.SphereGeometry(1.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x1fa3d8, dx, 7, front - 1, 0.2);
    shape(g, new THREE.ConeGeometry(0.14, 0.9, 8), gold, dx, 8.6, front - 1, 0.6);
    box(g, 0xffffff, w / 2 - 3, 0.16, 0.9, x + s * (w / 4 + 1.5), 6.08, front);
  }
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
  door(scene, face, z, 3.6, 4.2, true, -1, 0x5c3a22);
  box(g, stone, 0.6, 1.8, 3.6, face, 5.1, z);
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
  shape(g, new THREE.ConeGeometry(3.15, 1.9, 24), 0xffffff, x, 3.15, z, 0.12);
  shape(g, new THREE.CylinderGeometry(3.04, 3.04, 0.35, 24), 0x9c2436, x, 2.05, z, 0.25);
  const top = shape(g, new THREE.TorusGeometry(0.55, 0.1, 8, 20), 0xffc54d, x, 4.05, z, 0.6);
  top.rotation.x = Math.PI / 2;
  box(g, 0x6e1e2a, 0.2, 1.8, 1.3, x - 3, 0.9, z, 0.2);
  box(g, 0xffc54d, 0.1, 1.95, 0.12, x - 3.05, 0.97, z - 0.72, 0.5);
  box(g, 0xffc54d, 0.1, 1.95, 0.12, x - 3.05, 0.97, z + 0.72, 0.5);
}

function tree(g, x, z, i) {
  collide(x, z, 0.6, 0.6);
  shape(g, new THREE.CylinderGeometry(0.2, 0.32, 1.4, 8), 0x5a3a26, x, 0.7, z);
  const green = i % 2 ? 0x1f7a4a : 0x2e9e5b;
  for (let k = 0; k < 3; k++) {
    shape(g, new THREE.ConeGeometry(1.7 - k * 0.38, 1.6, 10), green, x, 1.9 + k * 0.95, z, 0.05);
    shape(g, new THREE.ConeGeometry((1.7 - k * 0.38) * 0.62, 0.72, 10), 0xf4f9ff, x, 2.36 + k * 0.95, z, 0.1);
  }
}

// Новогодняя ёлка с игрушками и гирляндой
function shyrsha(g, scene, x, z) {
  collide(x, z, 3, 3);
  for (let k = 0; k < 5; k++) shape(g, new THREE.ConeGeometry(3 - k * 0.48, 2.2, 16), 0x14804a, x, 1.7 + k * 1.25, z, 0.12);
  const colors = [0xff3b5c, 0xffd23f, 0x22e0ff, 0xff8a1f];
  const bulbs = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const ball = new THREE.SphereGeometry(0.16, 8, 6);
  const byColor = colors.map(() => []);
  for (let i = 0; i < 90; i++) {
    const t = i / 90, a = i * 0.83, r = 2.9 * (1 - t) + 0.25;
    byColor[i % 4].push(ball.clone().translate(x + Math.cos(a) * r, 1.1 + t * 6, z + Math.sin(a) * r));
  }
  byColor.forEach((list, i) => scene.add(new THREE.Mesh(mergeGeometries(list), bulbs[i])));
  const star = shape(g, new THREE.OctahedronGeometry(0.55), 0xffd23f, x, 8.1, z, 1);
  star.scale.y = 1.4;
  animated.push((t) => bulbs.forEach((m, i) => m.color.setHex(colors[(i + Math.floor(t * 1.5)) % 4])));
}

// Достопримечательности Астаны на горизонте (стилизованные)
function landmarks(g) {
  // Байтерек
  const bx = 0, bz = -68;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rib = box(g, 0xf4f7ff, 0.35, 21, 0.35, bx + Math.cos(a) * 2.4, 10.4, bz + Math.sin(a) * 2.4, 0.3);
    rib.rotation.set(-Math.sin(a) * 0.09, 0, Math.cos(a) * 0.09);
  }
  shape(g, new THREE.CylinderGeometry(1, 1.6, 20, 12), 0xdfe6f5, bx, 10, bz, 0.2);
  shape(g, new THREE.SphereGeometry(4, 24, 18), 0xffb31f, bx, 24, bz, 0.8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const petal = box(g, 0xf4f7ff, 0.3, 6, 0.3, bx + Math.cos(a) * 3.9, 22.5, bz + Math.sin(a) * 3.9, 0.4);
    petal.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
  }
  // Хан Шатыр: наклонный шатёр
  const tent = shape(g, new THREE.ConeGeometry(12, 20, 28, 1, true), 0x7fd4ff, -38, 9.5, -66, 0.35);
  tent.rotation.z = 0.14;
  shape(g, new THREE.CylinderGeometry(0.12, 0.12, 9, 6), 0xf4f7ff, -40.6, 22.5, -66, 0.4);
  // Дворец с голубым куполом и золотым шпилем
  box(g, 0xf1f4fb, 16, 7, 6, 36, 3.5, -68, 0.15);
  for (let i = 0; i < 9; i++) box(g, 0xcfd8ee, 0.6, 6, 0.4, 29 + i * 1.75, 3.2, -64.8, 0.2);
  shape(g, new THREE.SphereGeometry(4.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0x1f8fe0, 36, 7, -68, 0.35);
  shape(g, new THREE.ConeGeometry(0.3, 6, 8), 0xffc54d, 36, 14, -68, 0.8);
  // Пирамида Мира и Согласия
  const pyramid = shape(g, new THREE.ConeGeometry(9, 14, 4), 0x9be7d8, 55, 7, -40, 0.3);
  pyramid.rotation.y = Math.PI / 4;
}

function rink(g, scene) {
  const { x, z, rx, rz } = RINK;
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.08, metalness: 0.25, emissive: 0x0b3a55 }));
  ice.rotation.x = -Math.PI / 2;
  ice.scale.set(rx, rz, 1);
  ice.position.set(x, 0.07, z);
  scene.add(ice);
  const colors = [0xe53950, 0xffffff];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    if (Math.cos(a) < -0.93) continue; // вход со стороны дороги
    const px = x + Math.cos(a) * (rx + 0.3), pz = z + Math.sin(a) * (rz + 0.3);
    const next = (i + 1) / 40 * Math.PI * 2;
    const len = Math.hypot(Math.cos(next) * rx - Math.cos(a) * rx, Math.sin(next) * rz - Math.sin(a) * rz);
    const board = box(g, colors[i % 2], 0.18, 0.5, len * 1.05, px, 0.25, pz, 0.15);
    board.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz);
  }
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const px = x + s * rx * 0.85, pz = z + t * rz * 0.85;
      shape(g, new THREE.CylinderGeometry(0.1, 0.14, 5, 8), 0x8892b8, px, 2.5, pz);
      shape(g, new THREE.SphereGeometry(0.35, 10, 8), 0xdff3ff, px, 5.1, pz, 1);
    }
  sign(scene, 'МҰЗ АЙДЫНЫ · КАТОК', 6, 0.9, x, 2.2, z - rz - 0.8, 0, '#9fe8ff', '#0b2e4a');
  for (const s of [-3.1, 3.1]) box(g, 0x8892b8, 0.15, 2.4, 0.15, x + s, 1.2, z - rz - 0.82);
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
  scene.fog = new THREE.Fog(0x0b0e22, 60, 170);
  const hemi = new THREE.HemisphereLight(0x8fa2ff, 0x2a1c30, 1.5);
  const sun = new THREE.DirectionalLight(0xbfcaff, 0.9);
  sun.position.set(20, 40, 25);
  scene.add(hemi, sun);

  const g = new THREE.Group();
  box(g, 0xdfe8f7, 150, 0.1, 150, 0, -0.06, 0); // снег
  box(g, 0x3a4054, 9, 0.02, 100, 0, 0.01, 30);
  for (let z = -16; z < 60; z += 6) box(g, 0xffd23f, 0.22, 0.02, 2.4, 0, 0.03, z, 0.3);
  for (const s of [-1, 1]) {
    box(g, 0xb9c3da, 2.4, 0.04, 100, s * 5.8, 0.02, 30);
    box(g, 0xffffff, 0.5, 0.22, 100, s * 4.6, 0.11, 30); // сугроб у бордюра
  }
  for (let z = -18.5; z < -16; z += 0.9) box(g, 0xf4f4ee, 9, 0.02, 0.45, 0, 0.035, z, 0.2); // переход

  hall(g, scene);
  library(g, scene);
  cinema(g, scene);
  club(g, scene);
  rink(g, scene);
  shyrsha(g, scene, -9.5, -13);
  landmarks(g);

  // Парк справа от дороги
  box(g, 0xb9c3da, 22, 0.02, 2, 18, 0.05, 14);
  for (let i = 0; i < 26; i++) {
    const x = 11 + ((i * 11) % 27), z = -13 + ((i * 17) % 57);
    const inRink = ((x - RINK.x) / (RINK.rx + 2.5)) ** 2 + ((z - RINK.z) / (RINK.rz + 2.5)) ** 2 < 1;
    if (inRink || Math.abs(z - 14) < 3 || (x > 17 && x < 29 && z > 20 && z < 34)) continue;
    tree(g, x, z, i);
  }
  yurt(g, 23, 27);
  for (let i = 0; i < 40; i++) {
    const x = 10 + ((i * 13) % 28), z = 16 + ((i * 29) % 34);
    shape(g, new THREE.SphereGeometry(0.3 + (i % 4) * 0.12, 8, 5), 0xf4f9ff, x, 0.02, z, 0.08);
  }
  for (const z of [-4, 8, 20, 32]) {
    const b = new THREE.Group();
    b.position.set(8.5, 0, z);
    b.rotation.y = -Math.PI / 2;
    for (let k = 0; k < 3; k++) box(b, 0xb5722f, 2.6, 0.08, 0.22, 0, 0.55, -0.26 + k * 0.27);
    for (let k = 0; k < 2; k++) box(b, 0xb5722f, 2.6, 0.22, 0.08, 0, 0.9 + k * 0.3, -0.4);
    for (const s of [-1.1, 1.1]) {
      box(b, 0x222233, 0.12, 0.55, 0.75, s, 0.27, 0);
      box(b, 0x222233, 0.12, 0.8, 0.1, s, 0.9, -0.46);
    }
    g.add(b);
    benches.push({ x: 8.5, z, ry: -Math.PI / 2 });
  }
  for (let z = -14; z <= 52; z += 13) {
    for (const x of [-6.6, 6.6]) {
      shape(g, new THREE.CylinderGeometry(0.07, 0.12, 4.2, 8), 0x555a70, x, 2.1, z);
      box(g, 0x555a70, 0.9, 0.1, 0.1, x - Math.sign(x) * 0.4, 4.2, z);
      shape(g, new THREE.SphereGeometry(0.24, 10, 8), 0xffe2a0, x - Math.sign(x) * 0.8, 4.05, z, 1);
    }
    // гирлянда над улицей
    for (let i = 0; i <= 20; i++) {
      const x = -6.6 + i * 0.66;
      box(g, [0xff3b5c, 0xffd23f, 0x22e0ff, 0x6dff8a][i % 4], 0.13, 0.18, 0.13, x, 4.6 - Math.sin((i / 20) * Math.PI) * 0.7, z, 1);
    }
  }
  // дальние дома
  for (let i = 0; i < 26; i++) {
    const x = -62 + i * 5, h = 8 + ((i * 7) % 11);
    for (const z of [-82, 66]) {
      box(g, [0x4a5a8a, 0x6a4a86, 0x3f6f86, 0x8a5a6a][i % 4], 4.2, h, 3, x, h / 2, z);
      box(g, 0xffffff, 4.3, 0.2, 3.1, x, h + 0.1, z);
      for (let k = 0; k < 6; k++)
        box(g, 0xffd68a, 0.6, 0.7, 0.1, x - 1.3 + ((i + k) % 3) * 1.2, 2 + ((k * 5 + i) % (h - 2)), z - Math.sign(z) * 1.55, 0.7);
    }
  }
  merge(g, scene);

  const points = (count, place, material) => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) array.set(place(), i * 3);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(array, 3));
    const cloud = new THREE.Points(geo, material);
    cloud.frustumCulled = false;
    scene.add(cloud);
    return cloud;
  };
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false, transparent: true });
  points(300, () => [(Math.random() - 0.5) * 240, 40 + Math.random() * 45, (Math.random() - 0.5) * 240], starMat);
  const disc = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  scene.add(disc);

  // мягкие круглые снежинки
  const dot = canvasTexture(64, 64, (c) => {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });
  const AREA = 44, HEIGHT = 18;
  const snow = points(1600, () => [(Math.random() - 0.5) * AREA, Math.random() * HEIGHT, (Math.random() - 0.5) * AREA],
    new THREE.PointsMaterial({ map: dot, size: 0.16, transparent: true, depthWrite: false }));
  const flakes = snow.geometry.attributes.position;
  const wrap = (v, c) => c + ((((v - c + AREA / 2) % AREA) + AREA) % AREA) - AREA / 2;
  // внутри зданий снег не идёт
  const indoors = (x, z) => [HALL, LIBRARY, CLUB].some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);

  const night = { sky: new THREE.Color(0x0d1233), hemi: new THREE.Color(0x93a6ff), ground: new THREE.Color(0x3a2a55), sun: new THREE.Color(0xc4d2ff) };
  const day = { sky: new THREE.Color(0x86c9ff), hemi: new THREE.Color(0xeaf4ff), ground: new THREE.Color(0xb9c4dd), sun: new THREE.Color(0xfff1d0) };
  const dusk = new THREE.Color(0xff8a5c);
  let lit = -1;

  function setTime(date) {
    const d = daylight(date);
    const glowOfDusk = Math.max(0, 1 - Math.abs(sunElevation(date) - 1) / 9);
    scene.background.lerpColors(night.sky, day.sky, d).lerp(dusk, glowOfDusk * 0.55);
    scene.fog.color.copy(scene.background);
    hemi.color.lerpColors(night.hemi, day.hemi, d);
    hemi.groundColor.lerpColors(night.ground, day.ground, d);
    hemi.intensity = 1.5 + d * 0.4;
    sun.color.lerpColors(night.sun, day.sun, d).lerp(dusk, glowOfDusk * 0.6);
    sun.intensity = 0.6 + d * 1.1;
    starMat.opacity = 1 - d;
    disc.material.color.setHex(d > 0.5 ? 0xffe27a : 0xfff4d6);
    disc.position.set(45, d > 0.5 ? 20 + sunElevation(date) : 55, -100);
    if (Math.abs(d - lit) > 0.01) {
      lit = d;
      for (const { material, glow } of glows) material.emissiveIntensity = glow * (1 - d * 0.85);
    }
  }

  function update(dt, t, camera, people) {
    for (const d of doors) {
      const near = people.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < 4.5);
      d.pivot.rotation.y += ((near ? d.turn : 0) - d.pivot.rotation.y) * Math.min(1, dt * 4);
    }
    animated.forEach((fn) => fn(t));
    const c = camera.position;
    for (let i = 0; i < flakes.count; i++) {
      let x = flakes.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.4, y = flakes.getY(i) - dt * (0.9 + (i % 5) * 0.16), z = flakes.getZ(i);
      if (y < 0) y += HEIGHT;
      x = wrap(x, c.x);
      z = wrap(z, c.z);
      if (indoors(x, z) && y < 7) y += 7;
      flakes.setXYZ(i, x, y, z);
    }
    flakes.needsUpdate = true;
  }

  return { setTime, update };
}

// Зимний парк: гирлянды шатром, золотая ёлка, каток с ажурной оградой, пряничный домик, ярмарка
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, animated, benches, box, canvasTexture, collide, lamp, shape, sign, solid } from '../kit.js';

export const RINK = { x: 23, z: 2, rx: 11, rz: 9 };
export const onRink = (x, z) => ((x - RINK.x) / RINK.rx) ** 2 + ((z - RINK.z) / RINK.rz) ** 2 < 1;

const GOLD = 0xffc54d, PATH_Z = 14;
const warm = []; // точки всех гирлянд, рисуются одним облаком

const bulbs = (ax, ay, az, bx, by, bz, n, sag = 0) => {
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    warm.push(ax + (bx - ax) * t, ay + (by - ay) * t - Math.sin(t * Math.PI) * sag, az + (bz - az) * t);
  }
};
const glowBox = (g, color, w, h, d, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), lamp(color), x, y, z);

function goldenTree(g, x, z, height, radius) {
  collide(x, z, radius * 1.3, radius * 1.3);
  shape(g, new THREE.ConeGeometry(radius * 0.8, height * 0.95, 16), 0x1d5c34, x, height / 2, z, 0.1);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    bulbs(x + Math.cos(a) * radius, 0.4, z + Math.sin(a) * radius, x, height, z, 34);
  }
  // красные ленты по спирали
  const ribbon = [];
  for (let i = 0; i <= 160; i++) {
    const t = i / 160, a = t * Math.PI * 9, r = radius * (1 - t) + 0.15;
    ribbon.push(new THREE.Vector3(x + Math.cos(a) * r, 0.5 + t * (height - 1), z + Math.sin(a) * r));
  }
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribbon), 200, 0.07, 5), lamp(0xff3b4e));
  add(g, new THREE.OctahedronGeometry(0.5), lamp(0xfff0a0), x, height + 0.4, z).scale.y = 1.5;
}

function rink(g, scene) {
  const { x, z, rx, rz } = RINK;
  const ice = add(scene, new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.08, metalness: 0.25, emissive: 0x14425a }), x, 0.07, z);
  ice.rotation.x = -Math.PI / 2;
  ice.scale.set(rx, rz, 1);
  // ажурная ограда с арками
  const arch = new THREE.TorusGeometry(0.62, 0.05, 6, 14, Math.PI);
  const N = 44;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    if (Math.cos(a) < -0.93) continue; // вход со стороны дороги
    const px = x + Math.cos(a) * (rx + 0.3), pz = z + Math.sin(a) * (rz + 0.3);
    const ry = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz);
    box(g, 0xf4ead6, 0.12, 0.55, 1.5, px, 0.3, pz, 0.3).rotation.y = ry;
    add(g, arch, lamp(0xffd98a), px, 0.62, pz).rotation.y = ry + Math.PI / 2;
    box(g, GOLD, 0.1, 1.45, 0.1, px, 0.75, pz, 0.6);
    warm.push(px, 1.55, pz);
  }
  // башенка в центре катка
  collide(x, z, 1, 1, 2);
  shape(g, new THREE.CylinderGeometry(0.5, 0.65, 0.7, 12), 0xf4ead6, x, 0.4, z, 0.3);
  shape(g, new THREE.CylinderGeometry(0.1, 0.1, 4.6, 8), GOLD, x, 2.9, z, 0.6);
  for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(1.8, 0.09, 0.09), lamp(0xcdf0ff), x, 5.4, z).rotation.z = (i * Math.PI) / 4;
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    bulbs(x, 5.2, z, x + Math.cos(a) * (rx + 0.3), 1.6, z + Math.sin(a) * (rz + 0.3), 22, 1.1);
  }
  sign(scene, 'МҰЗ АЙДЫНЫ · КАТОК', 6, 0.9, x, 2.6, z - rz - 0.8, 0, '#9fe8ff', '#0b2e4a');
  for (const s of [-3.1, 3.1]) box(g, 0x8892b8, 0.15, 2.8, 0.15, x + s, 1.4, z - rz - 0.82);
}

// Аллея под световым шатром
function alley(g) {
  box(g, 0xd9e8f8, 28, 0.03, 4.4, 23, 0.06, PATH_Z);
  const poles = [10, 16, 22, 28, 34];
  for (const px of poles)
    for (const s of [-1, 1]) {
      shape(g, new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8), GOLD, px, 2.2, PATH_Z + s * 2.5, 0.5);
      add(g, new THREE.SphereGeometry(0.16, 8, 6), lamp(0xfff0b0), px, 4.45, PATH_Z + s * 2.5);
    }
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    for (let o = -2.5; o <= 2.5; o += 0.62) bulbs(a, 4.4 + (2.5 - Math.abs(o)) * 0.45, PATH_Z + o, b, 4.4 + (2.5 - Math.abs(o)) * 0.45, PATH_Z + o, 20, 0.35);
    for (const s of [-1, 1]) {
      bulbs(a, 4.4, PATH_Z + s * 2.5, b, 4.4, PATH_Z + s * 2.5, 18, 0.9);
      for (const y of [0.45, 0.85]) box(g, 0xa8713a, 5.4, 0.2, 0.1, (a + b) / 2, y, PATH_Z + s * 2.55, 0.25);
    }
  }
}

function entrance(g, scene) {
  for (const o of [-3.3, -2.6, 2.6, 3.3]) {
    shape(g, new THREE.CylinderGeometry(0.22, 0.26, 4.6, 12), 0xf4f2ec, 9.6, 2.3, PATH_Z + o, 0.3);
    collide(9.6, PATH_Z + o, 0.45, 0.45);
  }
  box(g, 0xf4f2ec, 0.8, 0.5, 7.6, 9.6, 4.85, PATH_Z, 0.3);
  sign(scene, 'ОРТАЛЫҚ ДЕМАЛЫС ПАРКІ', 7.4, 0.95, 9.18, 5.6, PATH_Z, -Math.PI / 2, '#ffe14d', '#15203a');
  // горы из неона над вывеской
  const peaks = [[-3.6, 6.2], [-2, 7.3], [-1, 6.6], [0.4, 7.9], [1.6, 6.7], [2.6, 7.2], [3.6, 6.2]];
  for (let i = 0; i < peaks.length - 1; i++) {
    const [z1, y1] = peaks[i], [z2, y2] = peaks[i + 1];
    glowBox(g, 0x8fd8ff, 0.08, 0.09, Math.hypot(z2 - z1, y2 - y1), 9.6, (y1 + y2) / 2, PATH_Z + (z1 + z2) / 2).rotation.x = -Math.atan2(y2 - y1, z2 - z1);
  }
}

function gingerbreadHouse(g, x, z) {
  collide(x, z, 3.2, 3.2);
  box(g, 0xa85a24, 3, 2.3, 3, x, 1.15, z, 0.3);
  const roof = new THREE.ConeGeometry(2.55, 1.9, 4);
  shape(g, roof, 0xf7fbff, x, 3.25, z, 0.25).rotation.y = Math.PI / 4;
  for (const [ox, oz, w, d] of [[-1.53, 0, 0.06, 0.8], [0, -1.53, 0.8, 0.06]]) {
    box(g, 0xffe39a, w, 1.3, d, x + ox, 0.65, z + oz, 0.9);
    for (const s of [-1, 1]) box(g, 0xffe39a, w, 0.6, d * 0.8 || w, x + ox + (d > w ? 0 : s), 1.4, z + oz + (d > w ? s : 0), 0.9);
  }
  for (const s of [-1.5, 1.5]) {
    bulbs(x - 1.55, 2.25, z + s, x + 1.55, 2.25, z + s, 18);
    bulbs(x + s, 2.25, z - 1.55, x + s, 2.25, z + 1.55, 18);
  }
}

function gingerbreadMan(g, x, z) {
  collide(x, z, 0.5, 1.6, 2.6);
  const dough = (geo, y, oz) => shape(g, geo, 0xc0762f, x, y, z + oz, 0.35);
  const ball = (r) => new THREE.SphereGeometry(r, 16, 12).scale(0.35, 1, 1);
  dough(ball(0.6), 2.15, 0);
  dough(ball(0.68), 1.15, 0);
  for (const s of [-1, 1]) {
    dough(ball(0.3), 1.35, s * 0.78);
    dough(ball(0.34), 0.4, s * 0.42);
    add(g, new THREE.SphereGeometry(0.07, 8, 6), lamp(0xffffff), x - 0.22, 2.3, z + s * 0.22);
  }
  for (const y of [0.95, 1.3, 1.6]) add(g, new THREE.SphereGeometry(0.09, 8, 6), lamp(0xff3b4e), x - 0.26, y, z);
  add(g, new THREE.TorusGeometry(0.22, 0.03, 6, 14, Math.PI), lamp(0xffffff), x - 0.23, 2.05, z).rotation.set(0, Math.PI / 2, Math.PI);
}

function deerAndSleigh(g, x, z) {
  collide(x, z, 6, 2.4, 1.6);
  const deer = (dx, dz) => {
    const part = (w, h, d, ox, y, oz = 0) => glowBox(g, 0xffd36a, w, h, d, dx + ox, y, dz + oz);
    part(1.1, 0.5, 0.4, 0, 1);
    part(0.22, 0.7, 0.22, -0.55, 1.4);
    part(0.5, 0.3, 0.26, -0.72, 1.82);
    for (const ox of [-0.4, 0.4]) for (const oz of [-0.14, 0.14]) part(0.1, 0.8, 0.1, ox, 0.4, oz);
    for (const s of [-0.16, 0.16]) {
      part(0.06, 0.7, 0.06, -0.6, 2.3, s);
      part(0.45, 0.06, 0.06, -0.45, 2.4, s);
      part(0.3, 0.06, 0.06, -0.72, 2.65, s);
    }
  };
  deer(x - 2.2, z - 0.55);
  deer(x - 2.2, z + 0.55);
  box(g, 0xb3121f, 2, 0.8, 1.5, x + 1.2, 0.8, z, 0.3);
  box(g, 0xb3121f, 0.3, 0.9, 1.5, x + 2.3, 1.4, z, 0.3);
  for (const s of [-0.7, 0.7]) {
    glowBox(g, 0xffd36a, 2.8, 0.09, 0.09, x + 1.1, 0.2, z + s);
    for (let i = 0; i < 3; i++) box(g, [0x1f7a4a, 0xffc54d, 0x2b5ad6][i], 0.45, 0.45, 0.45, x + 0.6 + i * 0.55, 1.4, z + s * 0.4, 0.4);
  }
}

// Аяз Ата на троне: синяя шуба, белая борода
function ayazAta(g, scene, x, z) {
  collide(x, z, 2.6, 2.2);
  box(g, 0xa81830, 0.4, 3.6, 2.4, x + 0.7, 1.8, z, 0.3);
  add(g, new THREE.TorusGeometry(1.2, 0.12, 8, 24, Math.PI), lamp(0xffd36a), x + 0.45, 3.5, z).rotation.y = Math.PI / 2;
  box(g, 0xa81830, 1.2, 0.7, 1.8, x + 0.1, 0.35, z, 0.3);
  shape(g, new THREE.ConeGeometry(0.75, 1.9, 16), 0x2350b8, x, 1.55, z, 0.3);
  shape(g, new THREE.SphereGeometry(0.3, 16, 12), 0xf0b890, x - 0.05, 2.65, z, 0.25);
  shape(g, new THREE.ConeGeometry(0.3, 0.8, 12), 0xffffff, x - 0.24, 2.2, z, 0.35).rotation.x = Math.PI;
  shape(g, new THREE.CylinderGeometry(0.34, 0.34, 0.16, 16), 0xffffff, x - 0.05, 2.9, z, 0.35);
  shape(g, new THREE.ConeGeometry(0.3, 0.55, 16), 0x2350b8, x - 0.05, 3.25, z, 0.3);
  for (const s of [-1, 1]) shape(g, new THREE.SphereGeometry(0.2, 10, 8), 0x2350b8, x - 0.3, 1.6, z + s * 0.55, 0.3);
  box(g, 0xffc54d, 0.08, 2.8, 0.08, x - 0.4, 1.5, z + 0.75, 0.6);
  add(g, new THREE.OctahedronGeometry(0.2), lamp(0xcdf0ff), x - 0.4, 3, z + 0.75);
  sign(scene, 'АЯЗ АТА', 1.9, 0.5, x + 0.46, 4.3, z, -Math.PI / 2, '#cdeaff', '#12306a');
}

// Ярмарочный домик со снежной крышей; прилавок смотрит в -X
function stall(g, scene, x, z, name) {
  solid(g, 0x9a5b2a, 2, 1.1, 3.2, x, z);
  box(g, 0x7a4420, 0.2, 2.8, 3.2, x + 0.9, 1.4, z, 0.2);
  for (const s of [-1.5, 1.5]) box(g, 0x7a4420, 0.16, 1.8, 0.16, x - 0.9, 2, z + s, 0.2);
  box(g, 0xf7fbff, 2.6, 0.28, 3.7, x, 3, z, 0.2).rotation.z = 0.12;
  box(g, 0x1f7a4a, 0.3, 0.28, 3.6, x - 1.2, 2.72, z, 0.25);
  for (let k = -3; k <= 3; k++) add(g, new THREE.SphereGeometry(0.09, 8, 6), lamp(k % 2 ? 0xff3b4e : 0xffd36a), x - 1.38, 2.72, z + k * 0.5);
  for (let k = -2; k <= 2; k++) shape(g, new THREE.SphereGeometry(0.17, 10, 8), [0xffa53b, 0xd9432f, 0xfff1c9][(k + 2) % 3], x - 0.4, 1.25, z + k * 0.55, 0.35);
  bulbs(x - 1.3, 2.6, z - 1.8, x - 1.3, 2.6, z + 1.8, 20, 0.25);
  sign(scene, name, 2.4, 0.45, x - 1.42, 3.3, z, -Math.PI / 2, '#ffe9a8', '#5a1a14');
}

function yurt(g, x, z) {
  collide(x, z, 5.4, 5.4);
  shape(g, new THREE.CylinderGeometry(3, 3, 2.2, 24), 0xf2ead8, x, 1.1, z, 0.12);
  shape(g, new THREE.ConeGeometry(3.15, 1.9, 24), 0xffffff, x, 3.15, z, 0.12);
  shape(g, new THREE.CylinderGeometry(3.04, 3.04, 0.35, 24), 0x9c2436, x, 2.05, z, 0.25);
  shape(g, new THREE.TorusGeometry(0.55, 0.1, 8, 20), GOLD, x, 4.05, z, 0.6).rotation.x = Math.PI / 2;
  box(g, 0x6e1e2a, 0.2, 1.8, 1.3, x - 3, 0.9, z, 0.2);
  for (const s of [-0.72, 0.72]) box(g, GOLD, 0.1, 1.95, 0.12, x - 3.05, 0.97, z + s, 0.5);
}

function tree(g, x, z, i) {
  collide(x, z, 0.6, 0.6);
  shape(g, new THREE.CylinderGeometry(0.2, 0.32, 1.4, 8), 0x5a3a26, x, 0.7, z);
  const green = i % 2 ? 0x1f7a4a : 0x2e9e5b;
  for (let k = 0; k < 3; k++) {
    shape(g, new THREE.ConeGeometry(1.7 - k * 0.38, 1.6, 10), green, x, 1.9 + k * 0.95, z, 0.05);
    shape(g, new THREE.ConeGeometry((1.7 - k * 0.38) * 0.62, 0.72, 10), 0xf4f9ff, x, 2.36 + k * 0.95, z, 0.1);
  }
  // часть деревьев обмотана огнями
  if (i % 3 === 0) for (let k = 0; k < 90; k++) {
    const t = k / 90, a = k * 0.7, r = 1.75 * (1 - t) + 0.15;
    warm.push(x + Math.cos(a) * r, 1.2 + t * 3.4, z + Math.sin(a) * r);
  }
}

export function park(g, scene) {
  rink(g, scene);
  alley(g);
  entrance(g, scene);
  goldenTree(g, 19, 23, 9, 3);
  goldenTree(g, -7.9, -16.6, 5.5, 1.5);
  gingerbreadHouse(g, 30, 22);
  gingerbreadMan(g, 12.5, 19);
  deerAndSleigh(g, 29, 33);
  ayazAta(g, scene, 14, 33);
  stall(g, scene, 37, 22, 'ЫСТЫҚ ШАЙ');
  stall(g, scene, 37, 28, 'БАУЫРСАҚ');
  stall(g, scene, 37, 34, 'СЫЙЛЫҚТАР');
  yurt(g, 22, 45);

  const trees = [[12, -14], [17, -13], [24, -15], [31, -13], [37, -10], [39, -3], [38, 4], [39, 10], [41, 17], [41, 40], [35, 45], [30, 50],
    [14, 49], [10, 43], [11, 26], [31, 42], [25, 39], [44, -14], [44, 28], [13, -20], [21, -22], [29, -20], [37, -18], [45, 8]];
  trees.forEach(([x, z], i) => tree(g, x, z, i));
  for (let i = 0; i < 40; i++) {
    const x = 10 + ((i * 13) % 34), z = 38 + ((i * 29) % 18);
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

  // все гирлянды одним облаком светящихся точек
  const dot = canvasTexture(64, 64, (c) => {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, '#fff8e0');
    grad.addColorStop(0.3, '#ffd36a');
    grad.addColorStop(1, 'rgba(255,170,40,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(warm, 3));
  const material = new THREE.PointsMaterial({ map: dot, size: 0.26, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(geo, material));
  animated.push((t) => (material.size = 0.26 + Math.sin(t * 3) * 0.025));
}

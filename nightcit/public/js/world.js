import * as THREE from 'three';

export const colliders = []; // {x1,x2,z1,z2}
export const benches = [];   // {x,z,ry}
export const HALL = { x: 0, z: -30, w: 26, d: 20 };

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

function solid(parent, color, w, h, d, x, z) {
  colliders.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 });
  return box(parent, color, w, h, d, x, h / 2, z);
}

export function label(text, size = 1, color = '#fff') {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  const font = 'bold 48px system-ui, sans-serif';
  g.font = font;
  cv.width = Math.ceil(g.measureText(text).width) + 32;
  cv.height = 72;
  g.font = font;
  g.fillStyle = '#000a';
  g.roundRect(0, 0, cv.width, cv.height, 18);
  g.fill();
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.fillText(text, 16, 38);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  s.scale.set((size * cv.width) / cv.height, size, 1);
  return s;
}

function building(scene, name, x, z, w, h, d, color, sign) {
  solid(scene, color, w, h, d, x, z);
  const face = x < 0 ? x + w / 2 + 0.05 : x - w / 2 - 0.05;
  for (let y = 2.2; y < h - 1; y += 2)
    for (let o = -d / 2 + 1.5; o < d / 2 - 1; o += 2.4)
      box(scene, 0xffd98a, 0.1, 1, 1.2, face, y, z + o, (y * 7 + o * 3) % 5 > 1 ? 0.9 : 0.1);
  box(scene, sign, 0.2, 0.4, d, face, h - 0.4, z, 1);
  const l = label(name, 1.3);
  l.position.set(face, h + 1.2, z);
  scene.add(l);
}

function hall(scene) {
  const { x, z, w, d } = HALL;
  const floor = box(scene, 0x6e1e2a, w, 0.1, d, x, 0.05, z, 0.25);
  floor.receiveShadow = true;
  const wall = 0xe9dcc0;
  solid(scene, wall, w, 5, 0.6, x, z - d / 2);
  solid(scene, wall, 0.6, 5, d, x - w / 2, z);
  solid(scene, wall, 0.6, 5, d, x + w / 2, z);
  for (const side of [-1, 1]) solid(scene, wall, w / 2 - 3, 5, 0.6, x + side * (w / 4 + 1.5), z + d / 2);
  box(scene, 0xffc54d, 6.6, 0.8, 0.8, x, 5.2, z + d / 2, 0.8);
  // Орнамент из ромбов на задней стене
  for (let i = -5; i <= 5; i++) {
    const r = box(scene, i % 2 ? 0x1f8fa8 : 0xffc54d, 1.1, 1.1, 0.1, x + i * 2.2, 3.6, z - d / 2 + 0.35, 0.7);
    r.rotation.z = Math.PI / 4;
  }
  box(scene, 0x3b2416, 10, 0.5, 3, x, 0.25, z - d / 2 + 2);
  for (const side of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const tx = x + side * 8, tz = z - 3 + i * 7;
      solid(scene, 0xfaf3e3, 4, 0.9, 2, tx, tz);
      for (let k = -1; k <= 1; k++) box(scene, 0xffa53b, 0.4, 0.3, 0.4, tx + k * 1.2, 1.05, tz, 0.4);
    }
  const l = label('Той-холл «Шаңырақ»', 1.6, '#ffc54d');
  l.position.set(x, 7, z + d / 2);
  scene.add(l);
  const light = new THREE.PointLight(0xffb870, 180, 40);
  light.position.set(x, 6, z);
  scene.add(light);
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x0b0e22);
  scene.fog = new THREE.Fog(0x0b0e22, 50, 130);
  scene.add(new THREE.HemisphereLight(0x8fa2ff, 0x2a1c30, 1.4));
  const moon = new THREE.DirectionalLight(0xbfcaff, 0.8);
  moon.position.set(20, 40, 10);
  scene.add(moon);

  box(scene, 0x252a3e, 130, 0.1, 130, 0, -0.06, 0);
  box(scene, 0x161925, 10, 0.02, 100, 0, 0.01, 12);
  for (let z = -16; z < 60; z += 6) box(scene, 0xe8e8c0, 0.25, 0.02, 2.4, 0, 0.03, z, 0.5);

  hall(scene);
  building(scene, 'Библиотека · скоро', -17, -4, 10, 8, 12, 0x3d4a73, 0x4ad7ff);
  building(scene, 'Кинотеатр · скоро', -17, 16, 10, 10, 12, 0x5a3566, 0xff5ca8);
  building(scene, 'Клуб · скоро', -17, 36, 10, 7, 12, 0x2e2e48, 0x9d6bff);

  // Парк справа от дороги
  box(scene, 0x1f4a33, 30, 0.04, 56, 22, 0.02, 14);
  for (let i = 0; i < 18; i++) {
    const x = 14 + ((i * 11) % 22), z = -10 + ((i * 17) % 50);
    solid(scene, 0x4a2f1d, 0.6, 2, 0.6, x, z);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 8), mat(i % 3 ? 0x2c7a4b : 0x3c9460));
    crown.position.set(x, 3.8, z);
    scene.add(crown);
  }
  for (const z of [-4, 8, 20, 32]) {
    const g = new THREE.Group();
    g.position.set(8.5, 0, z);
    g.rotation.y = -Math.PI / 2;
    box(g, 0x8a5a32, 2.6, 0.15, 0.8, 0, 0.55, 0);
    box(g, 0x8a5a32, 2.6, 0.7, 0.12, 0, 1.0, -0.4);
    for (const s of [-1.1, 1.1]) box(g, 0x222222, 0.15, 0.55, 0.7, s, 0.27, 0);
    scene.add(g);
    benches.push({ x: 8.5, z, ry: -Math.PI / 2 });
  }
  for (let z = -14; z <= 52; z += 13)
    for (const x of [-6, 6]) {
      box(scene, 0x555a70, 0.15, 4, 0.15, x, 2, z);
      box(scene, 0xffe2a0, 0.6, 0.3, 0.6, x, 4.1, z, 1);
    }

  const stars = new Float32Array(900);
  for (let i = 0; i < stars.length; i += 3) {
    stars.set([(Math.random() - 0.5) * 200, 25 + Math.random() * 40, (Math.random() - 0.5) * 200], i);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })));
}

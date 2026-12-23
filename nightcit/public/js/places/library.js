// Читальный зал при свечах: длинные столы, зелёные лампы, арочные окна в осенние горы
import * as THREE from 'three';
import { add, animated, benches, box, canvasTexture, collide, door, frieze, lamp, shape, shadow, sign, solid, window_ } from '../kit.js';
import { prop } from '../props.js';

export const LIBRARY = { x: -19, z: -4, w: 20, d: 18 };
export const READING = { x: -26.4, z: -4 }; // аналой с книгой
export const SPOTS = [READING]; // где можно читать: аналой и каждый стол

const WALL = 0x5a3524, WOOD = 0x6b3f22, DARK = 0x3b2416, GOLD = 0xffc54d;

function archedView() {
  return canvasTexture(256, 512, (g, w, h) => {
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, w / 2);
    g.arc(w / 2, w / 2, w / 2, Math.PI, 0);
    g.lineTo(w, h);
    g.clip();
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#6d7fb0');
    sky.addColorStop(0.55, '#f6b877');
    sky.addColorStop(1, '#ffd9a0');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const ridge = (color, base, peaks) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, h);
      peaks.forEach((y, i) => g.lineTo((i * w) / (peaks.length - 1), base - y));
      g.lineTo(w, h);
      g.fill();
    };
    ridge('#8a6a72', 330, [20, 90, 50, 130, 70, 40]);
    ridge('#5e4a46', 380, [50, 20, 100, 40, 80, 60]);
    for (let i = 0; i < 130; i++) {
      const x = (i * 67) % w, y = 350 + ((i * 41) % 150);
      g.fillStyle = ['#c8641e', '#e0952b', '#a8481c', '#6d7a2e', '#e8b23a'][i % 5];
      g.beginPath();
      g.moveTo(x, y - 34);
      g.lineTo(x + 13, y + 8);
      g.lineTo(x - 13, y + 8);
      g.fill();
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = '#ffdc8a';
      g.beginPath();
      g.ellipse((i * 97) % w, 60 + ((i * 53) % 210), 6, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#2a1a10';
    g.lineWidth = 8;
    for (const x of [w / 3, (2 * w) / 3]) g.strokeRect(x, 0, 0, h);
    for (const y of [w / 2, 290, 400]) g.strokeRect(0, y, w, 0);
    g.lineWidth = 18;
    g.stroke();
  });
}

function bookshelf(g, cx, cz, length, facing) {
  // facing — куда смотрят корешки по оси Z
  collide(cx, cz, length, 0.6);
  box(g, DARK, length, 6.2, 0.45, cx, 3.1, cz);
  const spines = [0x9c2436, 0x1f6f8b, 0x2f7d4f, 0xb7791f, 0x5b3f8c, 0xd8cba8, 0x8a4a24];
  for (let row = 0; row < 6; row++) {
    box(g, WOOD, length, 0.08, 0.3, cx, 0.3 + row, cz + facing * 0.3);
    let p = -length / 2 + 0.15;
    for (let i = 0; p < length / 2 - 0.25; i++) {
      const bw = 0.12 + ((i * 7 + row * 3) % 5) * 0.035, bh = 0.6 + ((i * 5 + row) % 4) * 0.07;
      box(g, spines[(i * 5 + row * 2) % spines.length], bw, bh, 0.12, cx + p + bw / 2, 0.34 + row + bh / 2, cz + facing * 0.27, 0.16);
      p += bw + 0.025;
    }
  }
}

function chair(g, x, z, ry) {
  prop(g, 'chair_wood', x, 0.1, z, ry);
  shadow(g, x, z, 0.55);
  benches.push({ x, z, ry });
}

function readingTable(g, x, z) {
  collide(x, z, 4.6, 1.3, 1);
  SPOTS.push({ x, z });
  prop(g, 'table_library', x, 0.1, z);
  shadow(g, x, z, 2.8, 1.1);
  for (const sx of [-1.4, 1.4]) {
    prop(g, 'lamp_banker', x + sx, 1.07, z);
    add(g, new THREE.CircleGeometry(0.55, 20).rotateX(-Math.PI / 2), lamp(0xffd9a0), x + sx, 1.074, z).scale.set(0.8, 1, 0.55);
  }
  // свеча, раскрытая книга и стопка
  add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), lamp(0xfff2d8), x, 1.18, z);
  add(g, new THREE.ConeGeometry(0.045, 0.14, 8), lamp(0xffa53b), x, 1.37, z);
  // раскрытая книга перед каждым стулом и две стопки
  for (const sx of [-1.5, 0, 1.5])
    for (const s of [-1, 1]) prop(g, 'book_open', x + sx, 1.07, z + s * 0.38, s > 0 ? 0 : Math.PI, 0.85);
  for (const sx of [-0.75, 0.75]) prop(g, 'books', x + sx, 1.07, z, sx, 0.85);
  for (const sx of [-1.5, 0, 1.5]) {
    chair(g, x + sx, z + 1.05, Math.PI);
    chair(g, x + sx, z - 1.05, 0);
  }
}

export function library(g, scene) {
  const { x, z, w, d } = LIBRARY;
  const face = x + w / 2, west = x - w / 2, stone = 0xd9cdb4, H = 8;
  box(g, 0x7a4a2a, w, 0.1, d, x, 0.05, z, 0.18);
  for (let i = 0; i < 17; i++) box(g, 0x5f381f, w - 0.8, 0.012, 0.04, x, 0.106, z - d / 2 + 1 + i);
  // ковровая дорожка от двери к окнам
  box(g, GOLD, w - 2, 0.012, 2.4, x, 0.11, z, 0.25);
  box(g, 0x8d2b38, w - 2, 0.02, 2, x, 0.118, z, 0.3);

  solid(g, WALL, 0.6, H, d, west, z);
  solid(g, WALL, w, H, 0.6, x, z - d / 2);
  solid(g, WALL, w, H, 0.6, x, z + d / 2);
  const part = d / 2 - 1.8;
  for (const s of [-1, 1]) {
    const cz = z + s * (1.8 + part / 2);
    solid(g, stone, 0.6, H, part, face, cz);
    box(g, WALL, 0.05, H - 0.1, part, face - 0.33, H / 2, cz);
    for (const o of [-1.9, 1.9]) window_(g, face + 0.3, 2.5, cz + o, 1, true, 0xf4ead6);
  }

  // три арочных окна
  const view = new THREE.MeshBasicMaterial({ map: archedView(), transparent: true, alphaTest: 0.5 });
  for (const oz of [-5.2, 0, 5.2]) {
    const m = add(scene, new THREE.PlaneGeometry(3.2, 6.4), view, west + 0.33, 4.1, z + oz);
    m.rotation.y = Math.PI / 2;
    box(g, stone, 0.5, 0.2, 3.6, west + 0.4, 0.85, z + oz);
  }
  for (const oz of [-7.8, -2.6, 2.6, 7.8]) box(g, DARK, 0.5, H, 0.7, west + 0.45, H / 2, z + oz);

  // стеллажи до потолка и лестница
  for (const cx of [x - 6.4, x - 1.6, x + 3.2]) {
    bookshelf(g, cx, z - d / 2 + 0.55, 4.6, 1);
    bookshelf(g, cx, z + d / 2 - 0.55, 4.6, -1);
  }
  for (const sx of [-0.45, 0.45]) box(g, GOLD, 0.08, 6.4, 0.08, x - 4 + sx, 3.1, z - d / 2 + 1.5, 0.25).rotation.x = -0.16;
  for (let i = 0; i < 11; i++) box(g, GOLD, 0.95, 0.06, 0.08, x - 4, 0.4 + i * 0.55, z - d / 2 + 1.96 - i * 0.088, 0.25);

  for (const tx of [x - 2.8, x + 3.6])
    for (const oz of [-4.4, 4.4]) readingTable(g, tx, z + oz);

  // аналой с раскрытой книгой Абая
  solid(g, DARK, 0.7, 1.1, 0.9, READING.x, READING.z);
  for (const s of [-1, 1]) {
    const page = box(g, 0xfff8e6, 0.55, 0.05, 0.42, READING.x + 0.05, 1.17, READING.z + s * 0.22, 0.5);
    page.rotation.x = -s * 0.14;
  }
  sign(scene, 'Абай Құнанбайұлы', 3.6, 0.7, west + 0.72, 6.9, z, Math.PI / 2, '#ffd479', '#2a1a10');

  // парящие фонарики и тёплый свет
  const floating = new THREE.Group();
  const paper = new THREE.LatheGeometry([[0.1, -0.24], [0.22, -0.15], [0.25, 0.02], [0.18, 0.2], [0.07, 0.24]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  for (let i = 0; i < 14; i++)
    add(floating, paper, lamp(i % 3 ? 0xffb85c : 0xffd58a), x - 8 + ((i * 6.7) % 16), 5 + ((i * 1.7) % 2.6), z - 6.5 + ((i * 4.3) % 13));
  scene.add(floating);
  animated.push((t) => floating.children.forEach((m, i) => (m.position.y = 5 + ((i * 1.7) % 2.6) + Math.sin(t * 0.6 + i) * 0.18)));
  const light = new THREE.PointLight(0xffb467, 130, 30);
  light.position.set(x - 1, 5, z);
  scene.add(light);

  // кессонный потолок: балки, расписные квадраты и три кованые люстры
  const coffer = canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#4a2a18';
    c.fillRect(0, 0, w, w);
    for (const [inset, color] of [[14, '#2f1a0e'], [30, '#c99a45'], [36, '#5a3320'], [62, '#1f4a3c']]) {
      c.fillStyle = color;
      c.fillRect(inset, inset, w - inset * 2, w - inset * 2);
    }
    c.strokeStyle = '#e8bd62';
    c.lineWidth = 6;
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.ellipse(w / 2 + Math.cos((i * Math.PI) / 4) * 30, w / 2 + Math.sin((i * Math.PI) / 4) * 30, 30, 11, (i * Math.PI) / 4, 0, Math.PI * 2);
      c.stroke();
    }
  });
  coffer.wrapS = coffer.wrapT = THREE.RepeatWrapping;
  coffer.repeat.set(w / 3.4, d / 3.4);
  // одна сторона: сверху, с улицы, потолок не мешает
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: coffer, color: 0xbba48c }), x, H, z);
  for (let bx = west + 3.4; bx < face - 1; bx += 3.4) box(g, DARK, 0.3, 0.3, d, bx, H - 0.16, z, 0.2);
  for (let bz = z - d / 2 + 3.4; bz < z + d / 2 - 1; bz += 3.4) box(g, DARK, w, 0.24, 0.28, x, H - 0.13, bz, 0.2);
  for (const bx of [x - 5, x + 1, x + 6]) {
    prop(g, 'chandelier', bx, 6.6, z, 0, 0.9);
    box(g, DARK, 0.05, 0.7, 0.05, bx, H - 0.35, z);
  }
  for (const s of [-1, 1]) for (const bx of [x - 4, x + 0.8, x + 5.6]) prop(g, 'sconce', bx, 5.2, z + s * (d / 2 - 0.92), s > 0 ? Math.PI : 0, 0.8);

  // фасад: колонны и фронтон
  for (const cz of [-8, -3, 3, 8]) {
    shape(g, new THREE.CylinderGeometry(0.34, 0.42, 7.4, 14), 0xf4ead6, face + 1.1, 3.7, z + cz);
    box(g, 0xf4ead6, 0.95, 0.25, 0.95, face + 1.1, 7.5, z + cz);
    collide(face + 1.1, z + cz, 0.7, 0.7);
  }
  box(g, 0xf4ead6, 2.2, 0.7, d + 0.8, face + 0.6, 8, z);
  const tri = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.4, 0), new THREE.Vector2(d / 2 + 0.4, 0), new THREE.Vector2(0, 2.8)]);
  shape(g, new THREE.ExtrudeGeometry(tri, { depth: 0.7, bevelEnabled: false }), stone, face + 0.3, 8.35, z).rotation.y = Math.PI / 2;
  sign(scene, 'КІТАПХАНА · БИБЛИОТЕКА', 10, 1.1, face + 1.04, 9.1, z, Math.PI / 2, '#ffd479');
  frieze(scene, d, 0.55, face + 1.72, 8, z, Math.PI / 2, '#14506b');
  box(g, 0xbfb29a, 1.6, 0.1, 4.4, face + 1.1, 0.05, z);
  door(scene, face, z, 3.6, 4.2, true, -1, 0x5c3a22);
  box(g, stone, 0.6, H - 4.2, 3.6, face, 4.2 + (H - 4.2) / 2, z);
}

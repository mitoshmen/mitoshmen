// Кинотеатр с VIP-залом: мягкие кресла, светящиеся полосы на стенах, большой экран, снек-бар
import * as THREE from 'three';
import { add, animated, benches, box, canvasTexture, collide, door, lamp, sign, solid } from '../kit.js';

export const CINEMA = { x: -19, z: 17, w: 20, d: 18 };
const WALL = 0x241c1a, CREAM = 0xe3bd86, H = 7.5;

// Свой мультфильм для экрана: зимняя степь, скакун и луна
function film(g, w, h, t) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1440');
  sky.addColorStop(1, '#5a4a8a');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff6d0';
  g.beginPath();
  g.arc(w * 0.78, h * 0.22, 26, 0, Math.PI * 2);
  g.fill();
  for (const [color, base, speed] of [['#4a5590', 0.66, 6], ['#8f9cc8', 0.76, 14], ['#e8eefc', 0.86, 30]]) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h * base + Math.sin((x + t * speed) * 0.013) * 16);
    g.lineTo(w, h);
    g.fill();
  }
  // скакун
  const hx = ((t * 60) % (w + 200)) - 100, hy = h * 0.74 + Math.sin(t * 9) * 5;
  g.strokeStyle = g.fillStyle = '#1a1030';
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(hx, hy, 38, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(hx + 28, hy - 4);
  g.lineTo(hx + 52, hy - 34);
  g.lineTo(hx + 70, hy - 26);
  g.moveTo(hx - 36, hy - 4);
  g.quadraticCurveTo(hx - 62, hy - 8, hx - 66, hy + 16);
  [-26, -12, 14, 28].forEach((o, i) => {
    g.moveTo(hx + o, hy + 10);
    g.lineTo(hx + o + Math.sin(t * 9 + i * 1.7) * 18, hy + 42);
  });
  g.stroke();
  g.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) g.fillRect((i * 89 + t * 12) % w, (i * 47 + t * (20 + (i % 4) * 9)) % h, 3, 3);
  g.textAlign = 'center';
  g.font = 'bold 30px Georgia, serif';
  g.fillText('NightCit кино · «Қысқы дала»', w / 2, h - 18);
}

function recliner(g, x, z) {
  collide(x, z, 0.9, 0.95, 1.1);
  box(g, CREAM, 0.95, 0.5, 0.9, x, 0.35, z, 0.4);
  box(g, CREAM, 0.3, 1.15, 0.86, x + 0.5, 0.95, z, 0.34).rotation.z = -0.2;
  for (const s of [-0.52, 0.52]) box(g, 0x8a6f52, 0.95, 0.72, 0.16, x, 0.42, z + s, 0.3);
  benches.push({ x: x - 0.1, z, ry: -Math.PI / 2 });
}

export function cinema(g, scene) {
  const { x, z, w, d } = CINEMA;
  const face = x + w / 2, west = x - w / 2, hallEdge = x + 4.4;
  box(g, 0x2a1f1c, w, 0.1, d, x, 0.05, z, 0.1);
  box(g, 0x23408e, face - hallEdge - 0.4, 0.02, d - 0.8, (face + hallEdge) / 2, 0.11, z, 0.35); // синий ковёр фойе
  for (let i = 0; i < 24; i++) box(g, 0xffc54d, 0.14, 0.012, 0.14, hallEdge + 0.8 + (i % 4) * 1.2, 0.126, z - 7 + Math.floor(i / 4) * 2.6, 0.5).rotation.y = 0.8;

  solid(g, WALL, 0.6, H, d, west, z);
  for (const s of [-1, 1]) {
    solid(g, WALL, w, H, 0.6, x, z + (s * d) / 2);
    // наклонные световые полосы
    for (let i = 0; i < 8; i++) {
      const strip = add(g, new THREE.BoxGeometry(0.11, 4.6 + (i % 3) * 0.6, 0.06), lamp(0xfff3dc), west + 1.6 + i * 1.75, 4.2, z + s * (d / 2 - 0.34));
      strip.rotation.z = (i % 2 ? 0.28 : 0.12) * s;
    }
  }
  const part = d / 2 - 1.8;
  for (const s of [-1, 1]) solid(g, 0x3a1f4a, 0.6, H, part, face, z + s * (1.8 + part / 2));

  // перегородка между фойе и залом с широким проходом
  for (const s of [-1, 1]) solid(g, WALL, 0.3, 3.2, d / 2 - 2.6, hallEdge, z + s * (2.3 + (d / 2 - 2.6) / 2));
  sign(scene, 'VIP ЗАЛ', 1.8, 0.5, hallEdge + 0.2, 2.5, z + 4.6, Math.PI / 2, '#ffd479', '#1c1210');

  // экран
  const cv = canvasTexture(640, 320, (c, cw, ch) => film(c, cw, ch, 0));
  box(g, 0x08080c, 0.2, 5.8, 11.4, west + 0.38, 3.7, z);
  add(scene, new THREE.PlaneGeometry(10.8, 5.3), new THREE.MeshBasicMaterial({ map: cv }), west + 0.5, 3.75, z).rotation.y = Math.PI / 2;
  box(g, 0x3a241c, 1.6, 0.3, 10, west + 1.3, 0.15, z);
  let drawn = 0;
  animated.push((t, camera) => {
    if (t - drawn < 0.08 || Math.hypot(camera.position.x - x, camera.position.z - z) > 26) return;
    drawn = t;
    film(cv.image.getContext('2d'), 640, 320, t);
    cv.needsUpdate = true;
  });

  // ряды кресел дугой
  for (let row = 0; row < 4; row++)
    for (const oz of [-6.2, -4.7, -2.1, -0.7, 0.7, 2.1, 4.7, 6.2]) recliner(g, west + 6 + row * 2.3 - (oz * oz) / 40, z + oz);
  for (const s of [-3.4, 3.4])
    for (let i = 0; i < 9; i++) add(g, new THREE.BoxGeometry(0.16, 0.04, 0.16), lamp(0xffb85c), west + 3.5 + i, 0.14, z + s);

  // снек-бар: стойка, меню, попкорн, чёрные лампы
  const bz = z - d / 2 + 2.2;
  solid(g, 0x1c1210, 4.2, 1.15, 0.9, face - 2.8, bz);
  box(g, 0xd9a441, 4.3, 0.08, 1, face - 2.8, 1.19, bz, 0.4);
  const menu = canvasTexture(1024, 256, (c, cw, ch) => {
    [['#c8283c', 'ПОПКОРН', '900 ₸'], ['#1d6fd1', 'СУСЫН', '500 ₸'], ['#7b2fb5', 'КОМБО', '1500 ₸']].forEach(([color, name, price], i) => {
      c.fillStyle = color;
      c.fillRect(i * 345, 0, 330, ch);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 58px system-ui, sans-serif';
      c.fillText(name, i * 345 + 165, 110);
      c.fillText(price, i * 345 + 165, 195);
    });
  });
  add(scene, new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: menu }), face - 2.8, 3.2, z - d / 2 + 0.33);
  for (const ox of [-4.2, -2.8, -1.4]) {
    add(g, new THREE.CylinderGeometry(0.2, 0.14, 0.42, 10), lamp(0xd9304a), face + ox, 1.45, bz);
    add(g, new THREE.SphereGeometry(0.22, 8, 6), lamp(0xffe9a0), face + ox, 1.72, bz);
    add(g, new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x111114 }), face + ox, 3.95, bz);
    add(g, new THREE.CircleGeometry(0.3, 16).rotateX(Math.PI / 2), lamp(0xfff0cc), face + ox, 3.95, bz);
    box(g, 0x111114, 0.03, 2.4, 0.03, face + ox, 5.4, bz);
  }

  // фасад с огнями и афишами
  door(scene, face, z, 3.6, 4.2, true, -1, 0x2a1030);
  box(g, 0x3a1f4a, 0.6, H - 4.2, 3.6, face, 4.2 + (H - 4.2) / 2, z);
  box(g, 0xffe3b0, 0.9, 0.3, d + 0.6, face, H + 0.15, z);
  box(g, 0xffffff, 1, 0.18, d + 0.8, face, H + 0.39, z);
  box(g, 0xff5ca8, 1.5, 0.2, 5.4, face + 0.8, 4.5, z, 0.4);
  for (let o = -2.5; o <= 2.55; o += 0.42) add(g, new THREE.BoxGeometry(0.14, 0.14, 0.14), lamp(0xfff2b0), face + 1.6, 4.5, z + o);
  sign(scene, 'КИНОТЕАТР · VIP', 8, 1.2, face + 0.32, 5.9, z, Math.PI / 2, '#ff8fc4');
  const poster = (name, top, bottom) => new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 384, (c, cw, ch) => {
      const gr = c.createLinearGradient(0, 0, 0, ch);
      gr.addColorStop(0, top);
      gr.addColorStop(1, bottom);
      c.fillStyle = gr;
      c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#fff3';
      c.beginPath();
      c.arc(cw / 2, ch * 0.42, 74, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 34px Georgia, serif';
      c.fillText(name, cw / 2, ch - 44, cw - 20);
    }),
  });
  [['ҚЫСҚЫ ДАЛА', '#0b1440', '#8f9cc8'], ['АЛТЫН ҚЫРАН', '#7a3b10', '#f0b040'], ['ТҮНГІ ҚАЛА', '#3a0a4a', '#ff5ca8'], ['АҚ БОРАН', '#1d5c7a', '#cfe9f5']]
    .forEach(([name, a, b], i) => {
      const pz = z + [-6.8, -4.1, 4.1, 6.8][i];
      box(g, 0xffd479, 0.1, 3.1, 2.2, face + 0.33, 2.3, pz, 0.4);
      add(scene, new THREE.PlaneGeometry(1.95, 2.85), poster(name, a, b), face + 0.4, 2.3, pz).rotation.y = Math.PI / 2;
    });
}

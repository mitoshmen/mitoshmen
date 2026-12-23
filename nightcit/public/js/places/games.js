// Игровой зал: бильярд, «Бір!», тоғызқұмалақ, автоматы и дартс
import * as THREE from 'three';
import { add, box, canvasTexture, collide, door, lamp, shadow, shape, sign, solid } from '../kit.js';
import { prop } from '../props.js';
import { GAMES, SPOTS } from '../games/spots.js';

export { GAMES };
export const poolBalls = []; // шары на 3D-столе, их двигает экран игры
const COLORS = ['#f4f0e4', '#f2c012', '#1f5fd0', '#d0242c', '#6a2a9c', '#ef7018', '#168a4a', '#8a1c22', '#15151a'];

export function games(g, scene) {
  const { x, z, w, d } = GAMES;
  const H = 6.4, WALL = 0x17324a, front = z + d / 2;
  box(g, 0x2a2036, w, 0.1, d, x, 0.05, z);
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 9; k++) if ((i + k) % 2) box(g, 0x35294a, 2, 0.02, 2, x - w / 2 + 1 + i * 2, 0.11, z - d / 2 + 1 + k * 2);
  solid(g, WALL, w, H, 0.6, x, z - d / 2);
  for (const s of [-1, 1]) {
    solid(g, WALL, 0.6, H, d, x + s * (w / 2), z);
    solid(g, WALL, w / 2 - 2, H, 0.6, x + s * (w / 4 + 1), front);
  }
  box(g, WALL, 4, H - 4, 0.6, x, 4 + (H - 4) / 2, front);
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d1626 }), x, H, z);
  door(scene, x, front, 4, 4, false, -1, 0x0f4a5a);

  // фасад с огнями
  sign(scene, 'ОЙЫН ЗАЛЫ · ИГРЫ', 9, 1.1, x, 5.1, front + 0.33, 0, '#7cf6ff', '#08202e');
  box(g, 0x0f4a5a, w + 0.6, 0.3, 0.9, x, H + 0.15, front, 0.3);
  for (let i = 0; i <= 48; i++)
    add(g, new THREE.SphereGeometry(0.09, 8, 6), lamp([0xff4f9a, 0xffd23f, 0x3fe0ff, 0x7dff8a][i % 4]), x - w / 2 + i * 0.5, H - 0.2, front + 0.45);
  for (const s of [-1, 1])
    for (const o of [4.5, 8.5]) {
      box(g, 0x3fe0ff, 2.6, 2.6, 0.1, x + s * o, 2.8, front + 0.32, 0.7);
      box(g, 0x0f2436, 2.3, 2.3, 0.12, x + s * o, 2.8, front + 0.34, 0.2);
      prop(g, 'dartboard', x + s * o, 2.8, front + 0.46, 0, 1.6);
    }

  const lampOver = (px, pz, color) => {
    box(g, 0x1a1a22, 0.04, H - 3.4, 0.04, px, (H + 3.4) / 2, pz);
    shape(g, new THREE.ConeGeometry(0.75, 0.45, 24, 1, true), color, px, 3.4, pz, 0.6);
    add(g, new THREE.SphereGeometry(0.16, 12, 8), lamp(0xfff0c0), px, 3.2, pz);
  };

  // ковры под столами
  for (const [k, spot] of Object.values(SPOTS).entries()) {
    box(g, [0x1d5c46, 0x6a1b45, 0x6b4a1a][k], 6, 0.02, 5, spot.x, 0.13, spot.z);
    for (const s of [-1, 1]) box(g, 0xffc54d, 6, 0.025, 0.14, spot.x, 0.14, spot.z + s * 2.3, 0.4);
  }

  // бильярд
  const pool = SPOTS.pool;
  collide(pool.x, pool.z, 3.4, 1.9, 1.1);
  prop(g, 'pool_table', pool.x, 0.1, pool.z);
  shadow(g, pool.x, pool.z, 2.3, 1.4, 0.16);
  lampOver(pool.x - 0.8, pool.z, 0x1f7a52);
  lampOver(pool.x + 0.8, pool.z, 0x1f7a52);
  const ballGeo = new THREE.SphereGeometry(0.05, 14, 10);
  for (let n = 0; n <= 15; n++) {
    const map = canvasTexture(64, 32, (c) => {
      const color = COLORS[n > 8 ? n - 8 : n];
      c.fillStyle = n > 8 ? COLORS[0] : color;
      c.fillRect(0, 0, 64, 32);
      if (n > 8) {
        c.fillStyle = color;
        c.fillRect(0, 9, 64, 14);
      }
    });
    const ball = add(scene, ballGeo, new THREE.MeshStandardMaterial({ map, roughness: 0.2 }), pool.x, 1.05, pool.z);
    poolBalls.push(ball);
  }
  for (const s of [-1, 1]) prop(g, 'cue', x - w / 2 + 0.55, 0.1, pool.z + s * 0.4, 0, 1).rotation.z = Math.PI / 2 - 0.08;

  // карточный стол и тоғызқұмалақ
  for (const [spot, model, seats, color] of [[SPOTS.cards, 'card_table', 4, 0x8a1c4a], [SPOTS.togyz, 'togyz_board', 2, 0x8a5a1c]]) {
    collide(spot.x, spot.z, 2.3, spot === SPOTS.cards ? 2.3 : 1.2, 1);
    prop(g, model, spot.x, 0.1, spot.z);
    shadow(g, spot.x, spot.z, 1.7, 1.7, 0.16);
    lampOver(spot.x, spot.z, color);
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 + Math.PI / 2;
      prop(g, 'stool', spot.x + Math.cos(a) * 1.75, 0.1, spot.z + Math.sin(a) * 1.75);
    }
  }
  for (const [s, text] of [[SPOTS.pool, 'БИЛЬЯРД'], [SPOTS.cards, 'БІР!'], [SPOTS.togyz, 'ТОҒЫЗҚҰМАЛАҚ']])
    sign(scene, text, 3.4, 0.6, s.x, 4.4, s.z, 0, '#ffd479', '#141a2e');

  // автоматы вдоль стены, дартс и диван для болельщиков
  for (let i = 0; i < 5; i++) {
    const az = z - 6 + i * 2.4;
    prop(g, 'arcade', x + w / 2 - 0.9, 0.1, az, -Math.PI / 2);
    collide(x + w / 2 - 0.9, az, 0.9, 1, 2.2);
    shadow(g, x + w / 2 - 0.9, az, 0.7);
  }
  for (const s of [0, 1, 2]) prop(g, 'dartboard', x - 1 + s * 3, 2.6, z - d / 2 + 0.34, 0);
  for (const sx of [x - 6, x + 6]) {
    collide(sx, front - 1, 3, 0.9, 0.9);
    prop(g, 'sofa', sx, 0.1, front - 1, 0);
  }
  for (const [i, color] of [0xff4f9a, 0x3fe0ff].entries()) {
    add(g, new THREE.BoxGeometry(w - 1, 0.08, 0.08), lamp(color), x, H - 0.5 - i * 0.3, z - d / 2 + 0.36);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, 0.08, d - 1), lamp(color), x + s * (w / 2 - 0.36), H - 0.5 - i * 0.3, z);
  }
  const light = new THREE.PointLight(0xdcecff, 190, 36);
  light.position.set(x, 5, z);
  scene.add(light);
}

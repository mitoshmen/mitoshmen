// Игровой зал: бильярд, «Бір!», тоғызқұмалақ, автоматы и дартс
import * as THREE from 'three';
import { add, box, brickWall, canvasTexture, collide, door, lamp, shadow, shape, sign, solid } from '../kit.js';
import { prop, reflections } from '../props.js';
import { R } from '../games/pool-physics.js';
import { GAMES, SPOTS } from '../games/spots.js';

export { GAMES };
const SCALE = 1.48, BALL = R * SCALE, TOP = 1.0; // единица стола в метрах, радиус шара, высота сукна
const balls = [];
let stick, sight, ghost;
const toWorld = ([u, v], lift = BALL) => new THREE.Vector3(SPOTS.pool.x + (u - 1) * SCALE, TOP + lift, SPOTS.pool.z + (v - 0.5) * SCALE);
const up = new THREE.Vector3(0, 1, 0), step = new THREE.Vector3();

// То, чем экран игры управляет на столе
export const poolTable = {
  height: TOP,
  // из мировой точки в координаты стола
  fromWorld: (p) => [(p.x - SPOTS.pool.x) / SCALE + 1, (p.z - SPOTS.pool.z) / SCALE + 0.5],
  balls(all) {
    all.forEach((p, n) => {
      const ball = balls[n];
      ball.visible = !!p;
      if (!p) return;
      const to = toWorld(p);
      step.subVectors(to, ball.position);
      const distance = step.length();
      // шар катится: поворачиваем вокруг оси поперёк движения
      if (distance > 0.0001 && distance < 0.3) ball.rotateOnWorldAxis(step.crossVectors(up, step).normalize(), distance / BALL);
      ball.position.copy(to);
    });
  },
  aim(a) {
    stick.visible = !!a;
    sight.visible = ghost.visible = !!a?.guide;
    if (!a) return;
    const tip = toWorld(a.cue), dir = new THREE.Vector3(Math.cos(a.angle), 0, Math.sin(a.angle));
    stick.position.copy(tip).addScaledVector(dir, -(1.44 + BALL + 0.04 + a.pull * 0.35));
    stick.position.y += 0.06;
    stick.rotation.set(0, -a.angle, -0.035, 'YXZ');
    if (!a.guide) return;
    const end = toWorld(a.ghost);
    const points = [tip, end, ...(a.after ? [toWorld(a.after[0]), toWorld(a.after[1])] : [end, end])];
    sight.geometry.setFromPoints(points);
    ghost.position.copy(end);
  },
};
export const COLORS = ['#f4f0e4', '#f2c012', '#1f5fd0', '#d0242c', '#6a2a9c', '#ef7018', '#168a4a', '#8a1c22', '#15151a'];

export function games(g, scene) {
  const { x, z, w, d } = GAMES;
  const H = 6.4, WALL = 0x17324a, front = x - w / 2; // дверь смотрит на дорогу
  box(g, 0x3a2416, w, 0.1, d, x, 0.05, z);
  for (let k = 0; k < 20; k++) box(g, k % 2 ? 0x46301c : 0x33200f, w - 0.6, 0.02, 0.96, x, 0.11, z - d / 2 + 0.5 + k);
  solid(g, WALL, 0.6, H, d, x + w / 2, z);
  for (const s of [-1, 1]) {
    solid(g, WALL, w, H, 0.6, x, z + s * (d / 2));
    solid(g, WALL, 0.6, H, d / 2 - 2, front, z + s * (d / 4 + 1));
  }
  box(g, WALL, 0.6, H - 4, 4, front, 4 + (H - 4) / 2, z);
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d1626 }), x, H, z);
  door(scene, front, z, 4, 4, true, 1, 0x0f4a5a);

  // снаружи: кирпич, арочные окна, мансарда и вывеска
  for (const s of [-1, 1]) brickWall(scene, d / 2 - 2, H, front - 0.32, H / 2, z + s * (d / 4 + 1), -Math.PI / 2, 0xb8c4ff);
  brickWall(scene, 4, H - 4, front - 0.32, 4 + (H - 4) / 2, z, -Math.PI / 2, 0xb8c4ff);
  brickWall(scene, d, H, x + w / 2 + 0.32, H / 2, z, Math.PI / 2, 0xb8c4ff);
  for (const s of [-1, 1]) {
    brickWall(scene, w, H, x, H / 2, z + s * (d / 2 + 0.32), s > 0 ? 0 : Math.PI, 0xb8c4ff);
    for (const o of [4.4, 8]) prop(g, 'arch_window', front - 0.42, 1.2, z + s * o, -Math.PI / 2);
    for (const o of [-5, 0, 5]) prop(g, 'arch_window', x + o, 1.2, z + s * (d / 2 + 0.42), s > 0 ? 0 : Math.PI);
    prop(g, 'topiary', front - 1.2, 0, z + s * 2.9, 0, 1.1);
    collide(front - 1.2, z + s * 2.9, 0.9, 0.9, 2.4);
  }
  prop(g, 'roof_games', x, H, z);
  sign(scene, 'ОЙЫН ЗАЛЫ · ИГРЫ', 9, 1.1, front - 0.6, 5.3, z, -Math.PI / 2, '#7cf6ff', '#08202e');
  box(g, 0xd8c9ae, 0.5, 0.3, d + 0.6, front - 0.35, H - 0.15, z);
  for (let i = 0; i <= 40; i++)
    add(g, new THREE.SphereGeometry(0.09, 8, 6), lamp([0xff4f9a, 0xffd23f, 0x3fe0ff, 0x7dff8a][i % 4]), front - 0.7, H - 0.45, z - d / 2 + i * 0.5);
  box(g, 0x0f4a5a, 2, 0.16, 5, front - 1.2, 4.35, z, 0.3); // козырёк

  const lampOver = (px, pz, color, at = 3.4) => {
    box(g, 0x1a1a22, 0.04, H - at, 0.04, px, (H + at) / 2, pz);
    shape(g, new THREE.ConeGeometry(0.75, 0.45, 24, 1, true), color, px, at, pz, 0.6);
    add(g, new THREE.SphereGeometry(0.16, 12, 8), lamp(0xfff0c0), px, at - 0.2, pz);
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
  lampOver(pool.x - 0.8, pool.z, 0x1f7a52, 5);
  lampOver(pool.x + 0.8, pool.z, 0x1f7a52, 5);
  const ballGeo = new THREE.SphereGeometry(BALL, 24, 18);
  for (let n = 0; n <= 15; n++) {
    const map = canvasTexture(256, 128, (c) => {
      const color = COLORS[n > 8 ? n - 8 : n];
      c.fillStyle = n > 8 ? COLORS[0] : color;
      c.fillRect(0, 0, 256, 128);
      if (n > 8) {
        c.fillStyle = color;
        c.fillRect(0, 34, 256, 60);
      }
      if (!n) return;
      for (const u of [64, 192]) {
        c.fillStyle = '#fbf6e8';
        c.beginPath();
        c.arc(u, 64, 22, 0, 7);
        c.fill();
        c.fillStyle = '#111';
        c.font = 'bold 27px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(n, u, 66);
      }
    });
    const ball = add(scene, ballGeo, new THREE.MeshStandardMaterial({ map, roughness: 0.08, envMap: reflections, envMapIntensity: 0.9 }));
    ball.position.copy(toWorld([1, 0.5]));
    balls[n] = ball;
  }
  stick = new THREE.Group();
  prop(stick, 'cue', 0, 0, 0);
  sight = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff }));
  sight.frustumCulled = false;
  ghost = new THREE.Mesh(new THREE.RingGeometry(BALL * 0.8, BALL, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  stick.visible = sight.visible = ghost.visible = false;
  scene.add(stick, sight, ghost);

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

  // автоматы вдоль дальней стены, стойки с киями, дартс и диваны для болельщиков
  for (let i = 0; i < 6; i++) {
    const az = z - 6.5 + i * 2.6;
    prop(g, 'arcade', x + w / 2 - 0.9, 0.1, az, -Math.PI / 2);
    collide(x + w / 2 - 0.9, az, 0.9, 1, 2.2);
    shadow(g, x + w / 2 - 0.9, az, 0.7);
  }
  for (const px of [x - 1, x + 3, x + 7]) prop(g, 'cue_rack', px, 0.1, z + d / 2 - 0.4, Math.PI);
  for (const px of [x, x + 3, x + 6]) prop(g, 'dartboard', px, 2.6, z - d / 2 + 0.34, 0);
  for (const sx of [x - 5, x + 1]) {
    collide(sx, z - d / 2 + 1.1, 3, 0.9, 0.9);
    prop(g, 'sofa', sx, 0.1, z - d / 2 + 1, Math.PI);
  }
  for (const [i, color] of [0xff4f9a, 0x3fe0ff].entries()) {
    add(g, new THREE.BoxGeometry(0.08, 0.08, d - 1), lamp(color), x + w / 2 - 0.36, H - 0.5 - i * 0.3, z);
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(w - 1, 0.08, 0.08), lamp(color), x, H - 0.5 - i * 0.3, z + s * (d / 2 - 0.36));
  }
  const light = new THREE.PointLight(0xdcecff, 190, 36);
  light.position.set(x, 5, z);
  scene.add(light);
}

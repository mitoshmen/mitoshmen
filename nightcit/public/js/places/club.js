import * as THREE from 'three';
import { animated, box, boxGeo, door, sign, solid } from '../kit.js';

export const CLUB = { x: -19, z: 36, w: 14, d: 14 };

export function club(g, scene) {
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

import * as THREE from 'three';
import { add, animated, box, boxGeo, canvasTexture, collide, door, lamp as glow, merge, shadow, sign, solid } from '../kit.js';
import { prop } from '../props.js';

export const CLUB = { x: -24, z: 40, w: 24, d: 24 };

const bottle = new THREE.LatheGeometry([[0, 0], [0.09, 0.02], [0.09, 0.3], [0.035, 0.42], [0.035, 0.55], [0, 0.56]].map(([r, y]) => new THREE.Vector2(r, y)), 10);

export function club(g, scene) {
  const { x, z, w, d } = CLUB;
  const face = x + w / 2, wall = 0x1d1440, H = 7;
  box(g, 0x14122a, w, 0.1, d, x, 0.05, z);
  solid(g, wall, 0.6, H, d, x - w / 2, z);
  solid(g, wall, w, H, 0.6, x, z - d / 2);
  solid(g, wall, w, H, 0.6, x, z + d / 2);
  const part = d / 2 - 1.6;
  for (const s of [-1, 1]) {
    const cz = z + s * (1.6 + part / 2);
    solid(g, wall, 0.6, H, part, face, cz);
    [0xff2fd0, 0x22e0ff, 0x9d5cff].forEach((c, i) => box(g, c, 0.12, 4.4, 0.14, face + 0.36, 2.6, z + s * (2.6 + i * 2.6), 1));
  }
  box(g, wall, 0.8, H - 4.2, d, face, 4.2 + (H - 4.2) / 2, z);
  box(g, 0xffffff, 1, 0.2, d + 0.2, face, H + 0.3, z);
  for (const [i, c] of [0xff2fd0, 0x22e0ff].entries()) box(g, c, 0.1, 0.1, d, face + 0.45, 4.45 + i * 1.7, z, 1);
  sign(scene, 'ASTANA NIGHT CLUB', 8, 1.2, face + 0.46, 5.35, z, Math.PI / 2, '#ff6fe0', '#140b2e');
  door(scene, face, z, 3.2, 4.3, true, -1, 0x241a52);

  // танцпол из цветных плиток
  const colors = [0xff2fd0, 0x22e0ff, 0x9d5cff, 0xffd23f];
  const tiles = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const floor = new THREE.Group(); // плитки склеиваются по цветам, иначе телефон рисует их по одной
  for (let i = 0; i < 10; i++)
    for (let k = 0; k < 10; k++) {
      const m = new THREE.Mesh(boxGeo, tiles[(i + k) % 4]);
      m.scale.set(1.15, 0.03, 1.15);
      m.position.set(x - 6.5 + i * 1.22, 0.12, z - 5.5 + k * 1.22);
      floor.add(m);
    }
  merge(floor, scene);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x445577 }));
  ball.position.set(x, 5.6, z);
  ball.scale.setScalar(1.4);
  scene.add(ball);
  const lamp = new THREE.PointLight(0xff4fd8, 130, 34);
  lamp.position.set(x, 4.8, z);
  scene.add(lamp);
  animated.push((t) => {
    tiles.forEach((m, i) => m.color.setHex(colors[(i + Math.floor(t * 2)) % 4]).multiplyScalar(0.75));
    ball.rotation.y = t;
    lamp.color.setHex(colors[Math.floor(t * 2) % 4]);
  });

  // неоновые фигуры на стенах; под каждой — пятно её света на полу и зарево на стене
  const soft = canvasTexture(128, 128, (c) => {
    const grad = c.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(1, '#000');
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
  });
  const spill = (color, opacity) => new THREE.MeshBasicMaterial({ map: soft, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const glowing = [];
  const neon = (points, color, px, py, pz, ry, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([u, v]) => new THREE.Vector3(u, v, 0)), closed);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 14, 0.06, 8, closed), new THREE.MeshBasicMaterial({ color }));
    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 14, 0.09, 8, closed), spill(color, 0.35));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), spill(color, 0.55));
    halo.position.z = -0.06;
    const group = new THREE.Group();
    group.add(halo, tube, core);
    group.position.set(px, py, pz);
    group.rotation.y = ry;
    scene.add(group);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5).rotateX(-Math.PI / 2), spill(color, 0.6));
    pool.position.set(px + Math.sin(ry) * 1.9, 0.19, pz + Math.cos(ry) * 1.9);
    scene.add(pool);
    glowing.push({ halo: halo.material, pool: pool.material });
  };
  const heart = [[0, -0.8], [-0.9, 0], [-0.85, 0.6], [-0.4, 0.75], [0, 0.35], [0.4, 0.75], [0.85, 0.6], [0.9, 0]];
  const note8 = [[-0.5, -0.6], [-0.75, -0.8], [-0.45, -0.95], [-0.2, -0.75], [-0.2, 0.8], [0.3, 0.6], [0.65, 0.15], [0.5, -0.15]];
  const wave = [[-1.4, 0], [-1, 0.5], [-0.6, -0.5], [-0.2, 0.8], [0.2, -0.8], [0.6, 0.5], [1, -0.4], [1.4, 0]];
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.4 : 1;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const back = x - w / 2 + 0.36, side = d / 2 - 0.36;
  neon(heart, 0xff2f9a, back, 4, z - 8, Math.PI / 2, true);
  neon(note8, 0x22e0ff, back, 4, z + 8, Math.PI / 2);
  neon(wave, 0xb45cff, back, 5.4, z, Math.PI / 2);
  neon(star, 0xffd23f, x - 6, 4, z - side, 0, true);
  neon(wave, 0xff2f9a, x + 1, 4.4, z - side, 0);
  neon(note8, 0x6dff8a, x + 7.5, 4, z - side, 0);
  neon(heart, 0x6dff8a, x + 6, 4, z + side, Math.PI, true);
  neon(star, 0x22e0ff, x - 6, 4, z + side, Math.PI, true);
  // лучи прожекторов
  const beamGeo = new THREE.ConeGeometry(1.5, 6.6, 20, 1, true).translate(0, -3.3, 0);
  const beams = [[-7, -6], [5, -6], [-7, 6], [5, 6]].map(([bx, bz], i) => {
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x + bx, 6.8, z + bz);
    scene.add(m);
    return m;
  });
  animated.push((t) => {
    glowing.forEach((n, i) => {
      const beat = 0.75 + Math.sin(t * 4 + i * 1.3) * 0.25;
      n.halo.opacity = 0.55 * beat;
      n.pool.opacity = 0.6 * beat;
    });
    beams.forEach((b, k) => b.rotation.set(Math.sin(t * 1.3 + k) * 0.5, 0, Math.cos(t + k * 2) * 0.5));
  });

  // пульт диджея и колонки
  solid(g, 0x22223a, 1, 1.1, 3, x - w / 2 + 1.2, z);
  box(g, 0x22e0ff, 0.06, 0.5, 2.6, x - w / 2 + 1.73, 0.6, z, 1);
  for (const s of [-1, 1])
    for (const o of [2.6, 3.7]) prop(g, 'speaker', x - w / 2 + 0.8, 0.1, z + s * o, Math.PI / 2);

  // бар с высокими стульями у дальней стены
  const bz = z - d / 2 + 2;
  solid(g, 0x241a52, 9, 1.2, 0.9, x + 2, bz);
  box(g, 0xffc54d, 9.3, 0.1, 1.1, x + 2, 1.26, bz, 0.5);
  box(g, 0xff2fd0, 8.6, 0.08, 0.06, x + 2, 0.3, bz + 0.48, 1);
  for (let i = 0; i < 6; i++) prop(g, 'stool', x - 1.75 + i * 1.5, 0.1, bz + 1.15, 0, 1.25);
  for (let i = 0; i < 5; i++) prop(g, 'soda', x - 1 + i * 1.6, 1.31, bz);
  for (const y of [2, 2.8]) {
    box(g, 0x666680, 8, 0.08, 0.35, x + 2, y, z - d / 2 + 0.5);
    for (let i = 0; i < 20; i++) add(g, bottle, glow([0x22e0ff, 0x6dff8a, 0xff5c7a, 0xffd23f][i % 4]), x - 1.8 + i * 0.4, y + 0.04, z - d / 2 + 0.5);
  }
  // тёмный потолок, виден только изнутри; диско-шар на подвесе
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0920 }), x, H, z);
  box(g, 0x666680, 0.05, 0.6, 0.05, x, 6.6, z);
  // VIP-зона: подиум, диваны и столбики с канатом
  const vz = z + d / 2 - 2.6;
  box(g, 0x5a1035, 16, 0.16, 4, x - 1, 0.14, vz, 0.3);
  for (const cx of [x - 6.5, x - 1, x + 4.5]) {
    collide(cx, vz + 1.1, 3, 0.9, 0.7);
    prop(g, 'sofa', cx, 0.2, vz + 1.15);
    shadow(g, cx, vz + 1.1, 1.8, 0.8, 0.24);
    solid(g, 0xffc54d, 1.1, 0.5, 0.7, cx, vz - 0.2);
  }
  for (let i = 0; i <= 8; i++) box(g, 0xffc54d, 0.1, 1, 0.1, x - 9 + i * 2, 0.5, vz - 2.1, 0.4);
  for (const i of [0, 1, 2, 5, 6, 7]) box(g, 0xb3123f, 2, 0.07, 0.07, x - 8 + i * 2, 0.9, vz - 2.1, 0.35);
  sign(scene, 'VIP', 1.8, 0.9, x - 1, 3.6, z + d / 2 - 0.32, Math.PI, '#ffd23f', '#3a0a22');
}

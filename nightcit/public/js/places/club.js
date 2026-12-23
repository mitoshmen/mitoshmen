// Двухэтажный клуб: внизу танцпол, диджей и бар, наверху VIP-балкон. Снаружи мансардная крыша.
import * as THREE from 'three';
import { add, animated, benches, box, boxGeo, brickWall, canvasTexture, collide, door, lamp as glow, merge, shadow, sign, solid } from '../kit.js';
import { prop } from '../props.js';
import { CLUB, DEPTH, HEIGHT as H, STAIR, UP } from './club-plan.js';

export { CLUB };

const bottle = new THREE.LatheGeometry([[0, 0], [0.09, 0.02], [0.09, 0.3], [0.035, 0.42], [0.035, 0.55], [0, 0.56]].map(([r, y]) => new THREE.Vector2(r, y)), 10);

export function club(g, scene) {
  const { x, z, w, d } = CLUB;
  const face = x + w / 2, west = x - w / 2, north = z - d / 2, south = z + d / 2;
  const WALL = 0x241a44, FLOOR = 0x2a1f4a, GOLD = 0xffc54d;
  box(g, 0x14122a, w, 0.1, d, x, 0.05, z);
  solid(g, WALL, 0.6, H, d, west, z);
  solid(g, WALL, w, H, 0.6, x, north);
  solid(g, WALL, w, H, 0.6, x, south);
  const part = d / 2 - 1.6;
  for (const s of [-1, 1]) solid(g, WALL, 0.6, H, part, face, z + s * (1.6 + part / 2));
  box(g, WALL, 0.6, H - 4.3, 3.2, face, 4.3 + (H - 4.3) / 2, z);
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0920 }), x, H, z);

  // снаружи: кирпич, арочные окна в два этажа, мансардная крыша
  for (const s of [-1, 1]) brickWall(scene, part, H, face + 0.32, H / 2, z + s * (1.6 + part / 2), Math.PI / 2);
  brickWall(scene, 3.2, H - 4.3, face + 0.32, 4.3 + (H - 4.3) / 2, z, Math.PI / 2);
  brickWall(scene, w, H, x, H / 2, north - 0.32, Math.PI);
  brickWall(scene, w, H, x, H / 2, south + 0.32, 0);
  for (const s of [-1, 1])
    for (const o of [4.2, 7.8, 10.8]) for (const y of [1.2, 5.8]) prop(g, 'arch_window', face + 0.42, y, z + s * o, Math.PI / 2);
  for (let i = -3; i <= 3; i++)
    for (const y of [1.2, 5.8]) {
      prop(g, 'arch_window', x + i * 3.2, y, north - 0.42, Math.PI);
      prop(g, 'arch_window', x + i * 3.2, y, south + 0.42, 0);
    }
  prop(g, 'roof_club', x, H, z);
  box(g, 0xd8c9ae, 0.5, 0.35, d + 0.6, face + 0.35, 4.95, z);
  sign(scene, 'ASTANA NIGHT CLUB', 9, 1.2, face + 0.66, 7.9, z, Math.PI / 2, '#ff6fe0', '#140b2e');
  box(g, 0x7a1f5a, 2.2, 0.18, 5, face + 1.3, 4.5, z, 0.3); // козырёк над входом
  for (const s of [-1, 1]) {
    box(g, GOLD, 0.12, 4.5, 0.12, face + 2.3, 2.25, z + s * 2.4, 0.5);
    prop(g, 'topiary', face + 1.2, 0, z + s * 3.6, 0, 1.2);
    collide(face + 1.2, z + s * 3.6, 0.9, 0.9, 2.4);
  }
  for (let i = 0; i <= 20; i++) add(g, new THREE.SphereGeometry(0.09, 8, 6), glow([0xff2fd0, 0x22e0ff][i % 2]), face + 2.45, 4.42, z - 2.5 + i * 0.25);
  door(scene, face, z, 3.2, 4.3, true, -1, 0x241a52);

  // балкон буквой П
  const slab = (sx, sz, sw, sd) => {
    box(g, FLOOR, sw, 0.3, sd, sx, UP - 0.15, sz, 0.15);
    box(g, 0x0c0920, sw, 0.04, sd, sx, UP - 0.32, sz);
  };
  slab(x, north + DEPTH / 2, w, DEPTH);
  slab(x, south - DEPTH / 2, w, DEPTH);
  slab(west + DEPTH / 2, z, DEPTH, d - DEPTH * 2);
  // перила по внутреннему краю (над лестницей проход открыт только с торца)
  const rail = (x1, z1, x2, z2) => {
    const along = x1 === x2, len = Math.hypot(x2 - x1, z2 - z1), n = Math.round(len / 2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      prop(g, 'railing', x1 + (x2 - x1) * t, UP, z1 + (z2 - z1) * t, along ? Math.PI / 2 : 0, len / n / 2);
    }
    collide((x1 + x2) / 2, (z1 + z2) / 2, along ? 0.3 : len, along ? len : 0.3, 9, UP);
  };
  rail(west + DEPTH, north + DEPTH, face - 0.3, north + DEPTH);
  rail(STAIR.x1 + 0.2, south - DEPTH, face - 0.3, south - DEPTH);
  rail(west + DEPTH, north + DEPTH, west + DEPTH, STAIR.z1);
  // колонны под балконом
  for (const [cx, cz] of [[west + DEPTH, north + DEPTH], [x - 1, north + DEPTH], [x + 6, north + DEPTH], [x + 1, south - DEPTH], [x + 7, south - DEPTH], [west + DEPTH, z]]) {
    box(g, GOLD, 0.3, UP - 0.3, 0.3, cx, (UP - 0.3) / 2, cz, 0.4);
    collide(cx, cz, 0.35, 0.35, UP - 0.5);
  }
  // лестница и её боковые ограждения
  prop(g, 'stair', (STAIR.x1 + STAIR.x2) / 2, 0, (STAIR.z1 + STAIR.z2) / 2);
  collide((STAIR.x1 + STAIR.x2) / 2, STAIR.z1, STAIR.x2 - STAIR.x1, 0.3, UP + 1.5);
  collide((STAIR.x1 + STAIR.x2) / 2, STAIR.z2, STAIR.x2 - STAIR.x1 - 0.4, 0.3, UP - 1);
  collide(STAIR.x1, (STAIR.z1 + STAIR.z2) / 2, 0.3, 2.4, 2.5);
  sign(scene, 'VIP · 2 ЭТАЖ ↑', 2.8, 0.55, STAIR.x2 + 0.1, 2.6, STAIR.z2 - 1.2, Math.PI / 2, '#ffd23f', '#3a0a22');

  // танцпол из цветных плиток
  const colors = [0xff2fd0, 0x22e0ff, 0x9d5cff, 0xffd23f];
  const tiles = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const floor = new THREE.Group(); // плитки склеиваются по цветам, иначе телефон рисует их по одной
  for (let i = 0; i < 10; i++)
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Mesh(boxGeo, tiles[(i + k) % 4]);
      m.scale.set(1.15, 0.03, 1.15);
      m.position.set(x - 6 + i * 1.22, 0.12, z - 5.5 + k * 1.22);
      floor.add(m);
    }
  merge(floor, scene);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x445577 }));
  ball.position.set(x, 7.4, z - 1);
  scene.add(ball);
  box(g, 0x666680, 0.05, H - 8.2, 0.05, x, (H + 8.2) / 2, z - 1);
  const lamp = new THREE.PointLight(0xff4fd8, 160, 40);
  lamp.position.set(x, 6.5, z);
  scene.add(lamp);
  animated.push((t) => {
    tiles.forEach((m, i) => m.color.setHex(colors[(i + Math.floor(t * 2)) % 4]).multiplyScalar(0.75));
    ball.rotation.y = t * 0.6;
    lamp.color.setHex(colors[Math.floor(t * 2) % 4]);
  });

  // неон на стенах; под каждым — зарево и пятно света на полу своего этажа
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
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 10, 0.06, 6, closed), new THREE.MeshBasicMaterial({ color }));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.2), spill(color, 0.55));
    halo.position.z = -0.06;
    const group = new THREE.Group();
    group.add(halo, tube);
    group.position.set(px, py, pz);
    group.rotation.y = ry;
    scene.add(group);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), spill(color, 0.6));
    pool.position.set(px + Math.sin(ry) * 1.9, py > UP ? UP + 0.03 : 0.19, pz + Math.cos(ry) * 1.9);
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
  const bx = west + 0.36, nz = north + 0.36, sz = south - 0.36;
  neon(heart, 0xff2f9a, bx, 2.4, z - 8, Math.PI / 2, true);
  neon(note8, 0x22e0ff, bx, 2.4, z + 6, Math.PI / 2);
  neon(wave, 0xb45cff, bx, 7.6, z, Math.PI / 2);
  neon(star, 0xffd23f, x - 7, 7.4, nz, 0, true);
  neon(wave, 0xff2f9a, x, 7.6, nz, 0);
  neon(note8, 0x6dff8a, x + 7, 7.4, nz, 0);
  neon(heart, 0x6dff8a, x + 6, 7.4, sz, Math.PI, true);
  neon(star, 0x22e0ff, x - 6, 7.4, sz, Math.PI, true);
  const beamGeo = new THREE.ConeGeometry(1.7, 9.4, 20, 1, true).translate(0, -4.7, 0);
  const beams = [[-4, -4], [6, -4], [-4, 2], [6, 2]].map(([px, pz], i) => {
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x + px, H - 0.2, z + pz);
    scene.add(m);
    return m;
  });
  animated.push((t) => {
    glowing.forEach((n, i) => {
      const beat = 0.75 + Math.sin(t * 4 + i * 1.3) * 0.25;
      n.halo.opacity = 0.55 * beat;
      n.pool.opacity = 0.6 * beat;
    });
    beams.forEach((b, k) => b.rotation.set(Math.sin(t * 1.3 + k) * 0.4, 0, Math.cos(t + k * 2) * 0.4));
  });

  // пульт диджея и колонки под западным балконом
  solid(g, 0x22223a, 1, 1.1, 3, west + 1.2, z);
  box(g, 0x22e0ff, 0.06, 0.5, 2.6, west + 1.73, 0.6, z, 1);
  for (const s of [-1, 1])
    for (const o of [2.6, 3.7]) prop(g, 'speaker', west + 0.8, 0.1, z + s * o, Math.PI / 2);

  // бар под северным балконом
  const bz = north + 2;
  solid(g, 0x241a52, 9, 1.2, 0.9, x + 2, bz);
  box(g, GOLD, 9.3, 0.1, 1.1, x + 2, 1.26, bz, 0.5);
  box(g, 0xff2fd0, 8.6, 0.08, 0.06, x + 2, 0.3, bz + 0.48, 1);
  for (let i = 0; i < 6; i++) prop(g, 'stool', x - 1.75 + i * 1.5, 0.1, bz + 1.15, 0, 1.25);
  for (let i = 0; i < 5; i++) prop(g, 'soda', x - 1 + i * 1.6, 1.31, bz);
  for (const y of [2, 2.8]) {
    box(g, 0x666680, 8, 0.08, 0.35, x + 2, y, north + 0.5);
    for (let i = 0; i < 20; i++) add(g, bottle, glow([0x22e0ff, 0x6dff8a, 0xff5c7a, 0xffd23f][i % 4]), x - 1.8 + i * 0.4, y + 0.04, north + 0.5);
  }

  // диваны: внизу под южным балконом и наверху в VIP, на них можно сесть
  const sofa = (sx, sz, ry, level) => {
    const across = Math.abs(Math.sin(ry)) > 0.5;
    collide(sx, sz, across ? 0.9 : 3, across ? 3 : 0.9, level + 0.9, level);
    prop(g, 'sofa', sx, level + 0.1, sz, ry);
    shadow(g, sx, sz, across ? 0.8 : 1.8, across ? 1.8 : 0.8, level + 0.14);
    const fx = Math.sin(ry), fz = Math.cos(ry); // куда сидящий смотрит
    for (const o of [-0.8, 0.8]) benches.push({ x: sx + fx * 0.1 + (across ? 0 : o), z: sz + fz * 0.1 + (across ? o : 0), y: level, ry });
  };
  for (const cx of [x - 6.5, x - 1, x + 4.5]) sofa(cx, south - 1.2, Math.PI, 0);
  for (const cx of [x - 7, x - 1, x + 5]) {
    sofa(cx, south - 1.2, Math.PI, UP);
    sofa(cx + 1, north + 1.2, 0, UP);
  }
  for (const cz of [z - 3.5, z + 3]) sofa(west + 1.2, cz, Math.PI / 2, UP);
  for (const [tx, tz] of [[x - 7, south - 2.8], [x - 1, south - 2.8], [x + 5, south - 2.8], [x - 6, north + 2.8], [x, north + 2.8], [x + 6, north + 2.8], [west + 2.8, z - 3.5], [west + 2.8, z + 3]]) {
    collide(tx, tz, 0.9, 0.9, UP + 0.9, UP);
    prop(g, 'stool', tx, UP, tz, 0, 1.4);
    prop(g, 'soda', tx + 0.15, UP + 0.86, tz);
    prop(g, 'popcorn', tx - 0.2, UP + 0.86, tz, 0, 0.6);
  }
  sign(scene, 'VIP', 1.8, 0.9, x - 1, 8.6, south - 0.32, Math.PI, '#ffd23f', '#3a0a22');
}

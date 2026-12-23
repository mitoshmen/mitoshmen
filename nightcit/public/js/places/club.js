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
  const WALL = 0x4a368c, FLOOR = 0x483784, GOLD = 0xffc54d;
  box(g, 0x2e2862, w, 0.1, d, x, 0.05, z, 0.25);
  solid(g, WALL, 0.6, H, d, west, z);
  solid(g, WALL, w, H, 0.6, x, north);
  solid(g, WALL, w, H, 0.6, x, south);
  const part = d / 2 - 1.6;
  for (const s of [-1, 1]) solid(g, WALL, 0.6, H, part, face, z + s * (1.6 + part / 2));
  box(g, WALL, 0.6, H - 4.3, 3.2, face, 4.3 + (H - 4.3) / 2, z);
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0920 }), x, H, z);

  // снаружи: тёмное стекло, неоновые рёбра, большой экран над входом и плоская крыша
  for (const s of [-1, 1]) {
    for (let o = 3; o < d / 2 - 1; o += 2.4) prop(g, 'club_panel', face + 0.34, 0, z + s * o, Math.PI / 2);
    for (let o = 4.2; o < d / 2; o += 4.8) prop(g, 'neon_fin', face + 0.6, 0, z + s * o, Math.PI / 2);
    for (let i = 0; i < 12; i++) prop(g, 'club_panel', west + 2 + i * 2.7, 0, s > 0 ? south + 0.34 : north - 0.34, s > 0 ? 0 : Math.PI);
    for (let i = 0; i < 4; i++) prop(g, 'neon_fin', west + 4 + i * 8.4, 0, s > 0 ? south + 0.6 : north - 0.6, s > 0 ? 0 : Math.PI);
  }
  box(g, 0x0f0d22, w + 0.8, 0.5, d + 0.8, x, H + 0.3, z);
  for (const [sx, sz, sw, sd] of [[face + 0.45, z, 0.14, d + 0.9], [west - 0.45, z, 0.14, d + 0.9], [x, north - 0.45, w + 0.9, 0.14], [x, south + 0.45, w + 0.9, 0.14]])
    add(g, new THREE.BoxGeometry(sw, 0.16, sd), glow(0xff2fd0), sx, H + 0.6, sz);
  const screen = canvasTexture(512, 192, () => {});
  add(scene, new THREE.PlaneGeometry(8, 3), new THREE.MeshBasicMaterial({ map: screen }), face + 0.56, 6.7, z).rotation.y = Math.PI / 2;
  let painted = 0;
  animated.push((t, camera) => {
    if (t - painted < 0.12 || Math.hypot(camera.position.x - face, camera.position.z - z) > 45) return;
    painted = t;
    const c = screen.image.getContext('2d');
    c.fillStyle = '#0b0720';
    c.fillRect(0, 0, 512, 192);
    for (let i = 0; i < 32; i++) {
      const h = 20 + Math.abs(Math.sin(t * 3 + i * 0.7) * Math.cos(t * 1.7 + i * 0.23)) * 80;
      c.fillStyle = `hsl(${(i * 11 + t * 60) % 360} 95% 60%)`;
      c.fillRect(i * 16 + 3, 190 - h, 11, h);
    }
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = 'bold 52px system-ui, sans-serif';
    c.fillText('ASTANA NIGHT', 256, 62);
    screen.needsUpdate = true;
  });
  box(g, 0x111024, 3, 0.25, 6.4, face + 1.7, 4.65, z);
  for (let i = 0; i <= 32; i++) add(g, new THREE.SphereGeometry(0.09, 8, 6), glow([0xff2fd0, 0x22e0ff][i % 2]), face + 3.2, 4.5, z - 3.1 + i * 0.195);
  for (const s of [-1, 1]) {
    prop(g, 'searchlight', face - 1, H + 0.6, z + s * 9, Math.PI / 2);
    for (const o of [1.4, 2.9]) prop(g, 'rope_post', face + 0.5 + o, 0, z + s * 2.3, Math.PI / 2);
    prop(g, 'topiary', face + 1.2, 0, z + s * 4, 0, 1.2);
    collide(face + 1.2, z + s * 4, 0.9, 0.9, 2.4);
  }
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
  for (const [cx, cz] of [[west + DEPTH, north + DEPTH], [x - 3, north + DEPTH], [x + 5, north + DEPTH], [x + 13, north + DEPTH], [x + 2, south - DEPTH], [x + 9, south - DEPTH], [west + DEPTH, z]]) {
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
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 10; k++) {
      const m = new THREE.Mesh(boxGeo, tiles[(i + k) % 4]);
      m.scale.set(1.15, 0.03, 1.15);
      m.position.set(x - 6.7 + i * 1.22, 0.12, z - 5.5 + k * 1.22);
      floor.add(m);
    }
  merge(floor, scene);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x445577 }));
  ball.position.set(x, 7.4, z - 1);
  scene.add(ball);
  box(g, 0x666680, 0.05, H - 8.2, 0.05, x, (H + 8.2) / 2, z - 1);
  const lamp = new THREE.PointLight(0xff4fd8, 320, 60);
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
  animated.push((t) => glowing.forEach((n, i) => {
    const beat = 0.75 + Math.sin(t * 4 + i * 1.3) * 0.25;
    n.halo.opacity = 0.55 * beat;
    n.pool.opacity = 0.6 * beat;
  }));

  // фермы с прожекторами: головы водят лучами по танцполу, под лучом — пятно света
  const beamGeo = new THREE.ConeGeometry(1, 1, 18, 1, true).translate(0, -0.5, 0);
  const down = new THREE.Vector3(0, -1, 0), aim = new THREE.Vector3();
  const heads = [];
  for (const dz of [-6.5, 6.5]) {
    for (let i = -2; i <= 2; i++) prop(g, 'truss', x + i * 4, H - 0.5, z + dz);
    for (let i = 0; i < 4; i++) heads.push([x - 7.5 + i * 5, H - 0.75, z + dz]);
  }
  const lights = heads.map(([hx, hy, hz], i) => {
    const head = prop(scene, 'moving_head', hx, hy, hz);
    const color = colors[i % 4];
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(hx, hy - 0.4, hz);
    const dot = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), spill(color, 0.7));
    scene.add(beam, dot);
    return { head, beam, dot };
  });
  animated.push((t) => lights.forEach(({ head, beam, dot }, i) => {
    dot.position.set(x + Math.sin(t * 0.9 + i * 1.7) * 7, 0.2, z + Math.cos(t * 1.1 + i * 2.3) * 5);
    aim.copy(dot.position).sub(beam.position);
    beam.scale.set(1.1, aim.length(), 1.1);
    head.quaternion.setFromUnitVectors(down, aim.normalize());
    beam.quaternion.copy(head.quaternion);
  }));

  // пульт диджея и колонки под западным балконом
  solid(g, 0x22223a, 1, 1.1, 3, west + 1.2, z);
  box(g, 0x22e0ff, 0.06, 0.5, 2.6, west + 1.73, 0.6, z, 1);
  for (const s of [-1, 1])
    for (const o of [2.6, 3.7]) prop(g, 'speaker', west + 0.8, 0.1, z + s * o, Math.PI / 2);

  // длинный бар под северным балконом
  const bz = north + 2;
  for (let i = 0; i < 9; i++) prop(g, 'bar_counter', x - 7 + i * 2, 0.1, bz);
  collide(x + 1, bz, 18, 1, 1.3);
  for (let i = 0; i < 12; i++) {
    const bx0 = x - 7.4 + i * 1.5;
    prop(g, 'stool', bx0, 0.1, bz + 1.25, 0, 1.25);
    benches.push({ x: bx0, z: bz + 1.25, y: 0, ry: Math.PI });
  }
  for (let i = 0; i < 10; i++) prop(g, 'soda', x - 6 + i * 1.6, 1.32, bz);
  for (const y of [2.1, 2.9, 3.7]) {
    box(g, 0x666680, 16, 0.08, 0.35, x + 1, y, north + 0.5);
    for (let i = 0; i < 40; i++) add(g, bottle, glow([0x22e0ff, 0x6dff8a, 0xff5c7a, 0xffd23f][i % 4]), x - 6.8 + i * 0.4, y + 0.04, north + 0.5);
  }
  sign(scene, 'BAR', 2.4, 0.8, x + 1, 4.45, north + 0.34, 0, '#22e0ff', '#0b0720');

  // VIP-кабинки: внизу под южным балконом и наверху по трём сторонам
  let cabin = 0;
  const booth = (bx0, bz0, ry, level) => {
    const c = Math.cos(ry), sn = Math.sin(ry), across = Math.abs(sn) > 0.5;
    const at = (lx, lz) => [bx0 + lx * c + lz * sn, bz0 - lx * sn + lz * c];
    prop(g, 'booth', bx0, level + 0.05, bz0, ry);
    collide(bx0, bz0, across ? 2.4 : 4.8, across ? 4.8 : 2.4, level + 1.6, level);
    for (const lx of [-1.3, 0, 1.3]) {
      const [sx, sz0] = at(lx, -0.55);
      benches.push({ x: sx, z: sz0, y: level, ry });
    }
    const [tx, tz] = at(0, 0.45);
    prop(g, 'soda', tx + 0.2, level + 0.82, tz);
    prop(g, 'popcorn', tx - 0.25, level + 0.82, tz, 0, 0.55);
    if (level) {
      const [nx, nz0] = at(0, -1.12);
      sign(scene, `VIP ${++cabin}`, 1.4, 0.45, nx, level + 2.35, nz0, ry, '#ffd23f', '#3a0a22');
    }
  };
  for (let i = 0; i < 5; i++) {
    const bx0 = west + 4 + i * 6.3;
    booth(bx0, south - 1.6, Math.PI, 0);
    booth(bx0, south - 1.6, Math.PI, UP);
    booth(bx0, north + 1.6, 0, UP);
  }
  for (const o of [-6, 0, 6]) booth(west + 1.6, z + o, Math.PI / 2, UP);

  // столики у танцпола с высокими стульями
  for (const [tx, tz] of [[x + 10.5, z - 6], [x + 10.5, z - 2.8], [x + 10.5, z + 2.8], [x + 10.5, z + 6], [x + 13.8, z - 4.5], [x + 13.8, z + 4.5]]) {
    prop(g, 'cafe_table', tx, 0.1, tz);
    collide(tx, tz, 0.9, 0.9, 1.2);
    for (const s of [-1, 1]) {
      prop(g, 'stool', tx + s * 0.95, 0.1, tz, 0, 1.2);
      benches.push({ x: tx + s * 0.95, z: tz, y: 0, ry: -s * Math.PI / 2 });
    }
  }

  // два робота-официанта: внизу и на балконе
  const lane = (n, w0, s, level) => [[face - 2.5, n], [w0, n], [w0, s], [face - 2.5, s]].map(([px, pz]) => new THREE.Vector3(px, level, pz));
  waiters = [waiter(scene, lane(north + 4.6, west + 4.4, south - 4.2, 0)), waiter(scene, lane(north + 4.4, west + 4.4, south - 4.4, UP))];
}

// Робот ходит по своему маршруту; получив заказ, доезжает до гостя, ставит стакан и возвращается
let waiters = [];
export function serve(x, y, z) {
  waiters[y > UP / 2 ? 1 : 0]?.order(new THREE.Vector3(x, y > UP / 2 ? UP : 0, z));
}

function waiter(scene, path) {
  const robot = new THREE.Group();
  prop(robot, 'waiter', 0, 0.1, 0);
  scene.add(robot);
  const lengths = path.slice(1).map((p, i) => p.distanceTo(path[i]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const point = (s, out) => {
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
    return out.lerpVectors(path[i], path[i + 1], Math.min(1, s / lengths[i]));
  };
  const near = (target) => {
    let best = 0, dist = Infinity;
    const at = new THREE.Vector3();
    for (let s = 0; s <= total; s += 0.5) {
      const d = point(s, at).distanceTo(target);
      if (d < dist) [best, dist] = [s, d];
    }
    return best;
  };
  const queue = [], goal = new THREE.Vector3(), drinks = [];
  let s = 0, dir = 1, job = null, last = null;
  const moveTo = (to, step) => {
    const d = robot.position.distanceTo(to);
    if (d > 0.02) robot.rotation.y = Math.atan2(to.x - robot.position.x, to.z - robot.position.z);
    robot.position.lerp(to, d > step ? step / d : 1);
    return d <= step;
  };
  point(0, robot.position);
  animated.push((t) => {
    const dt = Math.min(0.1, t - (last ?? t));
    last = t;
    for (const drink of drinks.filter((d) => t > d.until)) {
      scene.remove(drink.node);
      drinks.splice(drinks.indexOf(drink), 1);
    }
    if (!job && queue.length) {
      const guest = queue.shift();
      job = { guest, s: near(guest), stage: 'lane' };
    }
    if (!job) {
      s += dir * 1.1 * dt;
      if (s > total || s < 0) {
        dir = -dir;
        s = Math.max(0, Math.min(total, s));
      }
      moveTo(point(s, goal), 3 * dt);
    } else if (job.stage === 'lane') {
      const step = 4 * dt;
      s += Math.sign(job.s - s) * Math.min(Math.abs(job.s - s), step);
      moveTo(point(s, goal), step * 1.5);
      if (Math.abs(job.s - s) < 0.05) job.stage = 'guest';
    } else if (job.stage === 'guest') {
      // останавливается в шаге от гостя
      goal.copy(job.guest).lerp(point(s, new THREE.Vector3()), Math.min(1, 1 / (job.guest.distanceTo(point(s, new THREE.Vector3())) || 1)));
      if (moveTo(goal, 2.5 * dt)) {
        job.stage = 'wait';
        job.until = t + 2.5;
        const node = prop(scene, 'soda', job.guest.x + 0.35, job.guest.y + 0.85, job.guest.z + 0.35, 0, 1.3);
        drinks.push({ node, until: t + 30 });
      }
    } else if (job.stage === 'wait') {
      if (t > job.until) job.stage = 'back';
    } else if (moveTo(point(s, goal), 2.5 * dt)) job = null;
  });
  return { order: (guest) => queue.length < 5 && queue.push(guest) };
}

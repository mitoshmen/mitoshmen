// Двухэтажный клуб: внизу танцпол, диджей и бар, наверху VIP-балкон. Снаружи мансардная крыша.
import * as THREE from 'three';
import { add, animated, benches, box, boxGeo, brickWall, canvasTexture, collide, door, lamp as glow, merge, shadow, sign, solid } from '../kit.js';
import { prop, hasProp, loadFood } from '../props.js';
import { animate, avatarsReady, makeAvatar } from '../avatar.js';
import { CLUB, DEPTH, HEIGHT as H, STAIR, UP } from './club-plan.js';
import { TOWN } from '../drive/towns.js';

const NAME = TOWN === 'almaty' ? 'BHB' : 'CLUB';

export { CLUB };


export function club(g, scene) {
  const { x, z, w, d } = CLUB;
  const face = x + w / 2, west = x - w / 2, north = z - d / 2, south = z + d / 2;
  const WALL = 0x2b2833, FLOOR = 0x26232e, GOLD = 0x17161b; // подвал: тёмный бетон и чёрный металл
  box(g, 0x1d1b23, w, 0.1, d, x, 0.05, z, 0.25);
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
    c.fillText(NAME, 256, 62);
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

  // танцпол: чёрное стекло, под ним в такт пробегает свет одной гаммы
  const colors = [0xff2f8f, 0x8a3dff, 0x3a5cff, 0xff4a4a];
  const tiles = colors.map((c) => new THREE.MeshBasicMaterial({ color: c })), seam = new THREE.MeshBasicMaterial({ color: 0x5a2f9a });
  const floor = new THREE.Group(); // плитки склеиваются по цветам, иначе телефон рисует их по одной
  const bed = new THREE.Mesh(boxGeo, seam);
  bed.scale.set(14.7, 0.02, 12.3);
  bed.position.set(x, 0.105, z);
  floor.add(bed);
  for (let i = 0; i < 12; i++)
    for (let k = 0; k < 10; k++) {
      const m = new THREE.Mesh(boxGeo, tiles[(i * 7 + k * 3 + ((i * k) % 5)) % 4]);
      m.scale.set(1.195, 0.03, 1.195);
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
    const beat = t * 2, step = Math.floor(beat);
    tiles.forEach((m, i) => m.color.setHex(colors[(step >> 2) % 4]).multiplyScalar(0.035 + (i === step % 4 ? 0.4 * (1 - (beat % 1)) : 0)));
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
  // прямые трубки и рамки вместо картинок
  const line = (len) => [[-len / 2, 0], [0, 0.001], [len / 2, 0]];
  const frame = (a, b) => [[-a, -b], [-a, 0], [-a, b], [0, b], [a, b], [a, 0], [a, -b], [0, -b]].map(([u, v]) => [u, v]);
  const bx = west + 0.36, nz = north + 0.36, sz = south - 0.36;
  for (const [o, c] of [[-9, 0xff2f8f], [9, 0x3a5cff]]) for (const y of [1.5, 2.1, 2.7]) neon(line(3.4), c, bx, y, z + o, Math.PI / 2);
  neon(frame(3.2, 0.95), 0xff3a4a, bx, 7.5, z, Math.PI / 2, true);
  sign(scene, NAME, 5.6, 1.5, bx + 0.05, 7.5, z, Math.PI / 2, '#ffffff', '#120d14');
  for (const o of [-8, 0, 8]) {
    neon(line(5), 0x8a3dff, x + o, 7.9, nz, 0);
    neon(line(5), 0xff2f8f, x + o, 7.9, sz, Math.PI);
  }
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

  // лазеры от балкона над диджеем
  const lasers = Array.from({ length: 10 }, (_, i) => {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(west + DEPTH, UP + 3.4, z + (i - 4.5) * 0.5), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: i % 2 ? 0x38ff8a : 0xff2f6a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    line.frustumCulled = false;
    scene.add(line);
    return line;
  });
  animated.push((t) => lasers.forEach((line, i) => {
    const p = line.geometry.attributes.position;
    p.setXYZ(1, x + 8 + Math.sin(t * 0.8 + i * 0.5) * 5, 0.4 + Math.abs(Math.sin(t * 1.3 + i * 0.3)) * 2, z + Math.sin(t * 1.1 + i * 0.9) * 9);
    p.needsUpdate = true;
  }));

  // пульт диджея и колонки под западным балконом
  prop(g, 'dj_deck', west + 1.5, 0.1, z, Math.PI / 2);
  collide(west + 1.5, z, 1, 3, 1.3);
  for (let i = -3; i <= 3; i++) prop(g, 'par_can', west + 0.7, UP - 0.55, z + i * 0.9);
  staff(scene, 'DJ Арман', { g: 0, outfit: 0, hair: 0, hairColor: 0, skin: 2, color: 0x23242c, hat: false }, west + 0.75, z, Math.PI / 2, true);
  staff(scene, 'Бармен Дана', { g: 1, outfit: 1, hair: 2, hairColor: 0, skin: 1, color: 0x23242c, hat: false }, x + 3, north + 1, 0, false);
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
  const onBar = ['glass_cocktail', 'shaker', 'glass_wine', 'ice_bucket', 'glass_strong', 'beer_tap', 'glass_long', 'glass_wine', 'shaker', 'glass_cocktail', 'beer_tap', 'ice_bucket', 'glass_long'];
  onBar.forEach((name, i) => prop(g, name, x - 6.6 + i * 1.25, 1.32, bz + (name === 'beer_tap' ? -0.1 : 0.12), name === 'beer_tap' ? Math.PI : 0, name.startsWith('glass') ? 1.15 : 1));
  for (const y of [2.1, 2.9, 3.7]) {
    box(g, 0x666680, 16, 0.08, 0.35, x + 1, y, north + 0.5);
    add(g, new THREE.BoxGeometry(16, 0.03, 0.03), glow(0xffb46a), x + 1, y - 0.06, north + 0.69);
    for (let i = 0; i < 38; i++) prop(g, ['bottle_a', 'bottle_b', 'bottle_c'][(i * 7 + Math.round(y)) % 3], x - 6.7 + i * 0.41, y + 0.04, north + 0.5, i);
  }
  sign(scene, 'BAR', 2.4, 0.8, x + 1, 4.45, north + 0.34, 0, '#ffb46a', '#120d14');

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
    prop(g, 'glass_long', tx + 0.2, level + 0.82, tz);
    prop(g, 'ice_bucket', tx + 0.55, level + 0.82, tz);
    prop(g, 'glass_wine', tx + 0.02, level + 0.82, tz - 0.12);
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
    prop(g, 'glass_cocktail', tx + 0.18, 0.95, tz - 0.1);
    prop(g, 'glass_long', tx - 0.2, 0.95, tz + 0.14);
    collide(tx, tz, 0.9, 0.9, 1.2);
    for (const s of [-1, 1]) {
      prop(g, 'stool', tx + s * 0.95, 0.1, tz, 0, 1.2);
      benches.push({ x: tx + s * 0.95, z: tz, y: 0, ry: -s * Math.PI / 2 });
    }
  }

  // два официанта: внизу и на балконе
  const lane = (n, w0, s, level) => [[face - 2.5, n], [w0, n], [w0, s], [face - 2.5, s]].map(([px, pz]) => new THREE.Vector3(px, level, pz));
  const bar = new THREE.Vector3(x + 1, 0, north + 3.6);
  waiters = [
    waiter(scene, 'Официант Нурлан', { g: 0, outfit: 1, hair: 0, hairColor: 0, skin: 1, color: 0xe9e5dc, hat: false }, lane(north + 4.6, west + 4.4, south - 4.2, 0), bar),
    waiter(scene, 'Официант Әсел', { g: 1, outfit: 1, hair: 1, hairColor: 1, skin: 0, color: 0xe9e5dc, hat: false }, lane(north + 4.4, west + 4.4, south - 4.4, UP), null),
  ];
}

// Персонаж клуба: появляется, когда загрузились модели, и двигается, только пока его видно
function staff(scene, name, look, px, pz, ry, dancing) {
  let a = null, last = 0;
  animated.push((t, camera) => {
    if (!a) {
      if (!avatarsReady()) return;
      a = makeAvatar(name, look);
      a.root.position.set(px, 0.1, pz);
      a.root.rotation.y = ry;
      if (dancing) a.danceUntil = Infinity;
      scene.add(a.root);
    }
    a.root.visible = Math.hypot(camera.position.x - px, camera.position.z - pz) < 42;
    const dt = Math.min(0.1, t - last);
    last = t;
    if (a.root.visible) animate(a, t, dt, false, false);
  });
}

// Официант ходит по залу; получив заказ, берёт напиток у бара, несёт гостю на подносе и отдаёт
const stand = new THREE.MeshLambertMaterial({ color: 0x4a2f20 });
const GLASS = { lemonade: 'glass_long', cocktail: 'glass_long', water: 'glass_long', tea: 'cup_tea', wine: 'glass_wine', night: 'glass_cocktail', strong: 'glass_strong' };
const dish = (item) => GLASS[item] ?? (loadFood(), hasProp(`food_${item}`) ? `food_${item}` : 'cup_tea'); // блюда — models/food.glb
let waiters = [];
export function serve(x, y, z, item, onArrive) {
  waiters[y > UP / 2 ? 1 : 0]?.order({ at: new THREE.Vector3(x, y > UP / 2 ? UP : 0, z), item, onArrive });
}

export function waiter(scene, name, look, path, bar, run = (fn) => animated.push(fn)) {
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
  const queue = [], goal = new THREE.Vector3(), here = new THREE.Vector3(), drinks = [];
  const home = bar ?? path[0]; // где берут напитки
  let a = null, carried = null, s = 0, dir = 1, job = null, last = null, moving = false;
  const moveTo = (to, step) => {
    here.set(to.x, to.y + 0.1, to.z);
    const root = a.root, d = root.position.distanceTo(here);
    moving = d > 0.02;
    if (moving) root.rotation.y = Math.atan2(here.x - root.position.x, here.z - root.position.z);
    root.position.lerp(here, d > step ? step / d : 1);
    return d <= step;
  };
  run((t, camera) => {
    if (!a) {
      if (!avatarsReady()) return;
      a = makeAvatar(name, look);
      prop(a.root, 'apron', 0, 0, 0);
      const tray = prop(a.root, 'tray', 0.34, 1.34, 0.36);
      a.tray = tray;
      point(0, a.root.position);
      scene.add(a.root);
    }
    const dt = Math.min(0.1, t - (last ?? t));
    last = t;
    for (const drink of drinks.filter((d) => t > d.until)) {
      scene.remove(drink.node);
      drinks.splice(drinks.indexOf(drink), 1);
    }
    if (!job && queue.length) {
      const guest = queue.shift();
      job = { ...guest, s: near(guest.at), stage: 'bar', from: near(home) };
    }
    moving = false;
    if (!job) {
      s += dir * 0.9 * dt;
      if (s > total || s < 0) {
        dir = -dir;
        s = Math.max(0, Math.min(total, s));
      }
      moveTo(point(s, goal), 3 * dt);
    } else if (job.stage === 'bar' || job.stage === 'lane') {
      // сначала по маршруту к бару, потом по маршруту к гостю
      const target = job.stage === 'bar' ? job.from : job.s;
      s += Math.sign(target - s) * Math.min(Math.abs(target - s), 4.5 * dt);
      const onPath = moveTo(point(s, goal), 6.5 * dt);
      if (Math.abs(target - s) < 0.05 && onPath) {
        if (job.stage === 'lane') job.stage = 'guest';
        else [job.stage, job.until] = ['pour', t + 1.2];
      }
    } else if (job.stage === 'pour') {
      if (t > job.until) {
        carried = prop(a.tray, dish(job.item), 0, 0.012, 0, 0, 1.25);
        job.stage = 'lane';
      }
    } else if (job.stage === 'guest') {
      // останавливается в шаге от гостя
      point(s, here);
      const off = here.distanceTo(job.at) || 1;
      goal.copy(job.at).lerp(here.clone(), Math.min(1, 1.1 / off));
      if (moveTo(goal, 3.2 * dt)) {
        a.root.rotation.y = Math.atan2(job.at.x - a.root.position.x, job.at.z - a.root.position.z);
        [job.stage, job.until] = ['give', t + 2];
      }
    } else if (job.stage === 'give') {
      if (t > job.until) {
        if (carried) a.tray.remove(carried);
        carried = null;
        // еду ставят на столик-поднос, напиток подают в руку
        const food = !GLASS[job.item], node = new THREE.Group();
        if (food) {
          for (const [r1, r2, h, y] of [[0.34, 0.34, 0.03, 0.8], [0.025, 0.025, 0.8, 0.4], [0.2, 0.22, 0.03, 0.015]]) add(node, new THREE.CylinderGeometry(r1, r2, h, 24), stand, 0, y, 0);
          prop(node, dish(job.item), 0, 0.82, 0, 0, 1.25);
        } else prop(node, dish(job.item), 0, 0.9, 0, 0, 1.5);
        node.position.set(job.at.x + (food ? 0.6 : 0.35), job.at.y, job.at.z + (food ? 0.6 : 0.35));
        scene.add(node);
        drinks.push({ node, until: t + 25 });
        job.onArrive?.(() => scene.remove(node));
        job.stage = 'back';
      }
    } else if (moveTo(point(s, goal), 3.2 * dt)) job = null;
    a.root.visible = !!job || Math.hypot(camera.position.x - a.root.position.x, camera.position.z - a.root.position.z) < 42;
    a.tray.visible = true;
    if (a.root.visible) animate(a, t, dt, moving, false);
  });
  return { order: (o) => queue.length < 5 && queue.push(o), hide: () => a && (a.root.visible = false) };
}

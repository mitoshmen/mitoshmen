// Всё, что стоит и движется в горах: дома, канатки, стадион, лестница плотины, трассы, лыжники вдали
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../kit.js';
import { fuse, shape, stockMaterial } from '../drive/stock.js';
import { HALF, LIFTS, LODGE, RINK, createCable, createCourse, fromRink, lane, rampsOf, runLine } from './plan.js';

const MASTS = [[-1708, -2255], [-1664, -2227], [-1633, -2191], [-1603, -2152], [-1801, -2178], [-1771, -2149], [-1742, -2113], [-1711, -2074]];
const JACKETS = [0xd8433b, 0x2f6fc4, 0xf2b632, 0x2fa38a, 0xe8e9ee, 0x7a3fa0, 0xf07a2a, 0x23262e];
const OFF = 2.6, BACK = 4.2; // канат идёт в 2,6 м от оси, колесо станции — на 4,2 м позади

// где в мире светло ночью: фонари трасс, дома, каток. Картинка кладётся на снег
export function lampsOf(plan) {
  const out = [];
  for (const [ids, step] of [[['professor'], 48], [['asiada'], 62], [['field'], 80]]) {
    const line = runLine(plan, ids), w = plan.runs.find((r) => r.id === ids[0]).w / 2 + 2;
    for (let s = 24, i = 0; s < line.long - 20; s += step, i++) out.push({ ...line.on(s, i % 2 ? w : -w), side: i % 2 ? 1 : -1 });
  }
  return out;
}
export function paintLights(plan) {
  const SIZE = 1024, k = SIZE / (HALF * 2), map = canvasTexture(SIZE, SIZE, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, SIZE, SIZE);
    c.globalCompositeOperation = 'lighter';
    const spot = (x, z, r, color) => {
      const a = (x + HALF) * k, b = (z + HALF) * k, g = c.createRadialGradient(a, b, 0, a, b, r * k);
      g.addColorStop(0, color);
      g.addColorStop(1, '#000');
      c.fillStyle = g;
      c.fillRect(a - r * k, b - r * k, r * k * 2, r * k * 2);
    };
    for (const l of lampsOf(plan)) spot(l.x, l.z, 42, '#a8a49a');
    for (const [x, z, , w] of plan.houses) spot(x, z, w / 2 + 16, '#4a3118');
    for (const [x, z] of Object.values(plan.stations)) spot(x, z, 44, '#6e5a3c');
    for (let s = 0; s < 400; s += 40) spot(...lane(s, 18), 62, '#3c4048');
    spot(...fromRink(0, -122), 60, '#5a4a36');
    for (let i = 0; i < plan.stairs.length; i += 3) spot(...plan.stairs[i], 22, '#3c3426');
  });
  map.flipY = false;
  return map;
}

export function createThings(scene, relief, plan, nodes, fine = true) {
  const root = new THREE.Group(), spot = new THREE.Object3D(), tint = new THREE.Color(), geo = new Map();
  scene.add(root);
  spot.rotation.order = 'YXZ';
  const part = (name) => geo.get(name) ?? geo.set(name, fuse(nodes.get(name))).get(name);
  // много одинаковых: list — [x, y, z, поворот, sx, sy, sz, цвет, наклон]
  function many(name, list, { shadow = false, geometry = part(name) } = {}) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geometry, stockMaterial, list.length);
    list.forEach(([x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, color, rx = 0], i) => {
      spot.position.set(x, y, z);
      spot.rotation.set(rx, ry, 0);
      spot.scale.set(sx, sy, sz);
      spot.updateMatrix();
      m.setMatrixAt(i, spot.matrix);
      m.setColorAt(i, tint.setHex(color ?? 0xffffff));
    });
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    m.computeBoundingSphere();
    root.add(m);
    return m;
  }
  const up = relief.height, rough = new Map();
  // упрощённая копия для дали: цвета и крыши берегём
  function plain(name, share = 0.12, slip = 0.06) {
    const known = `${name} ${share}`;
    if (rough.has(known)) return rough.get(known);
    const geo = part(name), { position: p, color, normal } = geo.attributes, look = new Float32Array(p.count * 6);
    for (let v = 0; v < p.count; v++) look.set([color.getX(v), color.getY(v), color.getZ(v), normal.getX(v), normal.getY(v), normal.getZ(v)], v * 6);
    const index = new Uint32Array(geo.index.array), [list] = MeshoptSimplifier.simplifyWithAttributes(index, p.array, 3, look, 6, [0.4, 0.4, 0.4, 0.15, 0.15, 0.15], null, Math.floor((index.length * share) / 3) * 3, slip, ['Prune']);
    const out = new THREE.BufferGeometry();
    for (const [key, value] of Object.entries(geo.attributes)) out.setAttribute(key, value);
    out.setIndex(new THREE.BufferAttribute(p.count > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
    rough.set(known, out);
    return out;
  }

  // ---------- дома, стянутые к своим контурам на карте. По районам, чтобы не рисовать то, что за спиной ----------
  const KIND = { hotel: [15, 44, 400, true], chalet_b: [11, 16, 110], chalet_a: [8, 9, 32], shed: [4, 6, 0] }, areas = new Map();
  for (const [x, z, y, w, d, turn, drop] of plan.houses) {
    const [name, [across, along, , wide]] = Object.entries(KIND).find(([, k]) => w * d > k[2]), sx = d / across, sz = w / along, sy = Math.min(1.5, Math.max(0.75, Math.sqrt(sx * sz)));
    const front = turn - (wide ? Math.PI / 2 : 0), low = up(x + Math.sin(front) * 9, z + Math.cos(front) * 9) > up(x - Math.sin(front) * 9, z - Math.cos(front) * 9); // фасадом под гору
    const key = `${name},${Math.floor(x / 420)},${Math.floor(z / 420)}`;
    if (!areas.has(key)) areas.set(key, []);
    areas.get(key).push([x, y + drop * 0.55, z, front + (low ? Math.PI : 0), wide ? sz : sx, sy, wide ? sx : sz]);
  }
  const blocks = [];
  for (const [key, list] of areas) {
    const [name] = key.split(','), near = many(name, list, { geometry: plain(name, 0.42, 0.012) }), far = many(name, list, { geometry: plain(name) });
    blocks.push({ near, far, x: near.boundingSphere.center.x, z: near.boundingSphere.center.z, r: near.boundingSphere.radius });
  }
  let sharp = 1;
  many('lodge', [[LODGE.x, up(LODGE.x, LODGE.z), LODGE.z, LODGE.turn]], { shadow: true });

  // ---------- стадион ----------
  many('medeu', [[RINK.x, 0, RINK.z, RINK.turn]]);
  many('mast', MASTS.map(([x, z]) => [x, up(x, z), z, Math.atan2(RINK.x - x, RINK.z - z)]));
  const ring = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const [x, z] = lane((i / 96) * (4 * RINK.half + 2 * Math.PI * 36.2), 36.2);
    ring[i ? 'lineTo' : 'moveTo'](x - RINK.x, RINK.z - z);
  }
  const PX = fine ? 2048 : 1024, SPAN = 200, ice = new THREE.Mesh(new THREE.ShapeGeometry(ring).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({
    map: canvasTexture(PX, PX, (c) => {
      c.fillStyle = '#dcebf6';
      c.fillRect(0, 0, PX, PX);
      const at = ([x, z]) => [((x - RINK.x) / SPAN + 0.5) * PX, ((z - RINK.z) / SPAN + 0.5) * PX];
      c.lineWidth = PX / 1024;
      for (let i = 0; i < 1500; i++) { // царапины от коньков
        const [x, y] = at(lane(Math.random() * 460, Math.random() * 36)), a = Math.random() * 7, l = (6 + Math.random() * 26) * (PX / 1024);
        c.strokeStyle = i % 2 ? '#ffffff88' : '#b4cfe455';
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.7) * l, y + Math.sin(a + 0.7) * l);
        c.stroke();
      }
      for (const [r, color, w] of [[25.5, '#d2453f', 1.3], [30.2, '#2f6fc4', 1.3], [34.6, '#d2453f', 1.3]]) {
        c.strokeStyle = color;
        c.lineWidth = w * (PX / 1024);
        c.beginPath();
        const long = 4 * RINK.half + 2 * Math.PI * r;
        for (let i = 0; i <= 200; i++) c[i ? 'lineTo' : 'moveTo'](...at(lane((i / 200) * long, r)));
        c.stroke();
      }
      c.strokeStyle = '#d2453f';
      c.lineWidth = 3 * (PX / 1024);
      c.beginPath();
      c.moveTo(...at(fromRink(24, -RINK.half)));
      c.lineTo(...at(fromRink(36, -RINK.half)));
      c.stroke();
      // в середине — свой орнамент: солнце из бараньих рогов
      const [x, y] = at([RINK.x, RINK.z]);
      c.strokeStyle = '#c8964a';
      c.lineWidth = 3;
      c.translate(x, y);
      c.scale(PX / 1024, PX / 1024);
      c.translate(-x, -y);
      for (let i = 0; i < 8; i++) {
        c.save();
        c.translate(x, y);
        c.rotate((i * Math.PI) / 4);
        for (const s of [-1, 1]) {
          c.beginPath();
          c.moveTo(0, 18);
          c.bezierCurveTo(0, 44, s * 22, 52, s * 20, 38);
          c.bezierCurveTo(s * 18, 28, s * 8, 32, s * 11, 39);
          c.stroke();
        }
        c.restore();
      }
      c.beginPath();
      c.arc(x, y, 16, 0, 7);
      c.stroke();
    }),
  }));
  ice.material.emissiveMap = ice.material.map; // под прожекторами
  const uv = ice.geometry.attributes.uv, pos = ice.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / SPAN + 0.5, 0.5 - pos.getZ(i) / SPAN);
  ice.position.set(RINK.x, 0.05, RINK.z);
  ice.receiveShadow = true;
  root.add(ice);

  // ---------- 842 ступени на плотину ----------
  const steps = createCourse(plan, 'stairs').line, tread = [], rail = [];
  for (let i = 0; i < 842; i++) {
    const p = steps.on(((i + 0.5) / 842) * steps.long);
    tread.push([p.x, up(p.x, p.z) + 0.05, p.z, p.h]);
  }
  const box = new THREE.BoxGeometry(3.4, 0.34, steps.long / 842 + 0.06), n = box.attributes.position.count;
  box.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.56), 3)).setAttribute('extra', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  box.deleteAttribute('uv');
  many('step', tread, { geometry: box });
  for (const side of [-1.75, 1.75]) for (let s = 0; s < steps.long - 3; s += 3) {
    const a = steps.on(s, side), b = steps.on(s + 3, side), ya = up(a.x, a.z), yb = up(b.x, b.z);
    rail.push(a.x, ya + 1.05, a.z, b.x, yb + 1.05, b.z, a.x, ya + 0.6, a.z, b.x, yb + 0.6, b.z, a.x, ya, a.z, a.x, ya + 1.05, a.z);
  }

  // ---------- канатки ----------
  const lines = {}, ropes = [], shafts = [], heads = [], ends = [];
  for (const [id, posts] of Object.entries(plan.lifts)) {
    const cable = createCable(posts), h0 = cable.on(1).h, h1 = cable.on(cable.long - 1).h;
    for (const [end, h] of [['low', h0], ['high', h1 + Math.PI]]) {
      const [x, z, y] = plan.stations[`${id}_${end}`];
      ends.push([x, y, z, h]);
    }
    posts.slice(1, -1).forEach(([x, z, y, tall], i) => {
      shafts.push([x, y - 1.5, z, 0, 1 + tall / 45, tall + 0.8, 1 + tall / 45]);
      heads.push([x, y + tall, z, cable.on(cable.at[i + 1]).h]);
    });
    for (const off of [-OFF, OFF]) for (let s = 0; s < cable.long; s += 12) {
      const a = cable.rope(s, off), b = cable.rope(Math.min(cable.long, s + 12), off);
      ropes.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const lift = LIFTS[id];
    if (!lift) continue;
    const L = cable.long + BACK * 2, arc = Math.PI * OFF, loop = 2 * (L + arc), count = Math.floor(loop / lift.gap), seats = Array.from({ length: count }, (_, i) => ({ u: (i * loop) / count, box: !lift.chairs || i % 3 === 0 }));
    const boxes = seats.filter((q) => q.box).length, mesh = (name, k) => {
      if (!k) return null;
      const m = new THREE.InstancedMesh(part(name), stockMaterial, k);
      m.frustumCulled = false;
      root.add(m);
      return m;
    };
    const out = { h: 0, x: 0, y: 0, z: 0 };
    // место на петле каната: вверх правым бортом, вниз левым, на станциях — вокруг колеса
    const place = (u) => {
      u = ((u % loop) + loop) % loop;
      const back = u >= L + arc, v = back ? u - L - arc : u;
      if (v < L) {
        const s = back ? cable.long + BACK - v : v - BACK, p = cable.rope(s, back ? -OFF : OFF), over = s < 0 ? s : s > cable.long ? s - cable.long : 0;
        out.h = p.h + (back ? Math.PI : 0);
        out.x = p.x + Math.sin(p.h) * over;
        out.z = p.z + Math.cos(p.h) * over;
        out.y = p.y;
      } else { // разворот
        const a = (v - L) / OFF, low = back, p = cable.rope(low ? 0 : cable.long), s = low ? -1 : 1, fx = Math.sin(p.h) * s, fz = Math.cos(p.h) * s;
        const cx = p.x + fx * BACK, cz = p.z + fz * BACK, rx = -fz, rz = fx; // вправо по ходу
        out.x = cx + rx * Math.cos(a) * OFF + fx * Math.sin(a) * OFF;
        out.z = cz + rz * Math.cos(a) * OFF + fz * Math.sin(a) * OFF;
        out.y = p.y;
        out.h = Math.atan2(fx, fz) + a;
      }
      return out;
    };
    lines[id] = { id, cable, lift, loop, L, arc, seats, place, clock: 0, cabin: mesh('cabin', boxes), glass: mesh('cabin_glass', boxes), chair: mesh('chair', count - boxes) };
  }
  many('station', ends, { shadow: true });
  many('pylon_shaft', shafts);
  many('pylon_head', heads);
  const wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ropes, 3)), new THREE.LineBasicMaterial({ color: 0x23262d }));
  const railing = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rail, 3)), new THREE.LineBasicMaterial({ color: 0x6b7078 }));
  root.add(wire, railing);

  function haul(line, dt, eye, mine) {
    line.clock += dt * (mine ? line.lift.speed : 6);
    const [ax, az] = line.cable.posts[0], [bx, bz] = line.cable.posts.at(-1), seen = Math.hypot((ax + bx) / 2 - eye.x, (az + bz) / 2 - eye.z) < line.cable.long / 2 + 1500;
    for (const m of [line.cabin, line.glass, line.chair]) if (m) m.visible = seen;
    if (!seen) return;
    let a = 0, b = 0;
    for (const q of line.seats) {
      const p = line.place(q.u + line.clock);
      spot.position.set(p.x, p.y, p.z);
      spot.rotation.set(0, p.h, Math.sin(line.clock * 0.05 + q.u) * 0.02);
      spot.scale.setScalar(1);
      spot.updateMatrix();
      if (q.box) {
        line.cabin.setMatrixAt(a, spot.matrix);
        line.glass.setMatrixAt(a++, spot.matrix);
      } else line.chair.setMatrixAt(b++, spot.matrix);
    }
    for (const m of [line.cabin, line.glass, line.chair]) if (m) m.instanceMatrix.needsUpdate = true;
  }

  // ---------- трассы: фонари, трамплины, старты, сетки ----------
  const lamps = lampsOf(plan);
  many('lamp', lamps.map(({ x, z, h, side }) => [x, up(x, z), z, h + (side > 0 ? -Math.PI / 2 : Math.PI / 2)]));
  const glowGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...lamps.flatMap((l) => [l.x, up(l.x, l.z) + 8.9, l.z]), ...MASTS.flatMap(([x, z]) => [x, up(x, z) + 32.5, z]), ...Object.values(plan.stations).flatMap(([x, z, y]) => [x, y + 6, z])], 3));
  const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({ size: 13, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, color: 0xffe2b0, map: canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.12, '#ffffffb0');
    g.addColorStop(0.4, '#ffffff22');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }) }));
  root.add(glow);
  const jumps = rampsOf(plan).map((r) => {
    const g = part('kicker').clone(), at = g.attributes.position, s = Math.sin(r.h), c = Math.cos(r.h);
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), wx = r.x + x * c + z * s, wz = r.z - x * s + z * c;
      at.setXYZ(i, wx, y + up(wx, wz), wz);
    }
    g.computeVertexNormals();
    return g;
  });
  const kick = new THREE.Mesh(mergeGeometries(jumps), stockMaterial);
  kick.receiveShadow = true;
  root.add(kick);
  relief.ramps.push(...rampsOf(plan)); // высоты взяли — теперь трамплины чувствуют и лыжи
  const starts = [], finishes = [];
  for (const id of ['slalom', 'giant', 'downhill']) {
    const { gates } = createCourse(plan, id), a = gates[0], b = gates.at(-1);
    starts.push([a.x, up(a.x, a.z), a.z, a.h + Math.PI]);
    if (!finishes.some((f) => Math.hypot(f[0] - b.x, f[2] - b.z) < 20)) finishes.push([b.x, up(b.x, b.z), b.z, b.h + Math.PI]);
  }
  many('arch_start', starts, { shadow: true });
  many('arch_finish', finishes, { shadow: true });
  const base = runLine(plan, ['professor']), nets = [], guns = [];
  for (let s = base.long - 150; s < base.long - 45; s += 6.1) for (const off of [-24, 24]) {
    const p = base.on(s, off);
    nets.push([p.x, up(p.x, p.z), p.z, p.h + Math.PI / 2]);
  }
  many('net', nets);
  for (const id of ['asiada', 'field']) {
    const line = runLine(plan, [id]);
    for (let s = 90; s < line.long; s += 190) {
      const p = line.on(s, 27);
      guns.push([p.x, up(p.x, p.z), p.z, p.h + 2.2]);
    }
  }
  many('snowgun', guns);
  const [px, pz, py] = plan.stations.combi2_high;
  many('viewpoint', [[px + 34, Math.max(py, up(px + 34, pz - 22)) + 0.15, pz - 22, 0.6]], { shadow: true });

  // указатели
  const boards = [['Шымбулак', '2 290 м', 100, 1098, 2.3], ['Средняя станция', '2 820 м', 1604, 2098, -2.4], ['Лестница на плотину', '842 ступени', -1462, -1781, Math.PI], ['Каток Медеу', '1 691 м', ...fromRink(-14, -117), RINK.turn + Math.PI]];
  many('signpost', boards.map(([, , x, z, h]) => [x, up(x, z), z, h]));
  for (const [name, more, x, z, h] of boards) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.25), new THREE.MeshLambertMaterial({ map: canvasTexture(528, 200, (c) => {
      c.fillStyle = '#14506b';
      c.fillRect(0, 0, 528, 200);
      c.strokeStyle = '#e0b45a';
      c.lineWidth = 6;
      c.strokeRect(10, 10, 508, 180);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = '700 52px Inter, Arial, sans-serif';
      c.fillText(name, 264, 92, 480);
      c.fillStyle = '#ffd78a';
      c.font = '600 40px Inter, Arial, sans-serif';
      c.fillText(more, 264, 154, 480);
    }) }));
    plate.position.set(x + Math.sin(h) * 0.135, up(x, z) + 1.8, z + Math.cos(h) * 0.135);
    plate.rotation.y = h;
    root.add(plate);
  }
  // машины на парковках: те же, что в городе
  if (shape('parked_a')) {
    const cars = { parked_a: [], parked_b: [], parked_c: [], parked_d: [], parked_e: [], parked_f: [] }, names = Object.keys(cars);
    let i = 0;
    for (const flat of plan.park) {
      const xs = flat.filter((_, k) => k % 2 === 0), zs = flat.filter((_, k) => k % 2), inside = (x, z) => {
        let odd = false;
        for (let a = 0, b = xs.length - 1; a < xs.length; b = a++) if (zs[a] > z !== zs[b] > z && x < ((xs[b] - xs[a]) * (z - zs[a])) / (zs[b] - zs[a]) + xs[a]) odd = !odd;
        return odd;
      };
      for (let z = Math.min(...zs) + 3; z < Math.max(...zs) && i < 260; z += 11) for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += 2.9) if (++i % 3 && inside(x, z) && inside(x, z + 4) && Math.hypot(x + 1745, z + 2352) > 12) cars[names[(i * 5 + (i >> 2)) % 6]].push([x, up(x, z), z, i % 5 ? 0 : Math.PI, 1, 1, 1, JACKETS[(i * 7) % 8]]);
    }
    for (const name of names) if (shape(name)) many(name, cars[name], { geometry: shape(name) });
  }

  // ---------- люди вдали: катаются по часам, у всех игроков одинаково ----------
  const tracks = ['asiada', 'professor', 'field', 'talgar'].map((id) => ({ line: runLine(plan, [id]), w: plan.runs.find((r) => r.id === id).w }));
  const crowd = (name, k) => {
    const m = new THREE.InstancedMesh(part(name), stockMaterial, k);
    for (let i = 0; i < k; i++) m.setColorAt(i, tint.setHex(JACKETS[(i * 5) % 8]));
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const skiers = crowd('skier', 26), skaters = crowd('skater', 16), seen = [];
  function people(t, eye) {
    seen.length = 0;
    const ski = Math.hypot(eye.x - 1100, eye.z - 1800) < 2600, near = Math.hypot(eye.x - RINK.x, eye.z - RINK.z) < 900;
    skiers.visible = ski;
    skaters.visible = near;
    if (ski) for (let i = 0; i < 26; i++) {
      const { line, w } = tracks[i % 4], v = 7 + (i % 5) * 1.3, s = (t * v + i * 311) % line.long, wave = 16 + (i % 3) * 5, off = Math.sin(s / wave + i) * w * 0.27 + ((i % 3) - 1) * 4, p = line.on(s, off), a = -Math.atan((Math.cos(s / wave + i) * w * 0.27) / wave), g = relief.ground(p.x, p.z), h = p.h + a, fx = Math.sin(h), fz = Math.cos(h);
      spot.position.set(p.x, g.y, p.z);
      spot.rotation.set(-Math.atan(g.dx * fx + g.dz * fz), h, a * 0.5);
      spot.scale.setScalar(1.04);
      spot.updateMatrix();
      skiers.setMatrixAt(i, spot.matrix);
      seen.push(p.x, p.z);
    }
    if (near) for (let i = 0; i < 16; i++) {
      const r = 14 + ((i * 7) % 20), s = t * (3 + (i % 4)) + i * 47, [x, z] = lane(s, r), [ax, az] = lane(s + 0.6, r);
      spot.position.set(x, 0.05, z);
      spot.rotation.set(0.06, Math.atan2(ax - x, az - z) + Math.sin(t * 2.4 + i) * 0.16, Math.sin(t * 2.4 + i) * 0.09);
      spot.scale.setScalar(1.04);
      spot.updateMatrix();
      skaters.setMatrixAt(i, spot.matrix);
      seen.push(x, z);
    }
    skiers.instanceMatrix.needsUpdate = skaters.instanceMatrix.needsUpdate = true;
  }

  // ---------- ворота забега ----------
  const poles = new THREE.InstancedMesh(part('gate_pole'), stockMaterial, 60);
  poles.frustumCulled = poles.visible = false;
  root.add(poles);
  function gates(course) {
    poles.visible = !!course;
    if (!course) return;
    let n = 0;
    course.gates.forEach((g, i) => {
      if (i === 0 || i === course.gates.length - 1) return;
      for (const side of [-1, 1]) {
        const x = g.x - Math.cos(g.h) * (g.wide / 2) * side, z = g.z + Math.sin(g.h) * (g.wide / 2) * side, big = { stairs: 0, lap: 0.7, slalom: 1.1, giant: 1.5 }[course.id] ?? 2.2;
        spot.position.set(x, up(x, z), z);
        spot.rotation.set(0, g.h + (side > 0 ? 0 : Math.PI), 0);
        spot.scale.setScalar(big);
        spot.updateMatrix();
        poles.setMatrixAt(n, spot.matrix);
        poles.setColorAt(n++, tint.setHex(g.red ? 0xe0322d : 0x2467d8));
      }
    });
    poles.count = n;
    poles.instanceMatrix.needsUpdate = true;
    poles.instanceColor.needsUpdate = true;
  }

  // следующие ворота подсвечены двумя лучами
  const beam = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 7, 8, 1, true).translate(0, 3.5, 0), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.55, depthWrite: false }), 2);
  beam.frustumCulled = beam.visible = false;
  root.add(beam);
  function point(g) {
    beam.visible = !!g;
    if (!g) return;
    [-1, 1].forEach((side, i) => {
      const x = g.x - Math.cos(g.h) * (g.wide / 2) * side, z = g.z + Math.sin(g.h) * (g.wide / 2) * side;
      beam.setMatrixAt(i, spot.matrix.makeTranslation(x, up(x, z), z));
    });
    beam.instanceMatrix.needsUpdate = true;
  }

  return {
    root, lines, part, gates, point, seen,
    boxes: (name) => new THREE.Mesh(part(name), stockMaterial),
    set: (day) => ((ice.material.emissive ??= new THREE.Color()).setScalar((1 - day) * 0.42), (glow.visible = day < 0.6), (glow.material.opacity = 1 - day)),
    level: (q) => (sharp = [0, 0.35, 0.75, 1.4][q]),
    frame(dt, t, eye, riding) {
      for (const b of blocks) {
        b.near.visible = Math.hypot(b.x - eye.x, b.z - eye.z) < b.r * (sharp ? 1 : 0.5) + 260 * sharp;
        b.far.visible = !b.near.visible;
      }
      for (const id in lines) haul(lines[id], dt, eye, riding === id);
      people(t, eye);
    },
  };
}

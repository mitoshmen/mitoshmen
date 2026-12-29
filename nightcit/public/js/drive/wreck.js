// Что ломается на улице: деревья, столбы, заборы, отбойник, стоящие машины. Поломка — короткая запись
// { n: вещь, x, z: где стояла, d: куда толкнули, f: сила, м/с, a: в какое место }, она уходит другим игрокам и живёт четыре минуты.
import * as THREE from 'three';
import { bake, shape, stockMaterial } from './stock.js';
import { felled, tallOf } from './trees.js';
import { crumple } from './crumple.js';
import { dentOf, fold } from './dents.js';

export const BEND = 1.7, LIFE = 240e3; // половина ширины прогиба отбойника, м; сколько лежит обломанное, мс
export const keyOf = (n, x, z) => `${n}:${Math.round(x)}:${Math.round(z)}`;
const BOX = { x: 0.86, nose: 2.25, tail: -2.25 }; // стоящая машина
const STUMP = { birch: ['birch', 1], spruce: ['fir', 1.1], silver: ['fir', 0.85], pine: ['fir', 1], poplar: ['dark', 0.95], ash: ['dark', 0.95], elm: ['dark', 1.1] };
const BITS = ['wood', 'bark', 'glass', 'panel', 'plastic', 'leaf', 'brick', 'bumper', 'lamp'], ROOM = 36;
const GREEN = { winter: 0xffffff, spring: 0x86b04a, summer: 0x5d8a36, autumn: 0xc9882e };
const rnd = (v = 1) => (Math.random() - 0.5) * 2 * v, UP = new THREE.Vector3(0, 1, 0);

export function createWreck({ scene, streets, fx, sound, blocked, much = () => 1, season = () => ({ name: 'winter', cover: 1 }) }) {
  const records = new Map(), pieces = new Map(), moving = new Set(), zero = new THREE.Matrix4().makeScale(0, 0, 0), axis = new THREE.Vector3(), turn = new THREE.Quaternion();
  let eye = { x: 0, z: 0 }, looked = 0;

  // ---------- мелкие обломки ----------
  const bits = new Map(), spot = new THREE.Object3D(), tone = new THREE.Color();
  function pool(name) {
    if (!bits.has(name)) {
      const mesh = Object.assign(new THREE.InstancedMesh(shape(`bit_${name}`), stockMaterial, ROOM), { frustumCulled: false, count: 0, castShadow: true });
      mesh.setColorAt(0, tone.setHex(0xffffff));
      scene.add(mesh);
      bits.set(name, { mesh, list: [], next: 0 });
    }
    return bits.get(name);
  }
  // n кусков из точки; way и v — куда и как быстро летят
  function burst(name, n, x, y, z, way, v, { color = 0xffffff, size = 1, wide = 0.3, up = 2.5 } = {}) {
    const p = pool(name);
    for (let i = Math.round(n * much()); i > 0; i--) {
      const a = way + rnd(0.75), fast = v * (0.3 + Math.random() * 0.8), k = p.next++ % ROOM;
      p.list[k] = {
        x: x + rnd(wide), y: Math.max(0.1, y + rnd(wide)), z: z + rnd(wide), vx: Math.sin(a) * fast, vy: up * (0.4 + Math.random()), vz: Math.cos(a) * fast,
        rx: rnd(3), ry: rnd(3), rz: rnd(3), sx: rnd(14), sy: rnd(9), sz: rnd(14), size: size * (0.7 + Math.random() * 0.6), life: 14 + Math.random() * 10, floor: y > -2 ? 0.08 : -99,
      };
      p.mesh.setColorAt(k, tone.setHex(color));
      p.mesh.count = Math.max(p.mesh.count, k + 1);
    }
    p.mesh.instanceColor.needsUpdate = true;
    p.busy = true;
  }
  function fly(dt) {
    for (const p of bits.values()) {
      if (!p.busy) continue;
      p.busy = false;
      p.list.forEach((q, k) => {
        if (q.life > 0) {
          q.life -= dt;
          p.busy = true;
          if (!q.still) {
            q.vy -= 9.8 * dt;
            for (const a of ['x', 'y', 'z']) {
              q[a] += q[`v${a}`] * dt;
              q[`r${a}`] += q[`s${a}`] * dt;
            }
            if (q.y < q.floor) {
              q.y = q.floor;
              if (Math.abs(q.vy) < 1.2 && Math.hypot(q.vx, q.vz) < 0.7) Object.assign(q, { still: true, rx: 0, rz: 0 });
              q.vy *= -0.32;
              for (const a of ['vx', 'vz', 'sx', 'sy', 'sz']) q[a] *= 0.55;
            }
          }
        }
        spot.position.set(q.x, q.y, q.z);
        spot.rotation.set(q.rx, q.ry, q.rz);
        spot.scale.setScalar(q.size * Math.max(0, Math.min(1, q.life)));
        spot.updateMatrix();
        p.mesh.setMatrixAt(k, spot.matrix);
      });
      p.mesh.instanceMatrix.needsUpdate = true;
      if (!p.busy) p.mesh.count = 0;
    }
  }

  // искры: короткие штрихи вдоль полёта
  const SPARKS = 48, spark = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 6), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * 6), 3)),
    new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  Object.assign(spark, { frustumCulled: false, visible: false });
  scene.add(spark);
  const flying = Array.from({ length: SPARKS }, () => ({ life: 0 }));
  let nextSpark = 0;
  function sparks(n, x, y, z, vx, vz) {
    for (let i = Math.ceil(n * much()); i > 0; i--) Object.assign(flying[nextSpark++ % SPARKS], { x: x + rnd(0.1), y: y + rnd(0.15), z: z + rnd(0.1), vx: vx * Math.random() + rnd(2.4), vy: 1 + Math.random() * 3.4, vz: vz * Math.random() + rnd(2.4), life: 0.25 + Math.random() * 0.45 });
    spark.visible = true;
  }
  function glint(dt) {
    if (!spark.visible) return;
    const { position: at, color } = spark.geometry.attributes;
    let any = false;
    flying.forEach((q, i) => {
      q.life -= dt;
      const on = q.life > 0 ? Math.min(1, q.life * 4) : 0;
      if (on) {
        any = true;
        q.vy -= 12 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        if (q.y < 0.05) q.vy = Math.abs(q.vy) * 0.4, q.y = 0.05;
      }
      at.setXYZ(i * 2, q.x ?? 0, q.y ?? 0, q.z ?? 0);
      at.setXYZ(i * 2 + 1, (q.x ?? 0) - (q.vx ?? 0) * 0.03, (q.y ?? 0) - (q.vy ?? 0) * 0.03, (q.z ?? 0) - (q.vz ?? 0) * 0.03);
      color.setXYZ(i * 2, on * 1.6, on * 1.1, on * 0.5);
      color.setXYZ(i * 2 + 1, on * 0.9, on * 0.25, 0);
    });
    at.needsUpdate = color.needsUpdate = true;
    spark.visible = any;
  }

  // ---------- вещи ----------
  function hide(group, what) {
    const mesh = what.n === 'tree' ? group.userData.woods : group.userData.meshes[what.n];
    if (!mesh) return false;
    what.was = new THREE.Matrix4();
    mesh.getMatrixAt(what.i, what.was);
    mesh.setMatrixAt(what.i, zero);
    mesh.instanceMatrix.needsUpdate = true;
    what.mesh = mesh;
    return true;
  }
  // фонарь или светофор погас: сияние, конус и пятно на дороге
  function darken(group, what) {
    const u = group.userData, lx = what.x - group.position.x, lz = what.z - group.position.z;
    let done = false;
    const pick = (list, far, at) => list.reduce((best, h, i) => { const d = Math.hypot(at(h)[0], at(h)[1]); return d < (best?.d ?? far) ? { d, i } : best; }, null)?.i;
    if (/lamp/.test(what.n)) {
      const i = pick(u.heads, 4.6, (h) => [h[0] - lx, h[2] - lz]), k = pick(u.shines, 5.6, (s) => [s[0] - what.x, s[1] - what.z]);
      if (i !== undefined) {
        u.halos.geometry.attributes.lamp.setXYZW(i, 0, 0, 0, 0);
        u.halos.geometry.attributes.lamp.needsUpdate = true;
        const n = u.heads.slice(0, i).filter((h) => h[3] < 2).length;
        if (u.beams && u.heads[i][3] < 2) u.beams.setMatrixAt(n, zero), (u.beams.instanceMatrix.needsUpdate = true);
      }
      if (k !== undefined) {
        const s = u.shines[k] = [...u.shines[k]];
        s[4] = 0;
      }
      done = true;
    }
    if (what.n === 'traffic_light' && u.lamps) {
      u.lamps.heads.forEach((h, i) => {
        if (Math.hypot(h.x - lx, h.z - lz) > 5.2) return;
        h.dead = true;
        for (let k = 0; k < 3; k++) u.lamps.mesh.setMatrixAt(i * 3 + k, zero);
      });
      u.lamps.mesh.instanceMatrix.needsUpdate = true;
    }
    if (done) streets.dirty();
  }

  function piece(group, what, rec) {
    const root = new THREE.Group(), own = [], add = (mesh) => (own.push(mesh.geometry), Object.assign(mesh, { castShadow: true }));
    root.position.set(what.x, what.y, what.z);
    scene.add(root);
    const p = { root, own, what, group, rec, d: rec.d, angle: 0.03, w: 0, slid: 0, v: 0 };
    if (what.n === 'tree') {
      const [skin, wide] = STUMP[what.kind], cut = (skin === 'fir' ? 0.4 : 0.52) * Math.sqrt(what.k), k = wide * Math.sqrt(what.k), stump = new THREE.Mesh(shape(`stump_${skin}`), stockMaterial), butt = new THREE.Mesh(shape(`butt_${skin}`), stockMaterial);
      stump.scale.setScalar(k);
      stump.rotation.y = what.x * 7;
      butt.scale.setScalar(k);
      p.tall = tallOf(what.kind) * what.k;
      p.arm = new THREE.Group();
      p.arm.add(add(felled(what.kind, what.k, cut)), butt);
      p.cut = cut;
      root.add(stump, p.arm);
      Object.assign(p, { w: Math.min(1.1, 0.25 + rec.f * 0.035), most: 1.47, crown: p.tall / 3.4 });
    } else {
      const geo = bake([[what.n, 0, 0, 0, what.k, what.color ?? null]]);
      const glow = geo.attributes.extra;
      for (let i = 0; i < glow.count; i++) if (glow.getX(i) > 0) glow.setX(i, 0); // лампы погасли
      geo.computeBoundingBox();
      const { min, max } = geo.boundingBox, mesh = add(new THREE.Mesh(geo, stockMaterial));
      mesh.rotation.y = what.r;
      p.arm = new THREE.Group().add(mesh);
      p.mesh = mesh;
      root.add(p.arm);
      if (what.flat) p.d = Math.cos(what.r - rec.d) >= 0 ? what.r : what.r + Math.PI; // забор ложится плашмя
      const side = Math.abs(Math.sin(p.d - what.r)) * (max.x - min.x) / 2 + Math.abs(Math.cos(p.d - what.r)) * (max.z - min.z) / 2;
      p.tall = max.y;
      p.lift = Math.min(0.5, side);
      p.most = Math.PI / 2 - Math.min(0.12, 0.25 / p.tall);
      if (what.heavy) p.push = true;
      else {
        p.w = Math.min(7, 0.3 + rec.f * (p.tall > 4 ? 0.06 : 0.45));
        p.v = p.tall > 4 ? Math.min(1.5, rec.f * 0.1) : Math.min(9, rec.f * 0.5);
        if (/lamp|light|charger|sign/.test(what.n)) {
          const stub = new THREE.Mesh(shape('pole_stub'), stockMaterial);
          stub.scale.setScalar(p.tall > 4 ? 1 : 0.55);
          root.add(stub);
        }
      }
    }
    if (p.push) shift(p, rec);
    return p;
  }
  // бак или стоящая машина отъезжает и мнётся
  function shift(p, rec) {
    const { what } = p, far = Math.min(3.2, rec.f * rec.f * 0.0075), from = p.root.position;
    let go = far;
    while (go > 0.1 && blocked(from.x + Math.sin(rec.d) * go, from.z + Math.cos(rec.d) * go)) go -= 0.4;
    go = Math.max(0, go);
    const yaw = Math.sin(rec.d - (what.r + (p.yaw ?? 0))) * Math.sign(rec.a || 1) * Math.min(0.32, rec.f * 0.016);
    p.from = { x: from.x, z: from.z, yaw: p.yaw ?? 0 };
    p.to = { x: from.x + Math.sin(rec.d) * go, z: from.z + Math.cos(rec.d) * go, yaw: (p.yaw ?? 0) + yaw };
    p.k = 0;
    if (!what.n.startsWith('parked')) return;
    const h = rec.d - what.r - (p.yaw ?? 0), nx = Math.sin(h), nz = Math.cos(h), end = Math.abs(nz) > 0.6;
    const dent = dentOf(rec.f * 1.15, { nx, nz, along: end ? -Math.sign(nz) * 2.3 : rec.a, side: end ? rec.a * 0.4 : -Math.sign(nx) * 0.9 }, BOX);
    p.dents = [...(p.dents ?? []), dent].slice(-5);
    const geo = crumple(p.plain ??= p.mesh.geometry, p.dents);
    if (geo) p.own.push((p.mesh.geometry = geo));
  }
  function settle(p) { // стоячая вещь на новом месте: и врезаться теперь надо туда
    const { what } = p, sin = Math.sin(what.r + p.yaw), cos = Math.cos(what.r + p.yaw);
    what.solids.forEach((s, i) => {
      const d = what.solids.length > 1 ? [-1.3, 1.3][i] : 0;
      [s[0], s[1]] = [p.root.position.x + sin * d, p.root.position.z + cos * d];
    });
  }

  function pose(p) {
    if (p.push) {
      const e = 1 - (1 - p.k) ** 2;
      p.yaw = p.from.yaw + (p.to.yaw - p.from.yaw) * e;
      p.root.position.set(p.from.x + (p.to.x - p.from.x) * e, p.what.y, p.from.z + (p.to.z - p.from.z) * e);
      p.arm.rotation.y = p.yaw;
      settle(p);
      return;
    }
    turn.setFromAxisAngle(axis.set(Math.cos(p.d), 0, -Math.sin(p.d)), p.angle);
    const down = Math.min(1, p.angle / p.most);
    if (p.cut) {
      p.arm.quaternion.copy(turn);
      p.arm.position.set(Math.sin(p.d) * 0.55 * down, p.cut + (0.34 - p.cut) * down * down, Math.cos(p.d) * 0.55 * down);
    } else {
      p.arm.quaternion.copy(turn);
      p.arm.position.set(Math.sin(p.d) * p.slid, p.lift * Math.sin(p.angle), Math.cos(p.d) * p.slid);
    }
  }
  function step(p, dt) {
    if (p.push) {
      p.k = Math.min(1, p.k + dt / 0.45);
      if (p.k === 1) moving.delete(p);
      return pose(p);
    }
    p.w += ((1.5 * 9.8) / p.tall) * Math.sin(p.angle) * dt;
    p.angle += p.w * dt;
    p.v = Math.max(0, p.v - 7 * dt);
    p.slid += p.v * dt;
    if (p.angle >= p.most) {
      p.angle = p.most;
      if (!p.landed) land(p);
      p.landed = true;
      p.w = p.w > 0.5 ? -p.w * 0.16 : 0;
      if (!p.w && !p.v) moving.delete(p);
    }
    pose(p);
  }
  function land(p) {
    const far = Math.hypot(p.what.x - eye.x, p.what.z - eye.z), { cover, name } = season();
    sound.thud(Math.min(1, p.tall / 9), far, p.what.n === 'tree');
    const x = p.what.x, z = p.what.z, sin = Math.sin(p.d), cos = Math.cos(p.d);
    if (far < 90) for (let i = 0; i < (p.what.n === 'tree' ? 9 : 3); i++) {
      const k = (0.25 + 0.7 * Math.random()) * p.tall;
      fx.heap(x + sin * k + rnd(1.5), 0.3, z + cos * k + rnd(1.5), cover > 0.4);
    }
    if (p.what.n === 'tree' && far < 70 && name !== 'winter') burst('leaf', 24, x + sin * p.tall * 0.6, 1.2, z + cos * p.tall * 0.6, p.d, 1.5, { color: GREEN[name], wide: 2.4, up: 2.2, size: 1.5 });
  }

  // что летит в момент удара
  function shatter(what, { d, f }) {
    const { x, z, n } = what, { cover, name } = season(), far = Math.hypot(x - eye.x, z - eye.z);
    sound.smash(n === 'tree' ? 'wood' : what.n.startsWith('parked') ? 'metal' : /brick/.test(n) ? 'stone' : n === 'bench' ? 'wood' : 'metal', Math.min(1, f / 16), far);
    if (far > 80) return;
    if (n === 'tree') {
      burst('wood', 16, x, 0.6, z, d, f * 0.45);
      burst('bark', 10, x, 0.6, z, d, f * 0.35, { size: 1.2 });
      for (let i = 0; i < 12; i++) fx.heap(x + rnd(1.8), 2 + Math.random() * 4.5, z + rnd(1.8), cover > 0.4);
      if (name !== 'winter') burst('leaf', 30, x, 4, z, d, 2, { color: GREEN[name], wide: 2.2, up: 1, size: 1.4 });
    } else if (/fence_brick/.test(n)) burst('brick', 26, x, 0.6, z, d, f * 0.5, { wide: 0.7 });
    else if (n === 'bench') burst('wood', 14, x, 0.4, z, d, f * 0.5, { size: 1.6 });
    else {
      sparks(14, x, 0.5, z, Math.sin(d) * f * 0.4, Math.cos(d) * f * 0.4);
      if (/lamp|light|sign|charger|atm/.test(n)) burst('glass', 12, x, 1.4, z, d, f * 0.3);
      if (what.heavy && n !== 'dumpster') {
        burst('glass', 10, x, 0.8, z, d, 3);
        burst('panel', 3, x, 0.6, z, d, 3, { color: what.color ?? 0x888888 });
        burst('plastic', 4, x, 0.5, z, d, 3);
      }
    }
  }

  // прогиб балки: запись ложится на все секции рядом, форма у соседних общая — разрыва нет
  function bow(group, rec, silent) {
    let any = false;
    for (const g of group.userData.guards) {
      const on = (rec.x - g.x) * g.ux + (rec.z - g.z) * g.uz, off = (rec.x - g.x) * -g.uz + (rec.z - g.z) * g.ux;
      if (Math.abs(on) > 6 || Math.abs(off) > 1.2) continue;
      const way = Math.sign(Math.sin(rec.d) * -g.uz + Math.cos(rec.d) * g.ux) || 1, k = keyOf('rail', rec.x, rec.z), much = Math.min(0.85, Math.max(0.06, (rec.f - 2.5) * 0.05)), old = g.bends.find((b) => b.k === k);
      if (old) old.much = Math.min(0.95, old.much + much * 0.4);
      else g.bends.push({ k, on, way, much });
      if (g.bends.length > 6) g.bends.shift();
      any = true;
      const what = g.what ??= { n: 'guard_rail', i: g.i };
      if (!g.mesh) {
        hide(group, what);
        g.mesh = Object.assign(new THREE.Mesh(shape('guard_rail').clone(), stockMaterial), { castShadow: true });
        g.mesh.position.set(g.x, 0, g.z);
        g.mesh.rotation.y = g.r;
        scene.add(g.mesh);
      }
      const from = shape('guard_rail').attributes.position, pos = g.mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = from.getX(i), y = from.getY(i), z = from.getZ(i), high = Math.max(0, Math.min(1.12, y / 0.62));
        let side = 0, drop = 0;
        for (const b of g.bends) {
          const near = Math.exp(-(((x - b.on) / BEND) ** 2)) * b.much, wide = g.x + g.ux * x;
          if (Math.abs(near) > Math.abs(side)) side = near * b.way * high;
          drop += near * (0.3 + 0.5 * fold(wide * 2.3, y * 7, 3)) * high;
        }
        pos.setXYZ(i, x, y - Math.min(y * 0.7, drop), z + side + drop * 0.35 * fold(x * 4, y * 12, g.z));
      }
      pos.needsUpdate = true;
      g.mesh.geometry.computeVertexNormals();
    }
    return any && !silent;
  }

  // показать поломку: сразу лежащей или с падением
  function show(rec, still) {
    if (rec.n === 'rail') {
      for (const group of streets.groups()) if (near(group, rec)) bow(group, rec, still);
      return;
    }
    for (const group of streets.groups()) {
      const what = group.userData.breakables?.get(rec.key);
      if (!what) continue;
      const old = pieces.get(what);
      if (old?.push) {
        shift(old, rec);
        if (still) old.k = 1;
        else shatter(what, rec);
        moving.add(old);
      } else if (!old && hide(group, what)) {
        const p = piece(group, what, rec);
        if (!what.heavy) what.down = true;
        pieces.set(what, p);
        if (!what.heavy) darken(group, what);
        if (still) {
          p.angle = p.most ?? 0;
          p.k = 1;
          p.slid = (p.v * p.v) / 14;
          p.landed = true;
        } else {
          moving.add(p);
          shatter(what, rec);
        }
        pose(p);
      }
    }
  }
  const near = (group, { x, z }) => x > group.position.x - 8 && z > group.position.z - 8 && x < group.position.x + 208 && z < group.position.z + 208;
  function clear(p) {
    scene.remove(p.root);
    for (const g of p.own) g.dispose();
    moving.delete(p);
    pieces.delete(p.what);
  }
  streets.built = (group) => {
    for (const rec of records.values()) if (near(group, rec)) {
      if (rec.n === 'rail') bow(group, rec, true);
      else if (group.userData.breakables.has(rec.key)) late.push([group, rec]);
    }
  };
  streets.forgot = (group) => {
    for (const p of [...pieces.values()]) if (p.group === group) clear(p);
    for (const g of group.userData.guards ?? []) if (g.mesh) scene.remove(g.mesh), g.mesh.geometry.dispose();
  };
  const late = []; // новый кусок сначала попадает в общий список, поломки кладём следом

  // запись пришла: своя или от сервера. ago — сколько мс назад случилось
  function put(rec, ago = 0) {
    const key = keyOf(rec.n, rec.x, rec.z), known = records.get(key);
    if (known && ago) return;
    const own = { ...rec, key, at: performance.now() - ago };
    records.set(key, own);
    show(own, ago > 2500);
  }
  // чинят, когда никто не видит
  function mend() {
    const now = performance.now();
    for (const [key, rec] of records) {
      if (now - rec.at < LIFE || Math.hypot(rec.x - eye.x, rec.z - eye.z) < 140) continue;
      records.delete(key);
      streets.renew(rec.x, rec.z); // кусок построится заново целым
    }
  }

  return {
    put, sparks, burst,
    // машина что-то сломала; возвращает запись для сервера
    smash(what, d, f, a = 0) {
      const rec = { n: what.n, x: what.x, z: what.z, d: +d.toFixed(2), f: +Math.min(60, f).toFixed(1), a: +a.toFixed(1) };
      put(rec);
      return rec;
    },
    bend(x, z, d, f) {
      const rec = { n: 'rail', x: +x.toFixed(1), z: +z.toFixed(1), d: +d.toFixed(2), f: +Math.min(60, f).toFixed(1), a: 0 };
      put(rec);
      sound.smash('metal', Math.min(1, f / 14), 0);
      return rec;
    },
    // куски от своей или чужой машины: at — место на дороге, d — куда летят
    shed(x, z, d, f, color, y = 0.6, front = true) {
      if (f < 4) return;
      sparks(f > 7 ? 12 : 5, x, y, z, Math.sin(d) * f * 0.3, Math.cos(d) * f * 0.3);
      burst('plastic', Math.min(6, f * 0.35), x, y, z, d, f * 0.3);
      if (f < 7) return;
      burst('glass', Math.min(18, f), x, y, z, d, f * 0.35, { size: 1.1 });
      burst('panel', Math.min(5, f * 0.2), x, y, z, d, f * 0.3, { color });
      if (f > 11) burst('bumper', 1 / much(), x, y, z, d, f * 0.25, { color, wide: 0.4 });
      if (f > 9 && front) burst('lamp', 1.4 / much(), x, y, z, d, f * 0.3);
    },
    update(dt, at) {
      eye = at;
      const k = Math.min(dt, 0.06);
      for (const [group, rec] of late.splice(0)) if ([...streets.groups()].includes(group) && !pieces.has(group.userData.breakables.get(rec.key))) show(rec, true);
      for (const p of [...moving]) step(p, k);
      fly(k);
      glint(k);
      if (performance.now() - looked > 4000) {
        looked = performance.now();
        mend();
      }
    },
    get size() { return records.size; },
    get pieces() { return pieces; },
  };
}

// Прохожие на тротуарах рядом с машиной: идут вдоль улицы, ночью их меньше
import * as THREE from 'three';
import { shape, stockMaterial } from './stock.js';
import { sidewalk } from './city.js';

const COATS = [0x2b3350, 0x7a2230, 0x3c3c40, 0xb8a27a, 0x35564a, 0xc9c6be, 0x54382a, 0x223a5e];
const KINDS = ['walker_a', 'walker_b', 'walker_c'];
// одежда по погоде: шубы, куртки, футболки, зонты
const WEAR = { warm: KINDS, jacket: ['jacket_a', 'jacket_b', 'jacket_c'], light: ['light_a', 'light_b', 'light_c'], rain: ['rain_a', 'rain_b', 'rain_c'] };
const SHIRTS = [0xf2f0ea, 0x9fc6e8, 0xe8b84a, 0xd4574e, 0x6fae83, 0xe9a7b8, 0x3f5f94, 0x2c2f38];

export function createPeople(scene, city) {
  const crowd = [], meshes = KINDS.map((kind) => {
    const mesh = new THREE.InstancedMesh(shape(kind), stockMaterial, 24);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  });
  const spot = new THREE.Object3D(), tint = new THREE.Color();

  // новое место: случайная улица неподалёку, но не прямо перед глазами
  function born(p, x, z, near) {
    const list = [...city.around(x, z, 1)].flatMap(([, t]) => t.roads).filter((s) => s.level < 3 && s.len > 15 && !s.road.link && !s.h0 && !s.h1);
    for (let i = 0; i < 8 && list.length; i++) {
      const s = list[Math.floor(Math.random() * list.length)], side = s.road.one || Math.random() < 0.5 ? 1 : -1, d = Math.random() * s.len, o = side * sidewalk(s.width);
      const px = s.ax + s.ux * d - s.uz * o, pz = s.az + s.uz * d + s.ux * o, away = Math.hypot(px - x, pz - z);
      if (away > 130 || away < (near ? 12 : 55) || city.roadAt(px, pz).gap < 1.5 || city.blocked(px, pz)) continue;
      return Object.assign(p, { s, d, o: o + (Math.random() - 0.5) * 1.1, way: Math.random() < 0.5 ? 1 : -1, pace: 1 + Math.random() * 0.6, x: px, z: pz });
    }
    p.s = null;
    return p;
  }

  let first = true, worn = 'warm';
  return {
    // во что одеты: winter — пуховики, дождь — зонты, жара — футболки
    dress({ season, now, temp }) {
      const next = now.rain > 0.15 ? 'rain' : season === 'winter' ? 'warm' : temp > 17 ? 'light' : 'jacket';
      if (next === worn) return;
      worn = next;
      meshes.forEach((mesh, i) => (mesh.geometry = shape(WEAR[next][i])));
    },
    // many — сколько прохожих, me — машина: перед ней отходят
    update(dt, x, z, many) {
      while (crowd.length < many) crowd.push({ kind: crowd.length % KINDS.length, color: COATS[Math.floor(Math.random() * COATS.length)], shirt: SHIRTS[Math.floor(Math.random() * SHIRTS.length)], s: null });
      crowd.length = Math.max(0, Math.min(crowd.length, many));
      const count = [0, 0, 0];
      let births = first ? 99 : 2;
      for (const p of crowd) {
        if ((!p.s || Math.hypot(p.x - x, p.z - z) > 140) && births-- > 0) born(p, x, z, first);
        if (!p.s) continue;
        p.d += p.way * p.pace * dt;
        if (p.d < 0 || p.d > p.s.len) {
          // дошёл до конца участка: дальше по той же улице или обратно
          const next = [...city.around(p.x, p.z, 1)].flatMap(([, t]) => t.roads).find((s) => s !== p.s && s.road === p.s.road && (p.way > 0 ? Math.abs(s.s0 - p.s.s0 - p.s.len) < 0.5 : Math.abs(s.s0 + s.len - p.s.s0) < 0.5));
          if (next) [p.s, p.d] = [next, p.way > 0 ? 0 : next.len];
          else p.way *= -1;
        }
        const { s } = p;
        p.x = s.ax + s.ux * p.d - s.uz * p.o;
        p.z = s.az + s.uz * p.d + s.ux * p.o;
        spot.position.set(p.x, 0.14, p.z);
        spot.rotation.y = Math.atan2(s.ux * p.way, s.uz * p.way);
        spot.updateMatrix();
        const mesh = meshes[p.kind], i = count[p.kind]++;
        mesh.setMatrixAt(i, spot.matrix);
        mesh.setColorAt(i, tint.setHex(worn === 'light' ? p.shirt : p.color));
      }
      first = false;
      meshes.forEach((mesh, k) => {
        mesh.count = count[k];
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      });
    },
    reset: () => (first = true, crowd.forEach((p) => (p.s = null))),
  };
}

// Большая часть парка: длинная аллея, колесо обозрения, ледяной дворец, горка, фонтан и ельник
import * as THREE from 'three';
import { animated, benches, box, collide, lamp, shadow, sign } from '../kit.js';
import { prop } from '../props.js';

const PATH_Z = 14, WHEEL = { x: 82, z: -8, y: 12.4, r: 10 };

function ferris(g, scene) {
  const { x, z, y, r } = WHEEL;
  prop(g, 'ferris_legs', x, 0, z, -Math.PI / 2);
  for (const s of [-4.6, 4.6]) collide(x, z + s, 4, 1.4, 4);
  const wheel = new THREE.Group();
  wheel.position.set(x, y, z);
  wheel.rotation.y = -Math.PI / 2;
  const ring = prop(wheel, 'ferris_ring', 0, 0, 0);
  const cabins = Array.from({ length: 12 }, () => prop(wheel, 'gondola', 0, 0, 0));
  scene.add(wheel);
  animated.push((t) => {
    ring.rotation.z = t * 0.12;
    cabins.forEach((c, i) => {
      const a = t * 0.12 + (i / 12) * Math.PI * 2;
      c.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); // кабинки всегда висят ровно
    });
  });
  sign(scene, 'КОЛЕСО ОБОЗРЕНИЯ', 6, 0.8, x - 4.6, 2.6, z, -Math.PI / 2, '#9fe8ff', '#0b2e4a');
}

export function parkEast(g, scene) {
  // аллея от старого парка до конца, арки с огнями, скамейки
  box(g, 0xd9e8f8, 62, 0.03, 5, 69, 0.06, PATH_Z);
  box(g, 0xd9e8f8, 5, 0.03, 26, 82, 0.065, 2);
  box(g, 0xd9e8f8, 5, 0.03, 24, 64, 0.065, 27);
  for (let x = 46; x <= 96; x += 7) prop(g, 'light_arch', x, 0, PATH_Z, Math.PI / 2);
  for (let x = 49; x <= 93; x += 9)
    for (const s of [-1, 1]) {
      const z = PATH_Z + s * 3.6;
      prop(g, 'bench', x, 0, z, s > 0 ? Math.PI : 0);
      shadow(g, x, z, 1.6, 0.8, 0.08);
      benches.push({ x, z, ry: s > 0 ? Math.PI : 0 });
      prop(g, 'streetlamp', x + 3, 0, PATH_Z + s * 3.8, s > 0 ? Math.PI : 0);
    }

  ferris(g, scene);
  prop(g, 'fountain', 64, 0, PATH_Z);
  collide(64, PATH_Z, 5, 5, 2);
  prop(g, 'ice_slide', 64, 0, 41, Math.PI);
  collide(64, 41, 4, 12, 3);
  sign(scene, 'МҰЗ СЫРҒАНАҒЫ · ГОРКА', 5.4, 0.7, 64, 4.9, 33.6, Math.PI, '#ffffff', '#1d5c9a');
  prop(g, 'ice_palace', 92, 0, 36, -Math.PI / 2);
  collide(93, 36, 6, 14, 6);
  add3Lamps(g);

  // ельник по краям и ограда
  for (let i = 0; i < 80; i++) {
    const x = 47 + ((i * 17.3) % 50), z = -32 + ((i * 31.7) % 86);
    const busy = Math.abs(z - PATH_Z) < 10 || Math.hypot(x - WHEEL.x, (z - WHEEL.z) * 0.6) < 9 || (Math.abs(x - 64) < 7 && z > 8 && z < 50) || (x > 84 && z > 26 && z < 47) || (Math.abs(x - 82) < 4 && z < PATH_Z);
    if (busy) continue;
    const size = 0.9 + (i % 5) * 0.14;
    prop(g, 'fir', x, 0, z, i * 1.7, size);
    shadow(g, x, z, 1.9 * size, 1.9 * size, 0.03);
    collide(x, z, 0.8, 0.8);
  }
  for (let z = -34; z <= 56; z += 3) {
    prop(g, 'park_fence', 100, 0, z, Math.PI / 2);
    collide(100, z, 0.3, 3, 2);
  }
  for (let x = 47; x <= 98; x += 3)
    for (const z of [-35.5, 57.5]) {
      prop(g, 'park_fence', x, 0, z);
      collide(x, z, 3, 0.3, 2);
    }
  sign(scene, 'ҮЛКЕН ПАРК →', 4.6, 0.8, 44.6, 4.6, PATH_Z, -Math.PI / 2, '#ffe14d', '#15203a');
  for (const s of [-2.6, 2.6]) box(g, 0xf4f2ec, 0.3, 4.6, 0.3, 44.7, 2.3, PATH_Z + s, 0.3);
}

// цветные огни у ледяного дворца
function add3Lamps(g) {
  [0x59d8ff, 0xb77cff, 0xff7ac8].forEach((color, i) => {
    for (let k = 0; k < 14; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), lamp(color));
      m.position.set(87.5 - i * 0.35, 0.2, 29 + k + i * 0.3);
      g.add(m);
    }
  });
}

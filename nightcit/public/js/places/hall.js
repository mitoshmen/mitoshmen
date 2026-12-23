// Банкетный зал: волнистый потолок, хрустальные люстры, звёздные панели, круглые столы
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, benches, box, collide, door, frieze, lamp, shadow, shape, sign, solid } from '../kit.js';
import { prop } from '../props.js';

export const HALL = { x: 0, z: -30, w: 26, d: 20 };
const GOLD = 0xffc54d, CREAM = 0xefe3c6, H = 8;

// Волна потолка: лента поперёк зала
function wave(x, y, z, width, phase) {
  const geo = new THREE.PlaneGeometry(width, 0.85, 48, 1).rotateX(Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i);
    p.setZ(i, p.getZ(i) + Math.sin(px * 0.5 + phase) * 0.55);
    p.setY(i, Math.sin(px * 0.33 + phase * 1.7) * 0.35);
  }
  geo.computeVertexNormals();
  return geo.translate(x, y, z);
}

function chandelier(g, x, y, z, size) {
  prop(g, 'chandelier', x, y, z, 0, size);
  box(g, GOLD, 0.05, H - y - 0.6 * size, 0.05, x, (H + y + 0.6 * size) / 2, z, 0.5);
}

export function hall(g, scene) {
  const { x, z, w, d } = HALL;
  const front = z + d / 2, back = z - d / 2;
  add(scene, new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ color: 0x4a4560, roughness: 0.12, metalness: 0.35 }), x, 0.05, z);
  solid(g, CREAM, w, H, 0.6, x, back);
  solid(g, CREAM, 0.6, H, d, x - w / 2, z);
  solid(g, CREAM, 0.6, H, d, x + w / 2, z);

  // лепные колонны, между ними бордовые портьеры и бра
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) prop(g, 'column', x + s * (w / 2 - 0.75), 0, back + 0.75 + i * 3.7);
    for (let i = 0; i < 5; i++) {
      const cz = back + 2.6 + i * 3.7;
      for (let k = -1; k <= 1; k++) prop(g, 'curtain', x + s * (w / 2 - 0.45), 0, cz + k * 0.82, -s * Math.PI / 2, 1.05);
      prop(g, 'sconce', x + s * (w / 2 - 0.9), 3.6, cz, -s * Math.PI / 2);
    }
  }
  for (const cx of [-10, -6.6, 6.6, 10]) {
    for (let k = -1; k <= 1; k++) prop(g, 'curtain', x + cx + k * 0.82, 0, back + 0.45, 0, 1.05);
    prop(g, 'sconce', x + cx, 3.6, back + 0.9, 0);
  }
  for (const [vx, vz] of [[-5.8, back + 1.6], [5.8, back + 1.6], [-4, front - 1.4], [4, front - 1.4]]) {
    prop(g, 'vase', x + vx, 0.1, vz, 0, 1.2);
    collide(x + vx, vz, 0.9, 0.9, 2.2);
    shadow(g, x + vx, vz, 0.8);
  }

  // сцена тамады
  box(g, 0x2a1a3a, 10, 0.5, 3, x, 0.25, back + 2);
  box(g, GOLD, 10.05, 0.1, 3.05, x, 0.47, back + 2, 0.7);
  frieze(scene, 8, 1.2, x, 5.6, back + 0.34, 0, '#14506b');
  const ring = (r, tube) => shape(g, new THREE.TorusGeometry(r, tube, 8, 36), GOLD, x, 3.3, back + 0.4, 0.35);
  ring(1.9, 0.09);
  ring(0.7, 0.06);
  for (let i = 0; i < 8; i++) box(g, GOLD, 3.7, 0.08, 0.08, x, 3.3, back + 0.4, 0.35).rotation.z = (i * Math.PI) / 8;

  // круглые столы и стулья
  const table = (tx, tz) => {
    collide(tx, tz, 2.2, 2.2, 1.2);
    prop(g, 'table_banquet', tx, 0.1, tz);
    shadow(g, tx, tz, 2.3);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      // стулья стоят спинкой наружу
      const cx = tx + c * 1.72, cz = tz + s * 1.72, ry = Math.atan2(-c, -s);
      prop(g, 'chair_banquet', cx, 0.1, cz, ry);
      if (i % 2 === 0) benches.push({ x: cx, z: cz, ry });
    }
  };
  for (const s of [-1, 1]) {
    table(x + s * 6, z + 4.5);
    table(x + s * 9.6, z - 0.2);
    table(x + s * 6, z - 4.4);
  }

  // волны потолка и люстры
  const waves = [];
  for (let i = 0; i < 16; i++) waves.push(wave(x, H - 0.2, back + 1 + i * 1.18, w - 0.8, i * 0.45));
  add(scene, mergeGeometries(waves), new THREE.MeshLambertMaterial({ color: 0xd9cdb8, emissive: 0x4a4034, side: THREE.DoubleSide }));
  chandelier(g, x, 6.3, z + 0.5, 1.5);
  for (const s of [-1, 1]) for (const oz of [-5.5, 5]) chandelier(g, x + s * 7.5, 6.5, z + oz, 1.05);

  const light = new THREE.PointLight(0xffd29a, 150, 40);
  light.position.set(x, 6, z);
  scene.add(light);

  // фасад
  for (const s of [-1, 1]) {
    const cx = x + s * (w / 4 + 1.5);
    solid(g, CREAM, w / 2 - 3, H, 0.6, cx, front);
    frieze(scene, w / 2 - 3, 0.9, cx, 6.9, front + 0.32, 0);
    box(g, 0xb89a6a, w / 2 - 2.8, 0.8, 0.8, cx, 0.4, front);
    for (const o of [-2.4, 1.6]) {
      box(g, GOLD, 1.7, 3.8, 0.1, cx + o, 3.3, front + 0.31);
      box(g, 0xffd68a, 1.45, 3.55, 0.12, cx + o, 3.3, front + 0.33, 0.75);
      box(g, GOLD, 0.08, 3.55, 0.14, cx + o, 3.3, front + 0.34);
    }
    shape(g, new THREE.CylinderGeometry(0.35, 0.42, H, 12), CREAM, x + s * 3.4, H / 2, front + 0.5);
    box(g, GOLD, 1, 0.3, 1, x + s * 3.4, H + 0.15, front + 0.5, 0.4);
    const dx = x + s * (w / 2 - 1.6);
    shape(g, new THREE.CylinderGeometry(1.2, 1.3, 1, 20), CREAM, dx, H + 0.5, front - 1);
    shape(g, new THREE.SphereGeometry(1.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0x1fa3d8, dx, H + 1, front - 1, 0.2);
    shape(g, new THREE.ConeGeometry(0.14, 0.9, 8), GOLD, dx, H + 2.6, front - 1, 0.6);
    box(g, 0xffffff, w / 2 - 3, 0.16, 0.9, cx, H + 0.08, front);
  }
  box(g, CREAM, 8, H - 4.2, 0.9, x, 4.2 + (H - 4.2) / 2, front);
  frieze(scene, 7.6, 0.9, x, 7.2, front + 0.47, 0, '#14506b');
  const crown = (r, tube) => shape(g, new THREE.TorusGeometry(r, tube, 8, 28), GOLD, x, H + 1.7, front, 0.7);
  crown(1.5, 0.14);
  crown(0.55, 0.08);
  for (let i = 0; i < 8; i++) box(g, GOLD, 2.9, 0.09, 0.09, x, H + 1.7, front, 0.7).rotation.z = (i * Math.PI) / 8;
  door(scene, x, front, 6, 4.2, false, -1, 0x7a1f2b);
  sign(scene, 'ТОЙХАНА «ШАҢЫРАҚ»', 7, 0.9, x, 5.2, front + 0.55, 0, '#ffc54d', '#3a0f18');
  for (let i = 0; i <= 26; i++)
    box(g, [0xffc54d, 0xff5c7a, 0x4ad7ff][i % 3], 0.16, 0.16, 0.16, x - w / 2 + i, H - 0.1 - Math.abs(Math.sin(i * 0.72)) * 0.45, front + 0.45, 1);
}

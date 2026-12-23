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

  // фасад дворца торжеств: высокие окна с портьерами, навес, цветочная арка, ковровая дорожка
  const STONE = 0xf3e9dc, WINE = 0x7a1f2b;
  for (const s of [-1, 1]) {
    const cx = x + s * (w / 4 + 1.5), part = w / 2 - 3;
    solid(g, STONE, part, H, 0.6, cx, front);
    box(g, 0x8a6a55, part + 0.2, 0.7, 0.8, cx, 0.35, front);
    for (const o of [-3, 0, 3]) {
      box(g, 0x3a2a22, 2.4, 4.9, 0.1, cx + o, 3.4, front + 0.31);
      box(g, 0xffdca0, 2.2, 4.7, 0.12, cx + o, 3.4, front + 0.33, 0.8);
      for (const k of [-1, 1]) {
        box(g, WINE, 0.45, 4.7, 0.14, cx + o + k * 0.86, 3.4, front + 0.34, 0.25);
        box(g, WINE, 0.75, 0.6, 0.15, cx + o + k * 0.72, 5.45, front + 0.345, 0.25);
      }
      for (const y of [2.3, 4.6]) box(g, 0x3a2a22, 2.2, 0.07, 0.16, cx + o, y, front + 0.34);
      box(g, 0x3a2a22, 0.07, 4.7, 0.16, cx + o, 3.4, front + 0.34);
    }
    box(g, GOLD, part, 0.14, 0.72, cx, 6.25, front, 0.5);
    prop(g, 'topiary', x + s * 4.3, 0, front + 1.3, 0, 1.3);
    prop(g, 'topiary', x + s * 11.8, 0, front + 1.3);
    for (const o of [4.3, 11.8]) collide(x + s * o, front + 1.3, 0.9, 0.9, 2.4);
  }
  box(g, STONE, 8, H - 4.2, 0.9, x, 4.2 + (H - 4.2) / 2, front);
  // ровная крыша с тёмным карнизом, посередине щит с вензелем
  box(g, 0x4a2f28, w + 0.8, 0.5, 1.1, x, H + 0.25, front);
  box(g, GOLD, w + 0.9, 0.12, 1.2, x, H + 0.55, front, 0.5);
  box(g, 0x4a2f28, 9, 1.7, 0.5, x, H + 1.4, front);
  sign(scene, 'ТОЙХАНА «ШАҢЫРАҚ»', 8.4, 1.2, x, H + 1.4, front + 0.27, 0, '#ffd479', '#4a1620');
  // навес на золотых стойках
  const canopy = box(g, WINE, 8.4, 0.18, 3.6, x, 6.05, front + 2.1, 0.2);
  canopy.rotation.x = 0.07;
  for (let i = 0; i <= 14; i++) shape(g, new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), i % 2 ? WINE : 0xf6e7c4, x - 4.2 + i * 0.6, 5.86, front + 3.88, 0.3);
  for (const s of [-1, 1]) {
    shape(g, new THREE.CylinderGeometry(0.09, 0.09, 5.9, 10), GOLD, x + s * 4, 2.95, front + 3.7, 0.5);
    collide(x + s * 4, front + 3.7, 0.3, 0.3);
  }
  prop(g, 'flower_arch', x, 0, front + 0.85);
  box(g, 0xa3142c, 3.6, 0.03, 6, x, 0.05, front + 3.2, 0.2);
  for (const s of [-1, 1]) box(g, GOLD, 0.14, 0.035, 6, x + s * 1.8, 0.055, front + 3.2, 0.5);
  door(scene, x, front, 6, 4.2, false, -1, WINE);
  sign(scene, 'ҚОШ КЕЛДІҢІЗДЕР', 6, 0.7, x, 6.45, front + 3.95, 0, '#ffc54d', '#3a0f18');
  for (let i = 0; i <= 52; i++)
    add(g, new THREE.SphereGeometry(0.06, 6, 5), lamp(0xffe2a0), x - w / 2 + i * 0.5, H - 0.1 - Math.abs(Math.sin(i * 0.36)) * 0.4, front + 0.62);
}

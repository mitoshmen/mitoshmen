// Банкетный зал: волнистый потолок, хрустальные люстры, звёздные панели, круглые столы
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, animated, benches, box, canvasTexture, collide, door, frieze, lamp, shadow, shape, sign, solid } from '../kit.js';
import { prop } from '../props.js';

export const HALL = { x: 0, z: -30, w: 26, d: 20 };
const GOLD = 0xffc54d, CREAM = 0xefe3c6, H = 8;

function starPanel() {
  return canvasTexture(256, 512, (g, w, h) => {
    const back = g.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, '#0d1b3e');
    back.addColorStop(1, '#27456e');
    g.fillStyle = back;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = i % 9 ? '#8fb8ff' : '#ffffff';
      const r = i % 31 ? 1.3 : 4;
      g.beginPath();
      g.arc((i * 97.3) % w, (i * 57.7 + i * i * 0.13) % h, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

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
  add(g, new THREE.RingGeometry(3.6, 3.85, 48).rotateX(-Math.PI / 2), lamp(0xe8d9ff), x, 0.115, z + 1);

  solid(g, CREAM, w, H, 0.6, x, back);
  solid(g, CREAM, 0.6, H, d, x - w / 2, z);
  solid(g, CREAM, 0.6, H, d, x + w / 2, z);

  // звёздные панели между белыми колоннами
  const stars = new THREE.MeshBasicMaterial({ map: starPanel() });
  const panel = new THREE.PlaneGeometry(2.6, 5.4);
  const column = (cx, cz) => {
    shape(g, new THREE.CylinderGeometry(0.28, 0.28, H - 0.4, 12), 0xfaf6ee, cx, (H - 0.4) / 2, cz, 0.25);
    box(g, GOLD, 0.8, 0.25, 0.8, cx, H - 0.35, cz, 0.5);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) add(scene, panel, stars, x + s * (w / 2 - 0.32), 3.5, back + 2.4 + i * 3.8).rotation.y = -s * Math.PI / 2;
    for (let i = 0; i < 6; i++) column(x + s * (w / 2 - 0.65), back + 0.55 + i * 3.8);
  }
  for (const cx of [-10, -6.6, 6.6, 10]) add(scene, panel, stars, x + cx, 3.5, back + 0.32);
  animated.push((t) => stars.color.setScalar(0.85 + Math.sin(t * 2.3) * 0.15));

  // сцена тамады
  box(g, 0x2a1a3a, 10, 0.5, 3, x, 0.25, back + 2);
  box(g, GOLD, 10.05, 0.1, 3.05, x, 0.47, back + 2, 0.7);
  frieze(scene, 8, 1.2, x, 5.6, back + 0.34, 0, '#14506b');
  const ring = (r, tube) => add(g, new THREE.TorusGeometry(r, tube, 8, 36), lamp(0xffd479), x, 3.3, back + 0.4);
  ring(1.9, 0.09);
  ring(0.7, 0.06);
  for (let i = 0; i < 8; i++) add(g, new THREE.BoxGeometry(3.7, 0.06, 0.06), lamp(0xffd479), x, 3.3, back + 0.4).rotation.z = (i * Math.PI) / 8;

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

  // лучи прожекторов меняют цвет, как в настоящем тойхана
  const moods = [new THREE.Color(0xff8ad8), new THREE.Color(0xc9ff9a), new THREE.Color(0xffd29a), new THREE.Color(0x9ab8ff)];
  const beamMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamGeo = new THREE.ConeGeometry(1.3, 7, 20, 1, true).translate(0, -3.5, 0);
  const beams = [[-9, 7], [9, 7], [-9, -5], [9, -5]].map(([bx, bz]) => add(scene, beamGeo, beamMat, x + bx, H - 0.3, z + bz));
  const light = new THREE.PointLight(0xffc98a, 130, 40);
  light.position.set(x, 6, z);
  scene.add(light);
  animated.push((t) => {
    const i = Math.floor(t / 5), mood = moods[i % 4].clone().lerp(moods[(i + 1) % 4], Math.max(0, (t % 5) - 4));
    beamMat.color.copy(mood);
    light.color.copy(mood).lerp(new THREE.Color(0xffd9a0), 0.5);
    beams.forEach((b, k) => b.rotation.set(Math.sin(t * 0.7 + k) * 0.45, 0, Math.cos(t * 0.5 + k * 2) * 0.45));
  });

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

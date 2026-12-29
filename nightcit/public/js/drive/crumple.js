// Мнёт модель по списку вмятин (dents.js): точки кузова сдвигаются, большие гладкие листы у места удара сначала дробятся, разбитые лампы выпадают.
import * as THREE from 'three';
import { lean, press } from './dents.js';

const EDGE = 0.13, REACH = 1.35;
const v = new THREE.Vector3(), moved = [0, 0, 0], turned = [0, 0, 0];

// home — из координат детали в координаты машины; lamp — деталь светится и бьётся. Возвращает новую геометрию или null, если деталь не задело
export function crumple(base, dents, home = new THREE.Matrix4(), lamp = false) {
  const names = Object.keys(base.attributes), from = base.attributes, count = from.position.count, spin = new THREE.Matrix3().getNormalMatrix(home);
  const at = [], look = [], rest = names.filter((n) => n !== 'position' && n !== 'normal').map((name) => ({ name, size: from[name].itemSize, data: [] }));
  let near = false;
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(from.position, i).applyMatrix4(home);
    at.push(v.x, v.y, v.z);
    near ||= dents.some((d) => Math.abs(v.x - d[0]) < REACH && Math.abs(v.z - d[2]) < REACH);
  }
  if (!near) return null;
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(from.normal, i).applyMatrix3(spin).normalize();
    look.push(v.x, v.y, v.z);
    for (const { name, size, data } of rest) for (let c = 0; c < size; c++) data.push(from[name].getComponent(i, c));
  }
  let list = base.index ? Array.from(base.index.array) : Array.from({ length: count }, (_, i) => i);

  // длинные рёбра рядом с вмятиной делим пополам: соседние треугольники делят общее ребро одинаково, щелей нет
  for (let pass = 0; pass < 3; pass++) {
    const mids = new Map(), next = [];
    const mid = (a, b) => {
      const key = a < b ? a * 1048576 + b : b * 1048576 + a;
      if (mids.has(key)) return mids.get(key);
      const [ax, ay, az, bx, by, bz] = [at[a * 3], at[a * 3 + 1], at[a * 3 + 2], at[b * 3], at[b * 3 + 1], at[b * 3 + 2]], x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2;
      let n = -1;
      if ((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2 > EDGE * EDGE && dents.some((d) => (x - d[0]) ** 2 + (z - d[2]) ** 2 < (d[6] + 0.55) ** 2)) {
        n = at.length / 3;
        at.push(x, y, z);
        v.set(look[a * 3] + look[b * 3], look[a * 3 + 1] + look[b * 3 + 1], look[a * 3 + 2] + look[b * 3 + 2]).normalize();
        look.push(v.x, v.y, v.z);
        for (const { size, data } of rest) for (let c = 0; c < size; c++) data.push((data[a * size + c] + data[b * size + c]) / 2);
      }
      mids.set(key, n);
      return n;
    };
    for (let t = 0; t < list.length; t += 3) {
      const p = [list[t], list[t + 1], list[t + 2]], m = [mid(p[0], p[1]), mid(p[1], p[2]), mid(p[2], p[0])], n = m.filter((q) => q >= 0).length;
      if (!n) next.push(...p);
      else if (n === 3) next.push(p[0], m[0], m[2], m[0], p[1], m[1], m[2], m[1], p[2], m[0], m[1], m[2]);
      else {
        const s = n === 1 ? m.findIndex((q) => q >= 0) : (m.findIndex((q) => q < 0) + 1) % 3; // поворачиваем так, чтобы делить с первого ребра
        const [a, b, c] = [p[s], p[(s + 1) % 3], p[(s + 2) % 3]], ab = m[s], bc = m[(s + 1) % 3];
        if (n === 1) next.push(a, ab, c, ab, b, c);
        else next.push(a, ab, bc, ab, b, bc, a, bc, c);
      }
    }
    const grew = next.length > list.length;
    list = next;
    if (!grew) break;
  }

  const total = at.length / 3, hit = new Float32Array(total), back = home.clone().invert(), unspin = new THREE.Matrix3().getNormalMatrix(back);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2];
    hit[i] = press(x, y, z, dents, moved);
    v.set(x + moved[0], y + moved[1], z + moved[2]).applyMatrix4(back).toArray(pos, i * 3);
    if (hit[i] > 0.003) v.fromArray(lean(x, y, z, look[i * 3], look[i * 3 + 1], look[i * 3 + 2], dents, turned));
    else v.fromArray(look, i * 3);
    v.applyMatrix3(unspin).normalize().toArray(nor, i * 3);
  }
  if (lamp) {
    const whole = [];
    for (let t = 0; t < list.length; t += 3) if (hit[list[t]] + hit[list[t + 1]] + hit[list[t + 2]] < BROKEN * 3) whole.push(list[t], list[t + 1], list[t + 2]);
    list = whole;
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const { name, size, data } of rest) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  geo.setIndex(new THREE.BufferAttribute(total > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
  return geo;
}
export const BROKEN = 0.075; // настолько вдавило — лампа разбита

// сияние ламп: разбитые гаснут, остальные едут за кузовом. Возвращает [геометрия, доля целых]
export function dimCards(base, dents) {
  const geo = base.clone(), { position, far, corner } = geo.attributes;
  let alive = 0;
  for (let i = 0; i < position.count; i++) {
    let worst = 0;
    for (const a of [position, far]) {
      worst = Math.max(worst, press(a.getX(i), a.getY(i), a.getZ(i), dents, moved));
      a.setXYZ(i, a.getX(i) + moved[0], a.getY(i) + moved[1], a.getZ(i) + moved[2]);
    }
    if (worst > BROKEN) corner.setW(i, 0);
    else alive++;
  }
  return [geo, alive / position.count];
}

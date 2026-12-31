// Капот и багажник. Крышки вырезаем из самого кузова по его настоящим щелям: сколько машин — столько размеров.
// Точка: [x от середины, докуда по длине, …]. Капот: [x, у стекла, у носа]. Багажник: [x, у стекла (или у крыши), нижний край].
import * as THREE from 'three';

const HOOD = {
  dvadtsatka: [[0, 1.09, 2.13], [0.4, 1.07, 2.12], [0.6, 1, 1.98], [0.68, 0.96, 1.8]],
  sorokovka: [[0, 1.26, 2.2], [0.42, 1.24, 2.17], [0.6, 1.17, 2], [0.72, 1.1, 1.86]],
  korolla: [[0, 1.34, 2.22], [0.3, 1.33, 2.2], [0.52, 1.28, 2.1], [0.72, 1.2, 1.8]],
  rafik: [[0, 1.25, 2.1], [0.3, 1.22, 2.07], [0.5, 1.15, 1.98], [0.72, 1.06, 1.65]],
  kruzak: [[0, 1.16, 2.22], [0.5, 1.14, 2.2], [0.64, 1.12, 2.08], [0.79, 1.1, 1.9]],
  tulpar: [[0, 1.11, 2.37], [0.55, 1.09, 2.34], [0.79, 1.04, 2.2]],
  kobalt: [[0, 1.33, 2.06], [0.3, 1.32, 2.04], [0.5, 1.3, 1.97], [0.7, 1.26, 1.66]],
  onix: [[0, 1.25, 2.05], [0.3, 1.23, 2.03], [0.5, 1.19, 1.95], [0.71, 1.14, 1.64]],
  malibu: [[0, 1.29, 2.19], [0.3, 1.25, 2.16], [0.6, 1.15, 2.05], [0.77, 1.09, 1.85]],
  zhetpis: [[0, 1.29, 2.17], [0.3, 1.25, 2.14], [0.5, 1.19, 2.07], [0.74, 1.1, 1.75]],
  eska: [[0, 1.3, 2.11], [0.3, 1.26, 2.1], [0.5, 1.2, 2.02], [0.74, 1.1, 1.72]],
  sonat: [[0, 1.16, 2.26], [0.5, 1.1, 2.2], [0.6, 1.07, 2.06], [0.72, 1, 1.82]],
  bestik: [[0, 1.16, 2.3], [0.5, 1.1, 2.22], [0.6, 1.07, 2.08], [0.73, 1, 1.85]],
  nexia: [[0, 0.98, 1.98], [0.4, 0.95, 1.97], [0.6, 0.9, 1.96], [0.67, 0.88, 1.85]],
  matiz: [[0, 1.25, 1.77], [0.38, 1.22, 1.74], [0.42, 1.21, 1.58], [0.54, 1.18, 1.55]],
  akcent: [[0, 0.93, 1.89], [0.55, 0.88, 1.86], [0.66, 0.85, 1.75]],
  qulan: [[0, 1.35, 2.16], [0.4, 1.32, 2.14], [0.62, 1.26, 1.85], [0.74, 1.2, 1.65]],
  zhiga: [[0, 0.87, 1.78], [0.675, 0.86, 1.76]],
  semerka: [[0, 1.11, 2.35], [0.4, 1.1, 2.32], [0.6, 1.05, 2.15], [0.8, 0.97, 1.85]],
  ikspyat: [[0, 1.1, 2], [0.4, 1.08, 2.02], [0.7, 1, 1.95]],
  eshka: [[0, 1.08, 2.15], [0.35, 1.05, 2.12], [0.55, 0.99, 2.02], [0.77, 0.9, 1.8]],
  tseshka: [[0, 0.98, 1.97], [0.38, 0.95, 1.95], [0.5, 0.93, 1.8], [0.71, 0.85, 1.72]],
  qaisar: [[0, 0.94, 2.08], [0.5, 0.94, 2.03], [0.55, 0.94, 1.93], [0.68, 0.94, 1.02]],
  oktasha: [[0, 1.13, 2.08], [0.38, 1.1, 2.08], [0.55, 1.07, 1.75], [0.68, 1.04, 1.3]],
  chetverka: [[0, 1.17, 1.99], [0.35, 1.16, 1.99], [0.6, 1.07, 1.9], [0.67, 1.02, 1.8]],
  altai: [[0, 1.42, 2.5], [0.7, 1.42, 2.44], [0.84, 1.42, 2.3]],
};
// trim — вместе с обшивкой изнутри; deep — насколько глубокая дверь; gate — дверь багажника вместе со стеклом, side — распашная дверь; остальные — крышка седана
const BOOT = {
  dvadtsatka: [[0, -1.8, 0.64], [0.48, -1.8, 0.64], [0.61, -1.79, 1]],
  sorokovka: [[0, -1.95, 0.74], [0.5, -1.9, 0.74], [0.6, -1.84, 1]],
  korolla: [[0, -1.87, 0.65], [0.34, -1.86, 0.65], [0.53, -1.83, 0.78], [0.62, -1.81, 1.1]],
  rafik: { gate: 1, at: [[0, -1.6, 0.68], [0.6, -1.6, 0.68], [0.63, -1.6, 0.8]] },
  kruzak: { gate: 1, deep: 0.2, at: [[0, -2.09, 0.65], [0.74, -2.09, 0.65]] },
  tulpar: { gate: 1, trim: 1, deep: 0.12, at: [[0, -2.17, 0.79], [0.65, -2.17, 0.79]] },
  kobalt: [[0, -1.79, 0.63], [0.51, -1.78, 0.63], [0.53, -1.78, 0.8], [0.535, -1.78, 1.09], [0.62, -1.77, 1.1]],
  onix: [[0, -1.8, 0.66], [0.42, -1.8, 0.67], [0.56, -1.8, 0.8], [0.6, -1.8, 1]],
  malibu: [[0, -2.05, 0.63], [0.4, -2.03, 0.65], [0.55, -1.97, 0.77], [0.6, -1.95, 0.95]],
  zhetpis: [[0, -2.05, 0.64], [0.52, -1.99, 0.64], [0.6, -1.95, 0.76]],
  eska: [[0, -2.06, 0.64], [0.52, -2, 0.64], [0.6, -1.96, 0.76]],
  sonat: [[0, -2.25, 0.68], [0.5, -2.2, 0.68], [0.6, -2.12, 0.85]],
  bestik: [[0, -2.26, 0.72], [0.48, -2.2, 0.72], [0.6, -2.12, 0.86]],
  nexia: [[0, -1.69, 0.7], [0.36, -1.68, 0.7], [0.43, -1.66, 0.9], [0.6, -1.63, 1]],
  matiz: { gate: 1, at: [[0, -1.13, 0.66], [0.47, -1.13, 0.66], [0.56, -1.13, 0.9]] },
  akcent: [[0, -1.73, 0.58], [0.48, -1.68, 0.58], [0.53, -1.65, 0.95], [0.6, -1.61, 1]],
  qulan: [[0, -1.99, 0.66], [0.49, -1.93, 0.66], [0.55, -1.9, 1], [0.62, -1.87, 1.1]],
  zhiga: [[0, -1.54, 0.84], [0.64, -1.54, 0.84]],
  semerka: [[0, -2.17, 0.68], [0.5, -2.13, 0.68], [0.6, -2.1, 0.85], [0.64, -2.08, 1.1]],
  ikspyat: { gate: 1, deep: 0.17, at: [[0, -1.7, 0.7], [0.6, -1.7, 0.7], [0.68, -1.7, 0.75]] },
  eshka: [[0, -2.06, 0.62], [0.44, -2.02, 0.63], [0.52, -2, 0.74], [0.66, -1.95, 1]],
  tseshka: [[0, -1.97, 0.67], [0.38, -1.92, 0.67], [0.5, -1.87, 0.85], [0.6, -1.82, 1.08]],
  qaisar: { side: 1, at: [[0, -1.9, 0.765], [0.6, -1.9, 0.765]], top: 1.84, trim: 1 },
  oktasha: { gate: 1, at: [[0, -1.26, 0.62], [0.42, -1.26, 0.63], [0.5, -1.26, 0.8], [0.55, -1.26, 1.1]] },
  chetverka: [[0, -1.76, 0.65], [0.45, -1.71, 0.65], [0.5, -1.7, 0.95], [0.57, -1.67, 1.02]],
  altai: { gate: 1, at: [[0, -2.28, 0.77], [0.8, -2.28, 0.77]] },
};
export const hasLids = (kind) => Object.hasOwn(HOOD, kind) && Object.hasOwn(BOOT, kind);
const spec = (kind, which) => { const v = (which === 'hood' ? HOOD : BOOT)[kind]; return Array.isArray(v) ? { at: v } : v; };
const lerpAt = (at, x, k) => { // высота ломаной в точке x
  const a = Math.abs(x), i = Math.max(1, at.findIndex((p) => p[0] >= a)), [p, q] = at.at(-1)[0] < a ? [at.at(-1), at.at(-1)] : [at[i - 1], at[i]];
  return p[k] + ((q[k] - p[k]) * (Math.min(a, q[0]) - p[0])) / (q[0] - p[0] || 1);
};
/** Полосы между соседними точками: каждая выпуклая, резать по ним просто. Плоскость [a, b, c, d]: внутри, где ax + by + cz + d ≥ 0 */
export function strips(kind, which) {
  const { at, top } = spec(kind, which), out = [];
  for (let i = 1; i < at.length; i++) for (const s of [1, -1]) {
    const [p, q] = [at[i - 1], at[i]], w = q[0] - p[0], line = (k) => { const m = (q[k] - p[k]) / w; return [m, p[k] - m * p[0]]; }; // v = m·|x| + b
    const planes = [[s, 0, 0, -p[0]], [-s, 0, 0, q[0]]], [m1, b1] = line(1), [m2, b2] = line(2);
    if (which === 'hood') planes.push([-m1 * s, 0, 1, -b1], [m2 * s, 0, -1, b2]);
    else planes.push([m1 * s, 0, -1, b1], [-m2 * s, 1, 0, -b2]);
    if (top) planes.push([0, -1, 0, top]);
    out.push(planes);
  }
  return out;
}

// карта наружной поверхности: самая высокая точка в клетке (сверху) и самая задняя (сзади)
const CELL = 0.04;
function shell(meshes, which, box) {
  const top = new Map(), back = new Map(), key = (a, b) => Math.round(a / CELL) * 1000 + Math.round(b / CELL);
  const lay = (map, tri, u, v, w, better) => {
    const [a, b, c] = tri, det = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
    if (Math.abs(det) < 1e-9) return;
    const lo = (k) => Math.ceil(Math.min(a[k], b[k], c[k]) / CELL - 0.3), hi = (k) => Math.floor(Math.max(a[k], b[k], c[k]) / CELL + 0.3);
    for (let i = lo(u); i <= hi(u); i++) for (let j = lo(v); j <= hi(v); j++) {
      const x = i * CELL - a[u], y = j * CELL - a[v], s = (x * (c[v] - a[v]) - (c[u] - a[u]) * y) / det, t = ((b[u] - a[u]) * y - x * (b[v] - a[v])) / det;
      if (s < -0.15 || t < -0.15 || s + t > 1.15) continue;
      const k = i * 1000 + j, h = a[w] + (b[w] - a[w]) * s + (c[w] - a[w]) * t;
      if (!map.has(k) || better(h, map.get(k))) map.set(k, h);
    }
  };
  for (const { tris } of meshes) for (const tri of tris) if (tri.some((p) => p[2] > box[0] && p[2] < box[1])) {
    lay(top, tri, 0, 2, 1, (n, o) => n > o);
    if (which === 'boot') lay(back, tri, 0, 1, 2, (n, o) => n < o);
  }
  return (x, y, z, deep) => y >= (top.get(key(x, z)) ?? -9) - deep || (which === 'boot' && z <= (back.get(key(x, y)) ?? 9) + deep);
}

const PROUD = 0.075; // насколько глубже наружной поверхности ещё считается крышкой: ниши, окантовки, фонари
/** Разрезать кузов: parts — [{ o, whole }]. Возвращает { lid: [{ o, geometry }], left: [{ o, geometry }] } — в системе кузова */
export function slice(body, parts, kind, which) {
  body.updateWorldMatrix(true, true);
  const away = new THREE.Matrix4().copy(body.matrixWorld).invert(), zones = strips(kind, which), { at, side } = spec(kind, which);
  const box = which === 'hood' ? [Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[2]))] : [-9, Math.max(...at.map((p) => p[1]))], wide = at.at(-1)[0];
  const meshes = [];
  for (const part of parts) {
    const { o, whole: g } = part, { position } = g.attributes, m = new THREE.Matrix4().multiplyMatrices(away, o.matrixWorld), turn = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), names = Object.keys(g.attributes), sizes = names.map((n) => g.attributes[n].itemSize);
    const rows = [];
    for (let i = 0; i < position.count; i++) {
      const row = [];
      names.forEach((n, k) => {
        const a = g.attributes[n];
        if (n === 'position') v.fromBufferAttribute(a, i).applyMatrix4(m);
        else if (n === 'normal') v.fromBufferAttribute(a, i).applyMatrix3(turn).normalize();
        if (n === 'position') row.unshift(v.x, v.y, v.z);
        else if (n === 'normal') row.push(v.x, v.y, v.z);
        else for (let c = 0; c < sizes[k]; c++) row.push(a.getComponent(i, c));
      });
      rows.push(row);
    }
    const idx = g.index, n = idx ? idx.count : position.count, tris = [], flip = m.determinant() < 0;
    for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => rows[idx ? idx.getX(i + k) : i + k]); tris.push(flip ? [t[0], t[2], t[1]] : t); }
    meshes.push({ part, tris, names: ['position', ...names.filter((q) => q !== 'position')], sizes: [3, ...names.flatMap((q, k) => (q === 'position' ? [] : [sizes[k]]))] });
  }
  const thick = spec(kind, which).deep ?? PROUD, outside = shell(meshes, which, box), dist = ([a, b, c, d], p) => a * p[0] + b * p[1] + c * p[2] + d;
  const cut = (poly, plane) => { // многоугольник плоскостью надвое
    const yes = [], no = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], a = dist(plane, p), b = dist(plane, q);
      (a >= 0 ? yes : no).push(p);
      if (a >= 0 !== b >= 0) {
        const k = a / (a - b), r = p.map((w, c) => w + (q[c] - w) * k);
        yes.push(r);
        no.push(r);
      }
    });
    return [yes, no];
  };
  const lid = [], left = [];
  for (const { part, tris, names, sizes } of meshes) {
    const taken = [], kept = [], fan = (poly, out) => { for (let i = 2; i < poly.length; i++) out.push(poly[0], poly[i - 1], poly[i]); };
    for (const tri of tris) {
      const zs = tri.map((p) => p[2]), xs = tri.map((p) => p[0]);
      if (Math.max(...zs) < box[0] || Math.min(...zs) > box[1] || Math.min(...xs) > wide || Math.max(...xs) < -wide) { kept.push(...tri); continue; }
      let rest = [tri], got = [];
      for (const planes of zones) rest = rest.flatMap((poly) => {
        const scraps = [];
        let mine = poly;
        for (const plane of planes) {
          const [yes, no] = cut(mine, plane);
          if (no.length > 2) scraps.push(no);
          mine = yes;
          if (mine.length < 3) return [poly];
        }
        const c = [0, 1, 2].map((k) => mine.reduce((s, p) => s + p[k], 0) / mine.length);
        if (!outside(c[0], c[1], c[2], side ? 0.3 : thick)) return [poly];
        got.push(mine);
        return scraps;
      });
      if (!got.length) { kept.push(...tri); continue; }
      got.forEach((p) => fan(p, taken));
      rest.forEach((p) => fan(p, kept));
    }
    if (!taken.length) continue;
    const make = (list) => { // одинаковые точки не храним дважды
      const geo = new THREE.BufferGeometry(), seen = new Map(), rows = [], index = [];
      for (const p of list) {
        if (!seen.has(p)) { seen.set(p, rows.length); rows.push(p); }
        index.push(seen.get(p));
      }
      let at = 0;
      names.forEach((n, k) => {
        const size = sizes[k], from = at, data = new Float32Array(rows.length * size);
        rows.forEach((r, i) => { for (let c = 0; c < size; c++) data[i * size + c] = r[from + c]; });
        geo.setAttribute(n, new THREE.BufferAttribute(data, size));
        at += size;
      });
      return geo.setIndex(index);
    };
    lid.push({ part, geometry: make(taken) });
    left.push({ part, geometry: make(kept) });
  }
  return { lid, left };
}

export const lined = (kind, which) => which === 'boot' && !!spec(kind, which).trim;
// ось: где петли и на сколько открывается
export function hinge(kind, which, lidGeometries) {
  const { at, gate, side } = spec(kind, which), z = at[0][1];
  let y = 0;
  for (const g of lidGeometries) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 0.12 && Math.abs(p.getX(i)) < 0.3) y = Math.max(y, p.getY(i)); }
  if (side) return { at: [at.at(-1)[0], 0, z], axis: 'y', turn: -1.75 }; // петли слева
  return { at: [0, y - 0.01, z], axis: 'x', turn: which === 'hood' ? (kind === 'matiz' ? -1.3 : -0.95) : gate ? 1.35 : 1.2 };
}
// нутро: стенки по контуру щелей и дно; under — насколько глубоко
export function well(kind, which, heightAt, tail) {
  const { at, side, gate } = spec(kind, which), pos = [], deep = which === 'hood' ? 0.52 : gate || side ? 0.9 : 0.5;
  const wall = (p, q) => pos.push(...p[0], ...q[0], ...q[1], ...p[0], ...q[1], ...p[1]);
  const line = [];
  if (which === 'hood') {
    for (const s of [-1, 1]) for (const p of s < 0 ? [...at].reverse() : at.slice(1)) line.push([p[0] * s, p[2]]);
    for (const s of [1, -1]) for (const p of s > 0 ? [...at].reverse() : at.slice(1)) line.push([p[0] * s, p[1]]);
  } else {
    const w = at.at(-1)[0], corner = Math.max(tail(w - 0.04), tail(w - 0.12)) + 0.03; // дно не торчит из кузова
    line.push([-w, corner], [-w * 0.6, tail(w * 0.6) + 0.03], [w * 0.6, tail(w * 0.6) + 0.03], [w, corner]);
    for (const s of [1, -1]) for (const p of s > 0 ? [...at].reverse() : at.slice(1)) line.push([p[0] * s, side ? -1 : gate ? Math.max(p[1], -1.35) : p[1] + 0.5]);
  }
  const level = which === 'hood' ? null : at[0][2] - 0.1, rows = line.map(([x, z]) => { const y = which === 'hood' ? heightAt(x, z) - 0.02 : at[0][2] + 0.12; return [[x, y, z], [x, level ?? y - deep, z]]; });
  const low = level ?? Math.min(...rows.map((r) => r[1][1]));
  for (const r of rows) r[1][1] = low;
  rows.forEach((r, i) => { if (which === 'hood' || i > 2) wall(r, rows[(i + 1) % rows.length]); }); // к корме багажник открыт
  const mid = [0, low, line.reduce((s, p) => s + p[1], 0) / line.length];
  rows.forEach((r, i) => pos.push(...mid, ...r[1], ...rows[(i + 1) % rows.length][1]));
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return { geo, low, z0: Math.min(...line.map((p) => p[1])), z1: Math.max(...line.map((p) => p[1])), wide: at.at(-1)[0] };
}

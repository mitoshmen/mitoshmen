// Вмятины. Удар: [x, y, z, nx, nz, глубина, радиус] в координатах машины (x — влево, y — вверх, z — вперёд);
// nx, nz — куда вдавило железо. Без графики: проверяется в Node, список уходит по сети и в память телефона.
const CRUSH = 1.2, MOST = 9; // на сколько метров вглубь мнётся кузов; сколько ударов помним
export const DEEP = 0.46;
const round = (v) => Math.round(v * 100) / 100;

export function cleanDents(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const d of list.slice(0, MOST)) {
    if (!Array.isArray(d) || d.length !== 7 || !d.every(Number.isFinite)) continue;
    const [x, y, z, nx, nz, deep, wide] = d, long = Math.hypot(nx, nz);
    if (Math.abs(x) > 1.6 || y < 0 || y > 2.5 || Math.abs(z) > 3.5 || long < 0.5 || long > 1.5) continue;
    out.push([x, y, z, nx / long, nz / long, Math.max(0, Math.min(DEEP, deep)), Math.max(0.2, Math.min(1.4, wide))].map(round));
  }
  return out;
}

// удар в то же место делает старую вмятину глубже, а не добавляет новую
export function addDent(list, dent) {
  const [fresh] = cleanDents([dent]);
  if (!fresh || fresh[5] < 0.02) return list;
  const [x, , z, nx, nz, deep, wide] = fresh, same = list.findIndex((d) => Math.hypot(d[0] - x, d[2] - z) < 0.45 && d[3] * nx + d[4] * nz > 0.6);
  if (same >= 0) {
    const old = list[same], more = round(Math.min(DEEP, Math.max(old[5], deep) + Math.min(old[5], deep) * 0.45));
    return list.map((d, i) => (i === same ? [...d.slice(0, 5), more, Math.max(d[6], wide)] : d));
  }
  const next = [...list, fresh];
  if (next.length > MOST) next.splice(next.reduce((k, d, i) => (d[5] < next[k][5] ? i : k), 0), 1); // самую мелкую забываем
  return next;
}

// железо мнётся складками: гладкий шум от места на кузове, один и тот же для соседних деталей
const hash = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
export function fold(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (v) => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k), mix = (a, b, t) => a + (b - a) * t;
  const side = (n) => mix(mix(hash(i, j, n), hash(i + 1, j, n), u), mix(hash(i, j + 1, n), hash(i + 1, j + 1, n), u), v);
  return mix(side(k), side(k + 1), w) * 2 - 1;
}

// куда сдвинулась точка кузова; пишет в out и возвращает, насколько
export function press(x, y, z, list, out) {
  let ox = 0, oy = 0, oz = 0;
  for (const [cx, cy, cz, nx, nz, deep, r] of list) {
    const dx = x - cx, dy = y - cy, dz = z - cz, into = dx * nx + dz * nz;
    if (into > CRUSH || into < -0.7) continue;
    const side = dx * nz - dz * nx, off = (side * side) / (r * r) + (dy * dy) / (r * r * 1.6 + 0.35);
    if (off > 3.2) continue;
    const near = Math.exp(-off * 1.35), fade = into <= 0 ? 1 : (1 - into / CRUSH) ** 1.4;
    const push = deep * near * fade * (1 + 0.42 * fold(x * 4.3, y * 4.3, z * 4.3)), had = ox * nx + oz * nz;
    if (push > had) {
      ox += nx * (push - had);
      oz += nz * (push - had);
    }
    // за местом удара железо встаёт домиком: капот задирается, бок морщится
    const crest = Math.exp(-(((into - 0.42) / 0.3) ** 2)) * near * deep;
    if (y > cy + 0.1) oy += crest * 0.62 * Math.min(1, (y - cy - 0.1) * 4);
    oy += crest * 0.25 * fold(x * 9 + 7, y * 9, z * 9);
  }
  out[0] = ox;
  out[1] = oy;
  out[2] = oz;
  return Math.hypot(ox, oy, oz);
}

// как повернулась поверхность: поле сдвигов меряем рядом с точкой
const near = [0, 0, 0], here = [0, 0, 0], cols = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
export function lean(x, y, z, nx, ny, nz, list, out) {
  const h = 0.025;
  press(x, y, z, list, here);
  for (let a = 0; a < 3; a++) {
    press(x + (a === 0 ? h : 0), y + (a === 1 ? h : 0), z + (a === 2 ? h : 0), list, near);
    for (let b = 0; b < 3; b++) cols[a][b] = (a === b ? 1 : 0) + (near[b] - here[b]) / h;
  }
  const cross = (p, q, k) => p[(k + 1) % 3] * q[(k + 2) % 3] - p[(k + 2) % 3] * q[(k + 1) % 3];
  let long = 0;
  for (let k = 0; k < 3; k++) {
    out[k] = nx * cross(cols[1], cols[2], k) + ny * cross(cols[2], cols[0], k) + nz * cross(cols[0], cols[1], k);
    long += out[k] ** 2;
  }
  long = Math.sqrt(long) || 1;
  for (let k = 0; k < 3; k++) out[k] /= long;
  return out;
}

// какая вмятина останется: hit — м/с, at — место касания на кузове, thin — столб или дерево (узко), иначе стена
export function dentOf(hit, { along, side, nx, nz }, { x: half, nose, tail }, thin = false) {
  const end = Math.abs(nz) > 0.6, deep = Math.max(0, hit - 2.5) * (end ? 0.024 : 0.015) * (thin ? 1.15 : 0.8);
  return [Math.max(-half, Math.min(half, side)), thin ? 0.62 : 0.58, Math.max(tail, Math.min(nose, along)), nx, nz, Math.min(end ? DEEP : 0.26, deep), thin ? 0.42 : 0.85];
}

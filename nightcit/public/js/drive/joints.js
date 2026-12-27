// Перекрёстки, въезды и переходы: где скругляется угол, где кончаются бордюр и разметка, куда можно ехать с каждой полосы.
// Всё считается из настоящих узлов карты. Без графики, проверяется в Node.
const RADIUS = [11, 10, 8, 6, 3.6]; // радиус скругления угла по классу меньшей из улиц
export const PATH = 6.4, HALF = 1.3; // тротуар: от края асфальта до середины и его половина
const DITCH = 1.95; // арык от края асфальта
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const lanesOf = (road) => Math.max(1, Math.floor((road.one ? road.width : road.width / 2) / 3.5)); // полос в одну сторону

export function createJoints(city) {
  const nodes = new Map(), corners = [], { roads } = city;
  const banned = new Set(), bans = city.data.bans ?? [];
  for (let i = 0; i < bans.length; i += 2) banned.add(`${bans[i]}>${bans[i + 1]}`);
  const allowed = (from, to) => !banned.has(`${from.id}>${to.id}`);

  // направление дороги у её конца: короткие изломы у самого узла не считаются
  const outgoing = (road, end) => {
    const p = road.pts, n = p.length, at = (i) => (end ? [p[n - 2 - i], p[n - 1 - i]] : [p[i], p[i + 1]]);
    const [x, z] = at(0);
    let k = 2;
    while (k + 2 < n && Math.hypot(at(k)[0] - x, at(k)[1] - z) < 5) k += 2;
    const [bx, bz] = at(k), len = Math.hypot(bx - x, bz - z) || 1;
    return { x, z, ux: (bx - x) / len, uz: (bz - z) / len };
  };

  for (const road of roads) {
    // k — где начинается бордюр, g — арык, p — тротуар, m — разметка, soft — рядом только въезд во двор
    road.ends = [0, 1].map(() => ({ L: { k: 0, g: 0, p: 0 }, R: { k: 0, g: 0, p: 0 }, m: 0, soft: false, big: 0 }));
    road.zebras = [];
    if (road.len < 0.3) continue;
    for (const end of [0, 1]) {
      const id = end ? road.to : road.from, dir = outgoing(road, end);
      if (!nodes.has(id)) nodes.set(id, []);
      nodes.get(id).push({ road, end, ...dir, a: Math.atan2(dir.uz, dir.ux), w: road.width / 2, level: road.level });
    }
  }

  const sideOf = (arm, right) => arm.road.ends[arm.end][right !== !!arm.end ? 'R' : 'L']; // сторона дороги, если смотреть от узла
  for (const arms of nodes.values()) {
    const streets = arms.filter((v) => v.level < 4).length;
    for (const v of arms) Object.assign(v.road.ends[v.end], { big: streets, soft: streets < 3 && arms.length > streets && v.level < 4 });
    if (arms.length < 2) continue;
    arms.sort((p, q) => p.a - q.a);
    arms.forEach((i, n) => {
      const j = arms[(n + 1) % arms.length], turn = arms.length === 1 ? 0 : ((j.a - i.a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      const { x, z } = i, right = sideOf(i, true), left = sideOf(j, false), sin = Math.sin(turn), cos = Math.cos(turn);
      const nix = -i.uz, niz = i.ux, njx = -j.uz, njz = j.ux, level = Math.max(i.level, j.level), curb = Math.min(i.level, j.level) < 3 && !(i.road.link && j.road.link);
      if (turn > 2.75) {
        // улица идёт прямо или углом наружу: закрываем клин между кромками
        if (turn > 3.4) corners.push({ kind: 'wedge', level, curb: false, x, z, p: [x, z], arc: [[x + nix * i.w, z + niz * i.w], [x + njx * -j.w, z + njz * -j.w]] });
        return;
      }
      if (turn < 0.32) { // улицы почти параллельны, как на съезде: кромки сходятся далеко
        for (const [v, w, side] of [[i, j.w, right], [j, i.w, left]]) {
          const t = Math.min(v.road.len, (w + v.w) / Math.max(0.05, sin));
          for (const key of ['k', 'g', 'p']) side[key] = Math.max(side[key], t);
        }
        return;
      }
      const meet = (a, b) => (b + a * cos) / sin; // расстояние вдоль первой улицы, где сходятся линии со сдвигом a и b
      const ti = meet(i.w, j.w), tj = meet(j.w, i.w), tan = Math.tan(turn / 2);
      const room = Math.min(i.road.len * (i.road.ends[1 - i.end].big > 2 ? 0.5 : 0.92) - ti, j.road.len * (j.road.ends[1 - j.end].big > 2 ? 0.5 : 0.92) - tj);
      const reach = Math.max(0, Math.min((i.road.link || j.road.link ? 14 : RADIUS[level]) / tan, room)), r = reach * tan;
      const px = x + i.ux * ti + nix * i.w, pz = z + i.uz * ti + niz * i.w;
      if (r > 0.8 && reach < 40) {
        const ax = px + i.ux * reach, az = pz + i.uz * reach, cx = ax + nix * r, cz = az + niz * r, bx = px + j.ux * reach, bz = pz + j.uz * reach;
        const from = Math.atan2(az - cz, ax - cx), sweep = wrap(Math.atan2(bz - cz, bx - cx) - from), steps = level > 3 ? 4 : 7;
        corners.push({ kind: 'corner', level, curb, x, z, p: [px, pz], c: [cx, cz], r, arc: Array.from({ length: steps + 1 }, (_, q) => [cx + Math.cos(from + (sweep * q) / steps) * r, cz + Math.sin(from + (sweep * q) / steps) * r]) });
      }
      for (const [v, o, t, side] of [[i, j, ti, right], [j, i, tj, left]]) {
        const walkway = o.level < 3; // у соседней улицы тоже есть тротуар: они сходятся углом
        side.k = Math.max(side.k, t + reach);
        side.g = Math.max(side.g, side.k, meet(v.w + DITCH, o.w) + (walkway ? 0.6 : 1));
        side.p = Math.max(side.p, walkway ? meet(v.w + PATH, o.w + PATH) - HALF : meet(v.w + PATH, o.w) + 0.4);
        if (o.level < 4 && streets > 2) v.road.ends[v.end].m = Math.max(v.road.ends[v.end].m, t + reach * 0.55);
      }
    });
  }

  // узел, к которому улица подходит на самом деле: въезды во дворы по пути не считаются
  function onward(road, end) {
    for (let k = 0; k < 6; k++) {
      const arms = nodes.get(end ? road.to : road.from) ?? [], streets = arms.filter((v) => v.level < 4);
      if (streets.length !== 2) return { road, end, arms: streets };
      const next = streets.find((v) => v.road !== road);
      if (!next || (next.road.one && next.end)) return { road, end, arms: streets };
      [road, end] = [next.road, 1 - next.end];
    }
    return { road, end, arms: [] };
  }
  // куда можно уехать с этой улицы: { left, straight, right }; разделённые улицы проходим насквозь
  function moves(road, end) {
    const out = { left: false, straight: false, right: false }, first = onward(road, end);
    const own = first.arms.find((v) => v.road === first.road && v.end === first.end);
    if (!own) return out;
    const heading = Math.atan2(-own.ux, -own.uz);
    const walk = (from, arms, depth) => {
      for (const v of arms) {
        if (v.road === from || (v.road.one && v.end) || !allowed(from, v.road)) continue;
        const far = nodes.get(v.end ? v.road.from : v.road.to) ?? [], streets = far.filter((q) => q.level < 4);
        if (depth < 3 && v.road.len < 34 && streets.length > 2) {
          walk(v.road, streets, depth + 1);
          continue;
        }
        const turn = wrap(Math.atan2(v.ux, v.uz) - heading); // курс растёт влево
        if (Math.abs(turn) > 2.5) continue;
        out[turn > 0.62 ? 'left' : turn < -0.62 ? 'right' : 'straight'] = true;
      }
    };
    walk(first.road, first.arms, 0);
    return out;
  }

  // переходы: место на улице из карты, поперёк неё
  const zebras = [];
  for (const [hx, hz, flags] of city.data.crossings ?? []) {
    const x = hx / 2, z = hz / 2;
    let best = null, off = 3.2;
    for (const [, t] of city.around(x, z)) for (const s of t.roads) {
      if (s.level > 3) continue;
      const d = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz)), o = Math.hypot(x - s.ax - s.ux * d, z - s.az - s.uz * d);
      if (o < off - 0.01) [best, off] = [{ s, d }, o];
    }
    if (!best) continue;
    const { s, d } = best, zebra = { x: s.ax + s.ux * d, z: s.az + s.uz * d, ux: s.ux, uz: s.uz, d: s.s0 + d, road: s.road, flags, width: s.width, level: s.level };
    if (s.road.zebras.some((q) => Math.abs(q.d - zebra.d) < 5)) continue;
    s.road.zebras.push(zebra);
    zebras.push(zebra);
  }
  // переход у самого перекрёстка: осевая и полосы начинаются только за ним
  for (const { road, d } of zebras) for (const end of [0, 1]) {
    const off = end ? road.len - d : d, e = road.ends[end];
    if (e.big > 2 && off < e.m + 13 && road.len > off + 12) e.m = Math.max(e.m, off + 3);
  }

  return { nodes, corners, zebras, moves, allowed };
}

// стрелки на полосах слева направо: набор разрешённых направлений для каждой
export function arrows(count, { left, straight, right }) {
  if (count < 2) return [{ left, straight, right }];
  return Array.from({ length: count }, (_, i) => {
    const first = i === 0, last = i === count - 1;
    if (!straight) return { left: left && (!right || i < count / 2), straight: false, right: right && (!left || i >= count / 2) };
    return { left: left && first, straight: !(left && first && count > 2), right: right && last };
  });
}

// вычесть из отрезка [from, to] промежутки [[a, b], …]
export function without(from, to, holes) {
  let parts = [[from, to]];
  for (const [a, b] of holes) parts = parts.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 0.05)));
  return parts.filter(([p, q]) => q > p);
}

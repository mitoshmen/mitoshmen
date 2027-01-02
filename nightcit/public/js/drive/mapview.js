// Карта: мини-карта, экран в салоне и большая карта с маршрутом, пробками и камерами
import { spotOf } from './venues.js';
import { color as heat, jam } from './jams.js';

// днём карта светлая, вечером тёмная
const NIGHT = { ground: '#141b2c', park: '#1d4a38', water: '#1d4c78', house: '#232d45', road: ['#ffc061', '#eef1f8', '#9aa8c8', '#4d5a7a', '#36415c'], text: '#fff', pin: '#ffe2b0', edge: '#0b1020', way: '#2f8bff', other: '#8fa3cc' };
const DAY = { ground: '#e4e8ee', park: '#bfe0b4', water: '#9fcdf0', house: '#d0d5de', road: ['#ffc247', '#ffffff', '#ffffff', '#f7f8fa', '#f1f3f6'], text: '#1d2638', pin: '#7a2d00', edge: '#ffffff', way: '#1f6bff', other: '#8493b0' };
const LEVEL = [null, '#ffb01c', '#ff3d32'];

export function createMapView(city) {
  const wide = [[], [], [], [], []]; // улицы по классам — для большой карты
  const boxOf = (p) => {
    let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 2) {
      a = Math.min(a, p[i]);
      b = Math.min(b, p[i + 1]);
      c = Math.max(c, p[i]);
      d = Math.max(d, p[i + 1]);
    }
    return [a, b, c, d];
  };
  for (const r of city.roads) wide[r.level].push(r);
  const boxes = wide.map((list) => new Float32Array(list.flatMap((r) => boxOf(r.pts)))), areas = new Map([city.parks, city.water].map((list) => [list, list.map(boxOf)]));

  // земля, парки, дома и улицы вокруг (x, z) в радиусе seen; k — точек на метр
  function base(g, o, k, seen) {
    const far = o.span > 2000, ink = o.day ? DAY : NIGHT, ROAD = ink.road, x1 = o.x - seen, x2 = o.x + seen, z1 = o.z - seen, z2 = o.z + seen;
    for (const [list, tint] of [[city.parks, ink.park], [city.water, ink.water]]) {
      g.fillStyle = tint;
      for (const [n, p] of list.entries()) {
        const [a, b, c, d] = areas.get(list)[n];
        if (c < x1 || a > x2 || d < z1 || b > z2) continue;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.fill();
      }
    }
    if (!far) {
      g.fillStyle = ink.house;
      g.beginPath();
      for (const [, t] of city.around(o.x, o.z, Math.max(1, Math.ceil(seen / 200)))) for (const h of t.houses) {
        for (let i = 0; i < h.pts.length; i += 2) i ? g.lineTo(h.pts[i], h.pts[i + 1]) : g.moveTo(h.pts[i], h.pts[i + 1]);
      }
      g.fill();
      g.fillStyle = '#8c2f6b'; // наши заведения
      for (const v of city.venues) {
        g.fillStyle = v.station ? '#c98420' : '#8c2f6b';
        g.beginPath();
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p = spotOf(v, (a * v.w) / 2, (b * v.d) / 2);
          g.lineTo(p.x, p.z);
        }
        g.fill();
      }
    }
    g.lineCap = g.lineJoin = 'round';
    for (const n of [4, 3, 2, 1, 0]) {
      if (o.span > 5000 && n > 2 || n === 4 && o.span > 1300) continue;
      g.lineWidth = far ? Math.max([3, 2, 1.1, 0.7, 0.5][n] / k, [15, 11, 8, 5, 3][n]) : [17, 13, 10, 7, 4][n];
      const lines = new Map(); // цвет → путь: одним махом быстрее
      const box = boxes[n];
      for (let i = 0, q = 0; i < wide[n].length; i++, q += 4) {
        if (box[q + 2] < x1 || box[q] > x2 || box[q + 3] < z1 || box[q + 1] > z2) continue;
        const r = wide[n][i];
        const busy = o.hour === undefined || n > 1 ? 0 : jam(r, o.hour), tint = busy > 0.38 ? heat(busy) : ROAD[n];
        if (!lines.has(tint)) lines.set(tint, new Path2D());
        const line = lines.get(tint), p = r.pts;
        line.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) line.lineTo(p[i], p[i + 1]);
      }
      for (const [tint, line] of lines) {
        g.strokeStyle = tint;
        g.stroke(line);
      }
    }
  }
  // линии ЛРТ и метро поверх улиц
  function lines(g, o, k) {
    const { transit } = city;
    if (!transit) return;
    const wide = Math.max(3.2 / k, 4), draw = (list, tint, dash) => {
      g.beginPath();
      for (const [x, z] of list) g.lineTo(x, z);
      g.lineWidth = wide * 1.7;
      g.strokeStyle = o.day ? '#fff' : '#0b1020';
      g.setLineDash([]);
      g.stroke();
      g.lineWidth = wide;
      g.strokeStyle = tint;
      g.setLineDash(dash);
      g.stroke();
      g.setLineDash([]);
    };
    const axis = city.data.transit.line;
    draw(track ??= Array.from({ length: Math.ceil(transit.len / 25) + 1 }, (_, i) => transit.on(Math.min(transit.len, i * 25))).map((p) => [p.x, p.z]), '#19a0a8', []);
    if (o.low) return;
    // метро сплошной красной линией по настоящей оси, станции — белые кружки с красной каймой
    draw(axis ? Array.from({ length: axis.length / 2 }, (_, i) => [axis[i * 2], axis[i * 2 + 1]]) : transit.metro.map((m) => [m[1], m[2]]), '#ff3b30', []);
    for (const [, x, z] of transit.metro) for (const [r, tint] of [[1.55, '#ff3b30'], [0.9, '#fff']]) {
      g.fillStyle = tint;
      g.beginPath();
      g.arc(x, z, wide * r, 0, 7);
      g.fill();
    }
  }
  let track = null;
  const ready = new WeakMap(); // холст → заранее нарисованная карта

  // o: x, z — центр, span — сколько метров по ширине, turn — поворот, route/from — путь, hour — для пробок
  function draw(cv, o) {
    const g = cv.getContext('2d'), k = cv.width / o.span, far = o.span > 2000, seen = o.span / 2 * 1.5;
    const ink = o.day ? DAY : NIGHT;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = ink.ground;
    g.fillRect(0, 0, cv.width, cv.height);
    g.translate(cv.width / 2, cv.height * (o.low ?? 0.5));
    g.rotate(o.turn ?? 0);
    g.scale(k, k);
    g.translate(-o.x, -o.z);
    if (o.low) { // мини-карта: берём готовый кусок и перерисовываем его, только когда отъехали
      const half = o.span + 70, tint = `${ink === DAY}${k}${Math.floor((o.hour ?? 0) * 6)}`;
      let own = ready.get(cv);
      if (!own || own.tint !== tint || Math.hypot(own.x - o.x, own.z - o.z) > 60) {
        const sheet = own?.sheet ?? document.createElement('canvas'), wideSheet = Math.ceil(half * 2 * k), b = sheet.getContext('2d');
        if (sheet.width !== wideSheet) sheet.width = sheet.height = wideSheet;
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.fillStyle = ink.ground;
        b.fillRect(0, 0, wideSheet, wideSheet);
        b.setTransform(k, 0, 0, k, (half - o.x) * k, (half - o.z) * k);
        base(b, o, k, half);
        lines(b, o, k);
        ready.set(cv, (own = { sheet, tint, x: o.x, z: o.z }));
      }
      g.drawImage(own.sheet, own.x - half, own.z - half, half * 2, half * 2);
      g.lineCap = g.lineJoin = 'round';
    } else {
      base(g, o, k, seen * 2);
      lines(g, o, k);
    }
    const wideWay = Math.max(far ? 7 / k : 0, far ? 0 : 15);
    const stroke = (path, tint, w) => {
      g.strokeStyle = tint;
      g.lineWidth = w;
      g.stroke(path);
    };
    for (const r of o.others ?? []) { // запасные пути серые, лежат под выбранным
      const line = new Path2D();
      for (let i = 0; i < r.x.length; i++) line.lineTo(r.x[i], r.z[i]);
      stroke(line, ink.edge, wideWay);
      stroke(line, ink.other, wideWay * 0.66);
    }
    if (o.route) {
      const { x, z, road } = o.route, from = o.from ?? 0, paths = [new Path2D(), new Path2D(), new Path2D()], me = o.me;
      if (me) paths[0].moveTo(me.x, me.z);
      for (let i = from + (me ? 1 : 0); i < x.length; i++) {
        paths[0].lineTo(x[i], z[i]);
        const busy = i > from && o.hour !== undefined ? jam(road[i], o.hour) : 0, hot = busy > 0.66 ? 2 : busy > 0.38 ? 1 : 0;
        if (!hot) continue;
        paths[hot].moveTo(i - 1 === from && me ? me.x : x[i - 1], i - 1 === from && me ? me.z : z[i - 1]);
        paths[hot].lineTo(x[i], z[i]);
      }
      stroke(paths[0], '#ffffff', wideWay);
      stroke(paths[0], ink.way, wideWay * 0.66);
      for (const n of [1, 2]) stroke(paths[n], LEVEL[n], wideWay * 0.66);
    }
    const dot = (x, z, tint, r) => {
      g.fillStyle = tint;
      g.beginPath();
      g.arc(x, z, r / k, 0, 7);
      g.fill();
    };
    for (const c of o.cams ?? []) {
      dot(c.x, c.z, '#fff', far ? 3 : 7);
      dot(c.x, c.z, '#d5202c', far ? 2 : 5);
    }
    for (const c of o.bots ?? []) dot(c.x, c.z, '#8ea0c8', 2.6);
    // патруль: обычный — синяя точка, в погоне мигает красным и синим
    for (const c of o.cops ?? []) {
      dot(c.x, c.z, '#fff', c.hot ? 8 : 5);
      dot(c.x, c.z, c.hot && performance.now() % 500 < 250 ? '#ff2a1c' : '#1f4dff', c.hot ? 6 : 3.6);
    }
    if (o.car) { // своя машина, пока гуляем
      dot(o.car.x, o.car.z, '#fff', far ? 9 : 8);
      dot(o.car.x, o.car.z, '#ff2f7a', far ? 7 : 6);
    }
    for (const c of o.drivers ?? []) dot(c.x, c.z, '#46e08a', far ? 7 : 5);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // значки и подписи не крутятся вместе с картой
    const turn = o.turn ?? 0, cos = Math.cos(turn), sin = Math.sin(turn);
    const at = (x, z) => [cv.width / 2 + ((x - o.x) * cos - (z - o.z) * sin) * k, cv.height * (o.low ?? 0.5) + ((x - o.x) * sin + (z - o.z) * cos) * k];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const u = o.unit ?? 1, taken = [];
    // «12 мин» на каждом пути
    for (const p of o.tags ?? []) {
      const [x, y] = at(p.x, p.z);
      g.font = `700 ${12 * u}px system-ui, sans-serif`;
      const w = g.measureText(p.title).width / 2 + 8 * u, h = 11 * u, cx = Math.max(w + 4 * u, Math.min(cv.width - w - 4 * u, x)), cy = Math.max(h + 4 * u, Math.min(cv.height - h - 4 * u, y));
      if (taken.some((b) => b[0] < cx + w && b[2] > cx - w && b[1] < cy + h && b[3] > cy - h)) continue;
      taken.push([cx - w, cy - h, cx + w, cy + h]);
      g.fillStyle = p.main ? ink.way : ink.other;
      g.strokeStyle = '#fff';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.roundRect(cx - w, cy - h, w * 2, h * 2, 8 * u);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.fillText(p.title, cx, cy + u);
    }
    for (const p of o.pins ?? []) {
      const [x, y] = at(p.x, p.z);
      if (x < 0 || y < 0 || x > cv.width || y > cv.height) continue;
      g.fillStyle = p.tint ?? '#ffb347';
      g.strokeStyle = '#0b1020';
      g.lineWidth = 2 * u;
      g.beginPath();
      g.arc(x, y - 13 * u, 8 * u, Math.PI * 0.85, Math.PI * 2.15);
      g.lineTo(x, y);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(x, y - 13 * u, 3 * u, 0, 7);
      g.fill();
    }
    for (const p of [...(o.pins ?? []), ...(o.names ?? [])]) {
      if (!p.title) continue;
      const pin = p.tint !== undefined || p.pin, [x, y] = at(p.x, p.z), ty = y + (pin ? 9 * u : 0);
      g.font = `${pin ? 600 : 500} ${(pin ? 12 : 11) * u}px system-ui, sans-serif`;
      const w = g.measureText(p.title).width / 2 + 3 * u, box = [x - w, ty - 7 * u, x + w, ty + 7 * u];
      if (box[0] < 0 || box[2] > cv.width || ty < 8 * u || ty > cv.height - 8 * u || taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue; // подписи не налезают друг на друга
      taken.push(box);
      g.lineWidth = 4 * u;
      g.strokeStyle = ink.edge;
      g.strokeText(p.title, x, ty);
      g.fillStyle = pin ? ink.pin : ink.text;
      g.fillText(p.title, x, ty);
    }
    if (o.me) {
      const [x, y] = at(o.me.x, o.me.z), a = Math.PI - o.me.heading + turn, r = (o.size ?? 12) * u;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = '#ff2f7a';
      g.strokeStyle = '#fff';
      g.lineWidth = r / 5;
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(r * 0.7, r * 0.75);
      g.lineTo(0, r * 0.35);
      g.lineTo(-r * 0.7, r * 0.75);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }
  return { draw };
}

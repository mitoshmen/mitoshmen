// Карта: мини-карта, экран в салоне и большая карта с маршрутом, пробками и камерами
import { spotOf } from './venues.js';
import { color as heat, jam } from './jams.js';

const ROAD = ['#ffc061', '#eef1f8', '#9aa8c8', '#4d5a7a'];

export function createMapView(city) {
  const wide = [[], [], [], []]; // улицы по классам — для большой карты
  for (const r of city.roads) wide[r.level].push(r);

  // o: x, z — центр, span — сколько метров по ширине, turn — поворот, route/from — путь, hour — для пробок
  function draw(cv, o) {
    const g = cv.getContext('2d'), k = cv.width / o.span, far = o.span > 2000, seen = o.span / 2 * 1.5;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#141b2c';
    g.fillRect(0, 0, cv.width, cv.height);
    g.translate(cv.width / 2, cv.height * (o.low ?? 0.5));
    g.rotate(o.turn ?? 0);
    g.scale(k, k);
    g.translate(-o.x, -o.z);
    const outside = (p) => p[0] < o.x - seen * 2 && p[p.length - 2] < o.x - seen * 2 || p[0] > o.x + seen * 2 && p[p.length - 2] > o.x + seen * 2 || p[1] < o.z - seen * 2 && p[p.length - 1] < o.z - seen * 2 || p[1] > o.z + seen * 2 && p[p.length - 1] > o.z + seen * 2;
    for (const [list, tint] of [[city.parks, '#1d4a38'], [city.water, '#1d4c78']]) {
      g.fillStyle = tint;
      for (const p of list) {
        if (outside(p)) continue;
        g.beginPath();
        for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
        g.fill();
      }
    }
    if (!far) {
      g.fillStyle = '#232d45';
      g.beginPath();
      for (const [, t] of city.around(o.x, o.z, Math.max(1, Math.ceil(o.span / 400)))) for (const h of t.houses) {
        for (let i = 0; i < h.pts.length; i += 2) i ? g.lineTo(h.pts[i], h.pts[i + 1]) : g.moveTo(h.pts[i], h.pts[i + 1]);
      }
      g.fill();
      g.fillStyle = '#8c2f6b'; // наши заведения
      for (const v of city.venues) {
        g.beginPath();
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p = spotOf(v, (a * v.w) / 2, (b * v.d) / 2);
          g.lineTo(p.x, p.z);
        }
        g.fill();
      }
    }
    g.lineCap = g.lineJoin = 'round';
    for (const n of [3, 2, 1, 0]) {
      if (o.span > 5000 && n === 3) continue;
      g.lineWidth = far ? Math.max([3, 2, 1.1, 0.7][n] / k, [15, 11, 8, 5][n]) : [17, 13, 10, 7][n];
      const lines = new Map(); // цвет → путь: одним махом быстрее
      for (const r of wide[n]) {
        if (outside(r.pts)) continue;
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
    if (o.route) {
      const { x, z } = o.route, line = new Path2D(), from = o.from ?? 0;
      if (o.me) line.moveTo(o.me.x, o.me.z);
      for (let i = from + (o.me ? 1 : 0); i < x.length; i++) line.lineTo(x[i], z[i]);
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(far ? 7 / k : 0, far ? 0 : 15);
      g.stroke(line);
      g.strokeStyle = '#2f8bff';
      g.lineWidth *= 0.66;
      g.stroke(line);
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
    for (const c of o.drivers ?? []) dot(c.x, c.z, '#46e08a', far ? 7 : 5);
    g.setTransform(1, 0, 0, 1, 0, 0);
    // значки и подписи не крутятся вместе с картой
    const turn = o.turn ?? 0, cos = Math.cos(turn), sin = Math.sin(turn);
    const at = (x, z) => [cv.width / 2 + ((x - o.x) * cos - (z - o.z) * sin) * k, cv.height * (o.low ?? 0.5) + ((x - o.x) * sin + (z - o.z) * cos) * k];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const u = o.unit ?? 1, taken = [];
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
      g.strokeStyle = '#0b1020';
      g.strokeText(p.title, x, ty);
      g.fillStyle = pin ? '#ffe2b0' : '#fff';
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

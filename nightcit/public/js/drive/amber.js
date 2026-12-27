// Приборы баварских машин девяностых: чёрные круглые циферблаты, ночью янтарно-красная подсветка.
// Кольца и магнитола вылеплены в tools/build_cockpit_classic.py, здесь рисуется то, что на них видно.
export const WIDE = 1248, HIGH = 468;
const TAU = Math.PI * 2, FONT = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
const FROM = Math.PI * 0.76, TO = Math.PI * 2.24, BIG = 190, SMALL = 84;
const LEFT = { x: 384, y: 246, r: BIG }, RIGHT = { x: 864, y: 246, r: BIG }, FUEL = { x: 92, y: 330, r: SMALL }, HEAT = { x: 1156, y: 330, r: SMALL };
const INK = { day: { ink: '#e9e6de', soft: '#a7a49b', red: '#d8392c', needle: '#ff4a22', well: ['#15161a', '#08090b'] }, night: { ink: '#ff8a48', soft: '#d8622c', red: '#ff2f1c', needle: '#ff6a34', well: ['#371007', '#0b0302'] } };

const text = (g, s, x, y, size, color, weight = 600) => {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${FONT}`;
  g.fillText(s, x, y);
};

// всё, что не меняется на ходу
export function amberFaces(g, max, right, lit) {
  const c = INK[lit ? 'night' : 'day'], line = (d, a, from, to, w, color) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(d.x + Math.cos(a) * d.r * from, d.y + Math.sin(a) * d.r * from);
    g.lineTo(d.x + Math.cos(a) * d.r * to, d.y + Math.sin(a) * d.r * to);
    g.stroke();
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowBlur = 0;
  g.fillStyle = '#030304';
  g.fillRect(0, 0, WIDE, HIGH);
  for (const d of [LEFT, RIGHT, FUEL, HEAT]) {
    const well = g.createRadialGradient(d.x, d.y, d.r * 0.1, d.x, d.y, d.r);
    well.addColorStop(0, c.well[0]);
    well.addColorStop(1, c.well[1]);
    g.fillStyle = well;
    g.beginPath();
    g.arc(d.x, d.y, d.r, 0, TAU);
    g.fill();
  }
  if (lit) Object.assign(g, { shadowColor: '#ff4a12', shadowBlur: 10 });
  const scale = (d, top, major, minor, red, size, from = 0) => {
    const at = (v) => FROM + ((v - from) / (top - from)) * (TO - FROM);
    if (red < top) {
      g.strokeStyle = c.red;
      g.lineWidth = 15;
      g.beginPath();
      g.arc(d.x, d.y, d.r * 0.885, at(red), at(top));
      g.stroke();
    }
    for (let i = 0; i <= Math.round(top / minor); i++) {
      const v = i * minor, main = Math.abs(v / major - Math.round(v / major)) < 1e-6;
      line(d, at(v), main ? 0.8 : 0.86, 0.95, main ? 7 : 3, v >= red && red < top ? c.red : c.ink);
      if (main) text(g, v, d.x + Math.cos(at(v)) * d.r * 0.64, d.y + Math.sin(at(v)) * d.r * 0.64, size, c.ink);
    }
  };
  scale(LEFT, max, max > 260 ? 40 : 20, 10, Infinity, 23);
  scale(RIGHT, right.top, right.mark, right.half / 2, right.red, 38);
  text(g, 'km/h', LEFT.x, LEFT.y + 122, 20, c.soft);
  text(g, right.unit, RIGHT.x, RIGHT.y + 122, 18, c.soft);
  // бак и градусник: дуга сверху
  for (const [d, a, b, low] of [[FUEL, '0', '1', true], [HEAT, 'C', 'H', false]]) {
    for (const k of [0, 0.25, 0.5, 0.75, 1]) line(d, Math.PI * (1.12 + 0.76 * k), k % 0.5 ? 0.76 : 0.66, 0.9, k % 0.5 ? 3 : 6, (low ? k === 0 : k === 1) ? c.red : !low && k === 0 && !lit ? '#58a8ff' : c.ink);
    text(g, a, d.x - 40, d.y + 14, 22, c.soft);
    text(g, b, d.x + 40, d.y + 14, 22, c.soft);
  }
  g.strokeStyle = g.fillStyle = c.soft;
  g.lineWidth = 3;
  g.strokeRect(FUEL.x - 9, FUEL.y + 36, 14, 20);
  g.fillRect(FUEL.x + 8, FUEL.y + 42, 3, 14);
  g.fillRect(HEAT.x - 2, HEAT.y + 34, 5, 16);
  g.beginPath();
  g.arc(HEAT.x, HEAT.y + 53, 6, 0, TAU);
  g.fill();
  g.shadowBlur = 0;
}

function needle(g, d, a, lit) {
  const c = INK[lit ? 'night' : 'day'], cos = Math.cos(a), sin = Math.sin(a), w = d.r > 100 ? 5 : 3.5;
  if (lit) Object.assign(g, { shadowColor: '#ff3a08', shadowBlur: 14 });
  g.fillStyle = c.needle;
  g.beginPath();
  g.moveTo(d.x - cos * d.r * 0.18 - sin * w, d.y - sin * d.r * 0.18 + cos * w);
  g.lineTo(d.x + cos * d.r * 0.88 - sin * w * 0.35, d.y + sin * d.r * 0.88 + cos * w * 0.35);
  g.lineTo(d.x + cos * d.r * 0.88 + sin * w * 0.35, d.y + sin * d.r * 0.88 - cos * w * 0.35);
  g.lineTo(d.x - cos * d.r * 0.18 + sin * w, d.y - sin * d.r * 0.18 - cos * w);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = '#0b0b0d';
  g.beginPath();
  g.arc(d.x, d.y, d.r * 0.13, 0, TAU);
  g.fill();
}

// v: скорость, обороты, бак, градусник — доли шкалы; arrows — что мигает
export function amberPanel(g, face, v, { lit, left, right, gear, limit, over, trip, beam, brake, draw }) {
  g.drawImage(face, 0, 0);
  const c = INK[lit ? 'night' : 'day'], at = (k, a, b) => a + Math.max(0, Math.min(1, k)) * (b - a);
  g.fillStyle = lit ? '#1c0a05' : '#1b1c1a';
  g.fillRect(LEFT.x - 56, LEFT.y + 62, 112, 34);
  text(g, trip, LEFT.x, LEFT.y + 80, 27, c.ink, 500);
  text(g, gear, 624, 318, 52, c.ink, 700);
  if (limit) text(g, limit, 624, 370, 32, over ? '#ff2f1c' : c.soft, 700);
  for (const [on, x, side] of [[left, 590, -1], [right, 658, 1]]) {
    g.fillStyle = on ? '#0a6b2c' : '#0b0d0c';
    if (on) Object.assign(g, { shadowColor: '#1fff72', shadowBlur: 34 });
    g.beginPath();
    g.arc(x, 112, 30, 0, TAU);
    g.fill();
    g.shadowBlur = on ? 12 : 0;
    g.fillStyle = on ? '#4dff94' : '#191d1a';
    draw.arrow(g, x, 112, 18, side);
    g.shadowBlur = 0;
  }
  if (beam) {
    g.fillStyle = g.strokeStyle = '#3f9bff';
    draw.lamp(g, 624, 196, 16);
  }
  if (brake) {
    g.fillStyle = g.strokeStyle = '#ff2f1c';
    draw.parking(g, 624, 248, 17);
  }
  needle(g, LEFT, at(v.speed, FROM, TO), lit);
  needle(g, RIGHT, at(v.rpm, FROM, TO), lit);
  needle(g, FUEL, at(v.fuel, Math.PI * 1.12, Math.PI * 1.88), lit);
  needle(g, HEAT, at(v.heat, Math.PI * 1.12, Math.PI * 1.88), lit);
}

// окошко магнитолы: станция, часы и красная шкала
export function createRadioFace() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 104 }), g = canvas.getContext('2d');
  let seen = '';
  return {
    canvas,
    draw(title, clock, lit, at) {
      const state = `${title} ${clock} ${lit} ${at}`;
      if (state === seen) return false;
      seen = state;
      g.fillStyle = lit ? '#120503' : '#151a17';
      g.fillRect(0, 0, 512, 104);
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      const ink = lit ? '#ffd9b8' : '#c9d6c6';
      g.fillStyle = ink;
      g.font = `600 46px ${FONT}`;
      g.fillText(title.toUpperCase(), 14, 40, 340);
      g.textAlign = 'right';
      g.fillStyle = lit ? '#ff6a34' : ink;
      g.fillText(clock, 500, 40);
      g.fillStyle = lit ? '#ff3a1c' : '#7b8a78';
      for (let i = 0; i < 40; i++) g.fillRect(14 + i * 12.4, 82, 4, i % 5 ? 7 : 13);
      g.fillStyle = '#ff5a34';
      g.fillRect(14 + at * 484, 72, 6, 28);
      return true;
    },
  };
}

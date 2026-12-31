// Приборы. На экране — круглый спортивный прибор, в салоне — щиток с четырьмя циферблатами.
import { CARS, lever } from './physics.js';
import { amberFaces, amberPanel, createRadioFace } from './amber.js';
import { CABINS } from './cabins.js';
import { drawFace, drawLive } from './dials.js';

const FONT = 'system-ui, sans-serif';
const LEFT = 1, RIGHT = 2, HEAD = 4;
const steps = (top) => (top > 280 ? [320, 40] : top > 200 ? [260, 20] : [220, 20]);
const gearName = (car) => (lever(car) !== 'D' ? lever(car) : CARS[car.kind]?.engine.electric || Math.abs(car.speed) < 0.1 ? 'D' : `D${car.gear}`);
// правый прибор: обороты, а у электромобиля — сколько киловатт берёт мотор
const effort = ({ redline, engine }) => (engine.electric
  ? { top: engine.kw, mark: 50, fine: 10, half: 25, red: engine.kw, unit: 'kW', of: (car) => (car.load ?? 0) * engine.kw }
  : { top: Math.ceil(redline / 1000), mark: 1, fine: 0.2, half: 0.5, red: redline / 1000 - 0.8, unit: '1/min × 1000', of: (car) => car.rpm / 1000 });

// поворотник, фара, ручник — маленькие рисунки, как на настоящем щитке
function arrow(g, x, y, r, side) {
  g.beginPath();
  g.moveTo(x + side * r, y);
  g.lineTo(x, y - r * 0.85);
  g.lineTo(x, y - r * 0.38);
  g.lineTo(x - side * r * 0.8, y - r * 0.38);
  g.lineTo(x - side * r * 0.8, y + r * 0.38);
  g.lineTo(x, y + r * 0.38);
  g.lineTo(x, y + r * 0.85);
  g.closePath();
  g.fill();
}
function lamp(g, x, y, r) {
  g.beginPath();
  g.arc(x + r * 0.1, y, r * 0.62, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  g.lineWidth = r * 0.2;
  for (const k of [-0.45, 0, 0.45]) {
    g.beginPath();
    g.moveTo(x - r * 0.12, y + k * r);
    g.lineTo(x - r * 0.95, y + k * r + r * 0.2);
    g.stroke();
  }
}
// лампа «пора на заправку»
function pump(g, x, y) {
  Object.assign(g, { fillStyle: '#ffb020', strokeStyle: '#ffb020', lineWidth: 4 });
  g.strokeRect(x - 12, y - 13, 17, 26);
  g.fillRect(x - 8, y - 9, 9, 8);
  g.beginPath();
  g.moveTo(x + 5, y - 6);
  g.lineTo(x + 13, y);
  g.lineTo(x + 13, y + 12);
  g.stroke();
}
function parking(g, x, y, r) {
  g.lineWidth = r * 0.2;
  g.beginPath();
  g.arc(x, y, r * 0.66, 0, 7);
  g.stroke();
  g.font = `bold ${r * 0.95}px ${FONT}`;
  g.fillText('!', x, y + r * 0.06);
}

const TAU = Math.PI * 2;
// щиток 0,416×0,156 м: 3000 точек на метр, кольца из Blender стоят на тех же местах
const WIDE = 1248, HIGH = 468, BIG = 198, SMALL = 93, MID = HIGH / 2;

export function createDash(canvas) {
  const g = canvas.getContext('2d');
  const inside = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }), p = inside.getContext('2d');
  const face = document.createElement('canvas'), f = face.getContext('2d'); // то, что на циферблатах не меняется
  let shown = 0, seen = '', drawn = '', fuel = 0.78, heat = 0.1, trip = 0, last = 0, revs = 0, seat = null, quick = 0;

  // экранный прибор: стеклянная линза, веер делений вместо кольца, крупная скорость, бак снизу
  const FAN = 46, HUES = [[0, [86, 226, 255]], [0.55, [120, 255, 190]], [0.78, [255, 206, 84]], [1, [255, 70, 84]]];
  const hue = (k) => {
    const n = HUES.findIndex(([at]) => at >= k), [a, from] = HUES[Math.max(0, n - 1)], [b, to] = HUES[Math.max(0, n)], t = b > a ? (k - a) / (b - a) : 0;
    return `rgb(${from.map((v, q) => Math.round(v + (to[q] - v) * t))})`;
  };
  function hud(car, spec, { mask = 0, blink = false, hand = 0, drift = false, limit = 0, tank = 1, high = false } = {}) {
    const box = canvas.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(box * dpr);
    if (!W) return;
    const kmh = Math.abs(car.speed) * 3.6;
    const tick = performance.now();
    shown += (kmh - shown) * (tick - quick > 400 ? 1 : 1 - Math.exp((quick - tick) / 70));
    quick = tick;
    const { top, red, of } = effort(spec), rpm = Math.min(top, of(car)), lit = Math.round((rpm / top) * FAN), litres = Math.round(tank * 40);
    const state = `${W} ${Math.round(shown)} ${lit} ${litres} ${gearName(car)} ${mask} ${blink} ${hand} ${drift} ${limit} ${high} ${spec.redline}`;
    if (state === seen) return; // ничего не изменилось: рисовать нечего
    seen = state;
    if (canvas.width !== W || canvas.height !== W) Object.assign(canvas, { width: W, height: W });
    g.setTransform(W / 200, 0, 0, W / 200, 0, 0); // рисуем в условных 200×200
    g.clearRect(0, 0, 200, 200);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const c = 100, A = Math.PI * 0.8, B = Math.PI * 2.2;
    const lens = g.createRadialGradient(c, 64, 10, c, c, 98);
    lens.addColorStop(0, '#0b1220d8');
    lens.addColorStop(0.7, '#0a1020cc');
    lens.addColorStop(1, '#1a253cb0');
    g.fillStyle = lens;
    g.beginPath();
    g.arc(c, c, 98, 0, TAU);
    g.fill();
    // блик по верхней кромке стекла
    const glare = g.createLinearGradient(0, 2, 0, 74);
    glare.addColorStop(0, '#ffffff4d');
    glare.addColorStop(1, '#ffffff00');
    g.fillStyle = glare;
    g.beginPath();
    g.ellipse(c, 40, 74, 34, 0, 0, TAU);
    g.fill();
    // веер оборотов: чем выше, тем длиннее и горячее деление
    g.lineCap = 'round';
    for (let i = 0; i < FAN; i++) {
      const k = i / (FAN - 1), a = A + k * (B - A), cos = Math.cos(a), sin = Math.sin(a), hot = k * top >= red && red < top, on = i < lit, long = 9 + k * 9;
      g.strokeStyle = on ? hue(k) : hot ? '#ff465a66' : '#ffffff2e';
      g.lineWidth = on ? 3.6 : 2.6;
      g.beginPath();
      g.moveTo(c + cos * 92, c + sin * 92);
      g.lineTo(c + cos * (92 - long), c + sin * (92 - long));
      g.stroke();
    }
    // бак — тонкая дуга внизу
    const low = tank < 0.12, F = Math.PI * 0.69, E = Math.PI * 0.31;
    const level = (to, color) => {
      g.strokeStyle = color;
      g.lineWidth = 4.5;
      g.beginPath();
      g.arc(c, c, 88, F, to, true);
      g.stroke();
    };
    level(E, '#ffffff2e');
    if (tank > 0.01) level(F + (E - F) * Math.min(1, tank), low ? '#ff465a' : '#ffc54d');
    g.lineCap = 'butt';
    // скорость; выше разрешённой — красным
    const over = limit && kmh > limit + 2;
    g.fillStyle = over ? '#ff6a72' : '#fff';
    g.font = `800 ${shown >= 99.5 ? 58 : 66}px ${FONT}`;
    g.fillText(Math.round(shown), c, 92);
    g.fillStyle = drift ? '#ffc54d' : '#c3cee2';
    g.font = `600 12px ${FONT}`;
    g.fillText(drift ? 'дрифт' : spec.engine.electric ? 'км/ч · ток' : 'км/ч', c, 128);
    // передача
    g.fillStyle = rpm > red ? '#ff465a' : '#ffffff26';
    g.beginPath();
    g.roundRect(c - 19, 141, 38, 25, 12.5);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `800 17px ${FONT}`;
    g.fillText(gearName(car), c, 154.5);
    const tell = (on, color, draw, x, y, r = 8.5) => {
      if (!on) return;
      g.fillStyle = g.strokeStyle = color;
      draw(g, x, y, r);
    };
    tell(mask & LEFT && blink, '#4dff8f', (q, x, y, r) => arrow(q, x, y, r, -1), 66, 47);
    tell(mask & RIGHT && blink, '#4dff8f', (q, x, y, r) => arrow(q, x, y, r, 1), 134, 47);
    tell(mask & HEAD, high ? '#5aa2ff' : '#6dffa8', lamp, 62, 143);
    tell(hand, '#ff5a68', parking, 138, 143);
  }

  // ---------- щиток в салоне ----------
  const numeral = (q, text, x, y, size, color = '#f2f0e8') => {
    q.fillStyle = color;
    q.font = `500 ${size}px "Helvetica Neue", Arial, sans-serif`;
    q.fillText(text, x, y);
  };
  function dial(cx, r, from, to, max, major, minor, name, red) {
    const at = (v) => from + (v / max) * (to - from), big = r > 120;
    const well = f.createRadialGradient(cx, MID - r * 0.25, r * 0.1, cx, MID, r);
    well.addColorStop(0, '#1b1d22');
    well.addColorStop(0.7, '#0b0c0f');
    well.addColorStop(1, '#030304');
    f.fillStyle = well;
    f.beginPath();
    f.arc(cx, MID, r, 0, TAU);
    f.fill();
    // точёные круги на циферблате
    f.strokeStyle = '#ffffff0b';
    f.lineWidth = 1;
    for (let k = r * 0.2; k < r * 0.62; k += 3) {
      f.beginPath();
      f.arc(cx, MID, k, 0, TAU);
      f.stroke();
    }
    f.strokeStyle = '#e9e6da';
    f.lineWidth = big ? 2.5 : 2;
    f.beginPath();
    f.arc(cx, MID, r * 0.95, from, to);
    f.stroke();
    if (red !== undefined) {
      f.strokeStyle = '#e01f2c';
      f.lineWidth = big ? 9 : 5;
      f.beginPath();
      f.arc(cx, MID, r * 0.925, at(Math.min(red, max)), at(red > max / 2 ? max : 0), red <= max / 2);
      f.stroke();
    }
    const count = Math.round(max / minor);
    for (let i = 0; i <= count; i++) {
      const v = i * minor, a = at(v), main = Math.abs(v / major - Math.round(v / major)) < 1e-6, cos = Math.cos(a), sin = Math.sin(a);
      f.strokeStyle = red !== undefined && red > max / 2 && v >= red - 1e-6 ? '#ff4a55' : '#f2f0e8';
      f.lineWidth = main ? (big ? 5 : 3.5) : big ? 2 : 1.6;
      f.beginPath();
      f.moveTo(cx + cos * r * 0.95, MID + sin * r * 0.95);
      f.lineTo(cx + cos * r * (main ? 0.83 : 0.89), MID + sin * r * (main ? 0.83 : 0.89));
      f.stroke();
      if (main && big) numeral(f, v, cx + cos * r * 0.68, MID + sin * r * 0.68, max > 100 ? (max / major > 14 ? 21 : 25) : 32);
    }
    if (big) numeral(f, name, cx, MID + r * 0.36, 17, '#a9a79c');
  }
  const FROM = Math.PI * 0.78, TO = Math.PI * 2.22, SF = Math.PI * 0.9, ST = Math.PI * 2.1;
  function faces(spec) {
    Object.assign(face, { width: WIDE, height: HIGH });
    f.textAlign = 'center';
    f.textBaseline = 'middle';
    f.fillStyle = '#050506';
    f.fillRect(0, 0, WIDE, HIGH);
    const [max, mark] = steps(spec.top), right = effort(spec);
    dial(378, BIG, FROM, TO, max, max > 240 ? 40 : 20, 10, 'km/h', undefined);
    dial(870, BIG, FROM, TO, right.top, right.mark, right.fine, right.unit, spec.engine.electric ? undefined : right.red + 0.2);
    dial(96, SMALL, SF, ST, 1, 0.5, 0.25, '', 0.13);
    dial(1152, SMALL, SF, ST, 1, 0.5, 0.25, '', 0.86);
    // бак и градусник
    f.strokeStyle = f.fillStyle = '#c9c7bb';
    f.lineWidth = 3;
    f.strokeRect(84, 270, 16, 22);
    f.fillRect(88, 274, 8, 7);
    f.beginPath();
    f.moveTo(100, 276);
    f.lineTo(107, 281);
    f.lineTo(107, 291);
    f.stroke();
    f.fillRect(1149.5, 266, 5, 18);
    f.beginPath();
    f.arc(1152, 287, 6, 0, TAU);
    f.fill();
    numeral(f, 'E', 42, 262, 17);
    numeral(f, 'F', 150, 262, 17);
    numeral(f, 'C', 1098, 262, 17);
    numeral(f, 'H', 1206, 262, 17);
  }
  function needle(cx, r, a, wide) {
    const cos = Math.cos(a), sin = Math.sin(a);
    const line = (off, color, w0, w1) => {
      p.fillStyle = color;
      p.beginPath();
      p.moveTo(cx - cos * r * 0.16 - sin * w0, MID - sin * r * 0.16 + cos * w0 + off);
      p.lineTo(cx + cos * r * 0.9 - sin * w1, MID + sin * r * 0.9 + cos * w1 + off);
      p.lineTo(cx + cos * r * 0.9 + sin * w1, MID + sin * r * 0.9 - cos * w1 + off);
      p.lineTo(cx - cos * r * 0.16 + sin * w0, MID - sin * r * 0.16 - cos * w0 + off);
      p.fill();
    };
    line(6, '#00000080', wide, wide * 0.5); // тень
    line(0, '#ff2a1e', wide, wide * 0.45);
    line(0, '#ff9a86', wide * 0.3, wide * 0.12);
    const cap = p.createRadialGradient(cx - r * 0.04, MID - r * 0.05, 1, cx, MID, r * 0.15);
    cap.addColorStop(0, '#5a5d64');
    cap.addColorStop(1, '#101114');
    p.fillStyle = cap;
    p.beginPath();
    p.arc(cx, MID, r * 0.145, 0, TAU);
    p.fill();
  }
  function panel(car, spec, { mask = 0, blink = false, hand = 0, limit = 0, clock = '', scale = 1, tank = 0.8, lit = false } = {}, who = spec.model) {
    const W = Math.round(WIDE * scale), kmh = Math.abs(car.speed) * 3.6, [max] = steps(spec.top), { top, of } = effort(spec);
    if (inside.width !== W) Object.assign(inside, { width: W, height: Math.round(HIGH * scale) });
    const { dials, tall = WIDE / HIGH } = CABINS[spec.cabin], classic = dials === 'amber', look = `${spec.model} ${dials !== 'modern' && lit}`;
    if (drawn !== look) {
      drawn = look;
      if (classic) {
        Object.assign(face, { width: WIDE, height: HIGH });
        amberFaces(f, max, effort(spec), lit);
      } else if (dials === 'modern') faces(spec);
      else {
        Object.assign(face, { width: WIDE, height: HIGH });
        drawFace(f, dials, { top: max, right: effort(spec), lit });
      }
    }
    // стрелки идут по времени, а не по кадрам: на медленном телефоне они не отстают. Пересели — сразу показывают правду
    const beat = performance.now(), gone = Math.min(0.5, (beat - last) / 1000), soft = (sec) => (seat === who && gone < 0.5 ? 1 - Math.exp(-gone / sec) : 1);
    shown += (kmh - shown) * soft(0.07);
    revs += (of(car) - revs) * soft(0.05);
    fuel += (tank - fuel) * soft(0.8);
    seat = who;
    heat = Math.min(0.5, heat + 0.0004);
    const squeeze = WIDE / HIGH / tall; // щиток шире обычного: рисуем уже, и круги остаются круглыми
    if (squeeze < 1) {
      p.setTransform(1, 0, 0, 1, 0, 0);
      p.fillStyle = '#040405';
      p.fillRect(0, 0, inside.width, inside.height);
    }
    p.setTransform(scale * squeeze, 0, 0, scale, (W * (1 - squeeze)) / 2, 0);
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    const at = (v, from, to) => from + Math.max(0, Math.min(1, v)) * (to - from);
    trip += Math.min(0.2, (beat - last) / 1000) * Math.abs(car.speed);
    last = beat;
    if (dials !== 'modern') {
      const v = { speed: shown / max, rpm: revs / top, fuel, heat };
      const say = { lit, left: mask & LEFT && blink, right: mask & RIGHT && blink, gear: gearName(car), limit, over: limit && kmh > limit + 2, trip: (trip / 1000).toFixed(1).padStart(5, '0'), beam: mask & HEAD, brake: hand };
      if (classic) amberPanel(p, face, v, { ...say, draw: { arrow, lamp, parking } });
      else drawLive(p, dials, face, v, { ...say, kmh, clock, rpm: car.rpm }, { arrow, lamp, parking });
      if (fuel < 0.12) pump(p, 624, 440);
      return;
    }
    p.drawImage(face, 0, 0);
    // экран между приборами
    const cx = 624;
    numeral(p, gearName(car), cx, 176, 54);
    numeral(p, Math.round(kmh), cx, 232, 40, limit && kmh > limit + 2 ? '#ff5a62' : '#f2f0e8');
    numeral(p, 'km/h', cx, 262, 15, '#a9a79c');
    if (limit) {
      p.fillStyle = '#fff';
      p.strokeStyle = '#d5202c';
      p.lineWidth = 6;
      p.beginPath();
      p.arc(cx, 312, 23, 0, TAU);
      p.fill();
      p.stroke();
      numeral(p, limit, cx, 314, 24, '#111');
    }
    numeral(p, clock, cx, 366, 22, '#c9c7bb');
    const tell = (on, color, draw, x, y, r = 15) => {
      p.fillStyle = p.strokeStyle = on ? color : '#ffffff12';
      draw(p, x, y, r);
    };
    tell(mask & LEFT && blink, '#3df07f', (q, x, y, r) => arrow(q, x, y, r, -1), 598, 112, 18);
    tell(mask & RIGHT && blink, '#3df07f', (q, x, y, r) => arrow(q, x, y, r, 1), 650, 112, 18);
    tell(mask & HEAD, '#58c4ff', lamp, 378, MID + 116);
    tell(hand, '#ff465a', parking, 870, MID + 116);
    needle(378, BIG, at(shown / max, FROM, TO), 6);
    needle(870, BIG, at(revs / top, FROM, TO), 6);
    needle(96, SMALL, at(fuel, SF, ST), 4);
    needle(1152, SMALL, at(heat, SF, ST), 4);
    if (fuel < 0.12) pump(p, 624, 416);
  }
  const radio = createRadioFace();
  return { hud, panel, inside, radio };
}

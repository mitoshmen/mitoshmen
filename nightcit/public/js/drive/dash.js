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
const WIDE = 1248, HIGH = 468;

export function createDash(canvas) {
  const g = canvas.getContext('2d');
  const inside = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }), p = inside.getContext('2d');
  const face = document.createElement('canvas'), f = face.getContext('2d'); // то, что на циферблатах не меняется
  let shown = 0, seen = '', drawn = '', fuel = 0.78, heat = 0.1, trip = 0, last = 0, revs = 0, seat = null, quick = 0;

  // экранный прибор: тёмный круг, одна белая дуга оборотов, крупная скорость, бак снизу. Красный — только предупреждение
  function hud(car, spec, { mask = 0, blink = false, hand = 0, drift = false, limit = 0, tank = 1, high = false } = {}) {
    const box = canvas.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(box * dpr);
    if (!W) return;
    const kmh = Math.abs(car.speed) * 3.6;
    const tick = performance.now();
    shown += (kmh - shown) * (tick - quick > 400 ? 1 : 1 - Math.exp((quick - tick) / 70));
    quick = tick;
    const { top, red, of } = effort(spec), rpm = Math.min(top, of(car)), lit = Math.round((rpm / top) * 90), litres = Math.round(tank * 40);
    const state = `${W} ${Math.round(shown)} ${lit} ${litres} ${gearName(car)} ${mask} ${blink} ${hand} ${drift} ${limit} ${high} ${spec.redline}`;
    if (state === seen) return; // ничего не изменилось: рисовать нечего
    seen = state;
    if (canvas.width !== W || canvas.height !== W) Object.assign(canvas, { width: W, height: W });
    g.setTransform(W / 200, 0, 0, W / 200, 0, 0); // рисуем в условных 200×200
    g.clearRect(0, 0, 200, 200);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const c = 100, A = Math.PI * 0.8, B = Math.PI * 2.2;
    g.fillStyle = '#121317a8';
    g.beginPath();
    g.arc(c, c, 98, 0, TAU);
    g.fill();
    const arc = (from, to, color, width, r, back = false) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.arc(c, c, r, from, to, back);
      g.stroke();
    };
    const turn = (v) => A + Math.min(1, v / top) * (B - A), hot = red < top ? red : top;
    g.lineCap = 'butt';
    arc(A, turn(hot), '#ffffff2e', 5, 88);
    if (hot < top) arc(turn(hot) + 0.03, B, '#ff51478c', 5, 88);
    if (rpm > 0) arc(A, turn(Math.min(rpm, hot)), '#fff', 5, 88);
    if (rpm > hot) arc(turn(hot) + 0.03, turn(rpm), '#ff5147', 5, 88);
    for (let v = 0; v <= top + 1e-6; v += top > 20 ? top / 8 : 1) { // деления внутрь от дуги
      const a = turn(v), cos = Math.cos(a), sin = Math.sin(a);
      g.strokeStyle = v >= red && red < top ? '#ff5147b0' : '#ffffff70';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(c + cos * 81, c + sin * 81);
      g.lineTo(c + cos * 76, c + sin * 76);
      g.stroke();
    }
    // бак — тонкая дуга внизу
    const low = tank < 0.12, F = Math.PI * 0.69, E = Math.PI * 0.31;
    arc(F, E, '#ffffff2e', 3, 88, true);
    if (tank > 0.01) arc(F, F + (E - F) * Math.min(1, tank), low ? '#ff5147' : '#ffffffb8', 3, 88, true);
    // скорость; выше разрешённой — красным
    const over = limit && kmh > limit + 2;
    g.fillStyle = over ? '#ff6a60' : '#fff';
    g.font = `600 ${shown >= 99.5 ? 60 : 68}px ${FONT}`;
    g.fillText(Math.round(shown), c, 92);
    g.fillStyle = drift ? '#fff' : '#ffffff9c';
    g.font = `500 12px ${FONT}`;
    g.fillText(drift ? 'дрифт' : spec.engine.electric ? 'км/ч · ток' : 'км/ч', c, 128);
    // передача
    g.fillStyle = rpm > red ? '#ff5147' : '#ffffff1f';
    g.beginPath();
    g.roundRect(c - 19, 141, 38, 25, 12.5);
    g.fill();
    g.fillStyle = '#fff';
    g.font = `600 17px ${FONT}`;
    g.fillText(gearName(car), c, 154.5);
    const tell = (on, color, draw, x, y, r = 8.5) => {
      if (!on) return;
      g.fillStyle = g.strokeStyle = color;
      draw(g, x, y, r);
    };
    tell(mask & LEFT && blink, '#4ce07f', (q, x, y, r) => arrow(q, x, y, r, -1), 66, 47);
    tell(mask & RIGHT && blink, '#4ce07f', (q, x, y, r) => arrow(q, x, y, r, 1), 134, 47);
    tell(mask & HEAD, high ? '#6db0ff' : '#ffffffc0', lamp, 62, 143);
    tell(hand, '#ff5147', parking, 138, 143);
  }

  // ---------- щиток в салоне ----------
  function panel(car, spec, { mask = 0, blink = false, hand = 0, limit = 0, clock = '', scale = 1, tank = 0.8, lit = false } = {}, who = spec.model) {
    const W = Math.round(WIDE * scale), kmh = Math.abs(car.speed) * 3.6, [max] = steps(spec.top), { top, of } = effort(spec);
    if (inside.width !== W) Object.assign(inside, { width: W, height: Math.round(HIGH * scale) });
    const { dials } = CABINS[spec.cabin], classic = dials === 'amber', look = `${spec.model} ${lit}`;
    if (drawn !== look) {
      drawn = look;
      if (classic) {
        Object.assign(face, { width: WIDE, height: HIGH });
        amberFaces(f, max, effort(spec), lit);
      } else {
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
    p.setTransform(scale, 0, 0, scale, 0, 0);
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    trip += Math.min(0.2, (beat - last) / 1000) * Math.abs(car.speed);
    last = beat;
    const v = { speed: shown / max, rpm: revs / top, fuel, heat };
    const say = { lit, left: mask & LEFT && blink, right: mask & RIGHT && blink, gear: gearName(car), limit, over: limit && kmh > limit + 2, trip: (trip / 1000).toFixed(1).padStart(5, '0'), beam: mask & HEAD, brake: hand };
    if (classic) amberPanel(p, face, v, { ...say, draw: { arrow, lamp, parking } });
    else drawLive(p, dials, face, v, { ...say, kmh, clock, rpm: car.rpm }, { arrow, lamp, parking });
    if (fuel < 0.12) pump(p, 624, 440);
  }
  const radio = createRadioFace();
  return { hud, panel, inside, radio };
}

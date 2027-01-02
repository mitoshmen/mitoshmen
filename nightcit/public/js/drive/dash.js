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

  // экранный прибор: лента оборотов, которая растёт к красной зоне, под ней скорость и передача, внизу бак. Круга и стрелок нет
  const BARS = 34, OW = 200, OH = 112;
  function hud(car, spec, { mask = 0, blink = false, hand = 0, drift = false, limit = 0, tank = 1, high = false } = {}) {
    const box = canvas.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(box * dpr);
    if (!W) return;
    const kmh = Math.abs(car.speed) * 3.6;
    const tick = performance.now();
    shown += (kmh - shown) * (tick - quick > 400 ? 1 : 1 - Math.exp((quick - tick) / 70));
    quick = tick;
    const { top, red, of } = effort(spec), rpm = Math.min(top, of(car)), lit = Math.round((rpm / top) * BARS), litres = Math.round(tank * 60);
    const state = `${W} ${Math.round(shown)} ${lit} ${litres} ${gearName(car)} ${mask} ${blink} ${hand} ${drift} ${limit} ${high} ${spec.redline}`;
    if (state === seen) return; // ничего не изменилось: рисовать нечего
    seen = state;
    const H = Math.round((W * OH) / OW);
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    g.setTransform(W / OW, 0, 0, W / OW, 0, 0); // рисуем в условных 200×112
    g.clearRect(0, 0, OW, OH);
    // мягкая тень вместо плашки: цифры читаются и на снегу
    g.save();
    g.scale(1, OH / OW);
    const dusk = g.createRadialGradient(OW / 2, OW / 2, 20, OW / 2, OW / 2, 100);
    for (const [k, c] of [[0, '#0b0c0fb8'], [0.6, '#0b0c0f8c'], [1, '#0b0c0f00']]) dusk.addColorStop(k, c);
    g.fillStyle = dusk;
    g.fillRect(0, 0, OW, OW);
    g.restore();
    const from = red < top ? Math.round((red / top) * BARS) : BARS, step = 176 / BARS;
    for (let i = 0; i < BARS; i++) {
      const x = 14 + i * step, tall = 7 + 21 * (i / BARS) ** 1.4, hot = i >= from;
      g.fillStyle = i < lit ? (hot ? '#ff4a3d' : '#fff') : hot ? '#ff4a3d80' : '#ffffff4d';
      g.beginPath();
      g.moveTo(x, 34);
      g.lineTo(x + tall * 0.22, 34 - tall);
      g.lineTo(x + tall * 0.22 + step * 0.58, 34 - tall);
      g.lineTo(x + step * 0.58, 34);
      g.fill();
    }
    // скорость; выше разрешённой — красным
    const over = limit && kmh > limit + 2;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'right';
    g.fillStyle = over ? '#ff6a60' : '#fff';
    g.font = `italic 700 58px ${FONT}`;
    g.fillText(Math.round(shown), 126, 86);
    g.textAlign = 'left';
    g.fillStyle = drift ? '#fff' : '#ffffffb0';
    g.font = `500 12px ${FONT}`;
    g.fillText(drift ? 'дрифт' : 'км/ч', 138, 56);
    g.fillStyle = rpm > red ? '#ff6a60' : '#fff';
    g.font = `italic 700 26px ${FONT}`;
    g.fillText(gearName(car), 137, 85);
    // бак
    g.fillStyle = '#ffffff38';
    g.fillRect(40, 96, 120, 2.6);
    g.fillStyle = tank < 0.12 ? '#ff4a3d' : '#fff';
    g.fillRect(40, 96, 120 * Math.min(1, tank), 2.6);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const tell = (on, color, draw, x, y, r = 7) => {
      if (!on) return;
      g.fillStyle = g.strokeStyle = color;
      draw(g, x, y, r);
    };
    tell(mask & LEFT && blink, '#4ce07f', (q, x, y, r) => arrow(q, x, y, r, -1), 24, 97);
    tell(mask & RIGHT && blink, '#4ce07f', (q, x, y, r) => arrow(q, x, y, r, 1), 176, 97);
    tell(mask & HEAD, high ? '#6db0ff' : '#ffffffd0', lamp, 24, 72);
    tell(hand, '#ff6a60', parking, 24, 52);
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

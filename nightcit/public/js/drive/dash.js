// Приборы. Полукруглый спидометр на экране и пара круглых приборов на щитке в салоне.
const FONT = 'system-ui, sans-serif';
const LEFT = 1, RIGHT = 2, HEAD = 4;
const steps = (top) => (top > 280 ? [340, 40] : top > 200 ? [260, 40] : [220, 20]);
const gearName = (car) => (car.gear < 0 ? 'R' : Math.abs(car.speed) < 0.1 && !car.stopped ? 'P' : `D${car.gear}`);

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
function parking(g, x, y, r) {
  g.lineWidth = r * 0.2;
  g.beginPath();
  g.arc(x, y, r * 0.66, 0, 7);
  g.stroke();
  g.font = `bold ${r * 0.95}px ${FONT}`;
  g.fillText('!', x, y + r * 0.06);
}

export function createDash(canvas) {
  const g = canvas.getContext('2d');
  const inside = Object.assign(document.createElement('canvas'), { width: 560, height: 240 }), p = inside.getContext('2d');
  let shown = 0;

  // экранный прибор: снаружи скорость, внутри обороты
  function hud(car, spec, { mask = 0, blink = false, hand = 0, drift = false } = {}) {
    const box = canvas.clientWidth, dpr = Math.min(3, devicePixelRatio || 1), W = Math.round(box * dpr), H = Math.round(box * 0.62 * dpr);
    if (!W) return;
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    const kmh = Math.abs(car.speed) * 3.6, [max, mark] = steps(spec.top);
    shown += (kmh - shown) * 0.35;
    g.setTransform(W / 200, 0, 0, W / 200, 0, 0); // рисуем в условных 200×124
    g.clearRect(0, 0, 200, 124);
    const cx = 100, cy = 98, R = 92, A = Math.PI * 0.94, B = Math.PI * 2.06;
    const at = (v, top = max) => A + (Math.min(v, top) / top) * (B - A);
    g.lineCap = 'butt';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // стекло прибора
    g.beginPath();
    g.arc(cx, cy, R + 5, A - 0.05, B + 0.05);
    g.lineTo(cx + 62, cy + 25);
    g.lineTo(cx - 62, cy + 25);
    g.closePath();
    const glass = g.createRadialGradient(cx, cy, 20, cx, cy, R + 6);
    glass.addColorStop(0, '#0a0e18e0');
    glass.addColorStop(0.82, '#0d121ee0');
    glass.addColorStop(1, '#1b2436d0');
    g.fillStyle = glass;
    g.fill();
    // пройденная дуга
    g.lineWidth = 5;
    g.strokeStyle = '#ffffff1f';
    g.beginPath();
    g.arc(cx, cy, R, A, B);
    g.stroke();
    if (shown > 0.6) {
      g.strokeStyle = '#ffb347';
      g.beginPath();
      g.arc(cx, cy, R, A, at(shown));
      g.stroke();
    }
    // деления и цифры
    for (let v = 0; v <= max; v += mark / 2) {
      const a = at(v), big = v % mark === 0;
      g.strokeStyle = big ? '#ffffff' : '#ffffff70';
      g.lineWidth = big ? 1.7 : 1;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5));
      g.lineTo(cx + Math.cos(a) * (R - (big ? 12 : 9)), cy + Math.sin(a) * (R - (big ? 12 : 9)));
      g.stroke();
      if (big) {
        g.fillStyle = v <= shown + 1 ? '#fff' : '#b9c3d6';
        g.font = `600 9px ${FONT}`;
        g.fillText(v, cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20));
      }
    }
    // обороты: тонкая дуга, конец красный
    const top = Math.ceil(spec.redline / 1000) + 0.5, T = 56, red = spec.redline / 1000 - 0.7, rpm = car.rpm / 1000;
    g.lineWidth = 4;
    g.strokeStyle = '#ffffff1c';
    g.beginPath();
    g.arc(cx, cy, T, A, at(red, top));
    g.stroke();
    g.strokeStyle = '#ff465a66';
    g.beginPath();
    g.arc(cx, cy, T, at(red, top) + 0.02, B);
    g.stroke();
    g.strokeStyle = rpm > red ? '#ff465a' : '#74d6ff';
    g.beginPath();
    g.arc(cx, cy, T, A, at(rpm, top));
    g.stroke();
    // стрелка скорости
    const a = at(shown);
    g.fillStyle = '#ff5a36';
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (R + 1), cy + Math.sin(a) * (R + 1));
    g.lineTo(cx + Math.cos(a + 0.045) * 62, cy + Math.sin(a + 0.045) * 62);
    g.lineTo(cx + Math.cos(a - 0.045) * 62, cy + Math.sin(a - 0.045) * 62);
    g.closePath();
    g.fill();
    // цифры
    g.fillStyle = '#fff';
    g.font = `700 35px ${FONT}`;
    g.fillText(Math.round(kmh), cx, cy - 17);
    g.fillStyle = '#b9c3d6';
    g.font = `600 8.5px ${FONT}`;
    g.fillText('км/ч', cx, cy + 4);
    g.fillStyle = '#74d6ff';
    g.font = `700 13px ${FONT}`;
    g.fillText(gearName(car), cx, cy + 17);
    // контрольные лампы
    const tell = (on, color, draw, x) => {
      g.fillStyle = g.strokeStyle = on ? color : '#ffffff26';
      draw(g, x, cy + 16, 7);
    };
    tell(mask & LEFT && blink, '#3df07f', (c, x, y, r) => arrow(c, x, y, r, -1), cx - 50);
    tell(mask & HEAD, '#58c4ff', lamp, cx - 27);
    tell(hand, '#ff465a', parking, cx + 27);
    tell(mask & RIGHT && blink, '#3df07f', (c, x, y, r) => arrow(c, x, y, r, 1), cx + 50);
    if (drift) {
      g.fillStyle = '#ff8ad0';
      g.font = `700 7px ${FONT}`;
      g.fillText('ДРИФТ', cx, cy - 42);
    }
  }

  // щиток в салоне: два прибора и цифры между ними
  function panel(car, spec, { mask = 0, blink = false, hand = 0 } = {}) {
    const dial = (cx, value, max, mark, label, red) => {
      const cy = 118, r = 100, from = Math.PI * 0.75, sweep = Math.PI * 1.5, at = (v) => from + (Math.min(v, max) / max) * sweep;
      p.fillStyle = '#080b14';
      p.beginPath();
      p.arc(cx, cy, r + 10, 0, 7);
      p.fill();
      p.strokeStyle = '#8fa2c8';
      p.lineWidth = 3;
      p.stroke();
      if (red) {
        p.strokeStyle = '#ff465a';
        p.lineWidth = 8;
        p.beginPath();
        p.arc(cx, cy, r - 5, at(red), at(max));
        p.stroke();
      }
      p.font = `600 16px ${FONT}`;
      for (let v = 0; v <= max; v += mark / 2) {
        const a = at(v), big = v % mark === 0, len = big ? 15 : 8;
        p.strokeStyle = '#fff';
        p.lineWidth = big ? 3 : 1.4;
        p.beginPath();
        p.moveTo(cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len));
        p.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        p.stroke();
        p.fillStyle = '#fff';
        if (big) p.fillText(v, cx + Math.cos(a) * (r - 32), cy + Math.sin(a) * (r - 32));
      }
      const a = at(value);
      p.strokeStyle = '#ff5a36';
      p.lineWidth = 5;
      p.lineCap = 'round';
      p.beginPath();
      p.moveTo(cx - Math.cos(a) * 16, cy - Math.sin(a) * 16);
      p.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
      p.stroke();
      p.fillStyle = '#22263c';
      p.beginPath();
      p.arc(cx, cy, 12, 0, 7);
      p.fill();
      p.fillStyle = '#9fb0d8';
      p.font = `14px ${FONT}`;
      p.fillText(label, cx, cy + 78);
    };
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.clearRect(0, 0, 560, 240);
    const kmh = Math.abs(car.speed) * 3.6, [max, mark] = steps(spec.top);
    dial(114, kmh, max, 40, 'км/ч', 0);
    dial(446, car.rpm / 1000, Math.ceil(spec.redline / 1000), 1, 'x1000 об/мин', spec.redline / 1000 - 0.7);
    p.fillStyle = '#080b14';
    p.beginPath();
    p.roundRect(229, 40, 102, 160, 14);
    p.fill();
    p.fillStyle = '#74d6ff';
    p.font = `700 38px ${FONT}`;
    p.fillText(gearName(car), 280, 78);
    p.fillStyle = '#fff';
    p.fillText(Math.round(kmh), 280, 128);
    const tell = (on, color, draw, x) => {
      p.fillStyle = p.strokeStyle = on ? color : '#ffffff26';
      draw(p, x, 174, 11);
    };
    tell(mask & LEFT && blink, '#3df07f', (c, x, y, r) => arrow(c, x, y, r, -1), 246);
    if (hand) tell(true, '#ff465a', parking, 280);
    else tell(mask & HEAD, '#58c4ff', lamp, 280);
    tell(mask & RIGHT && blink, '#3df07f', (c, x, y, r) => arrow(c, x, y, r, 1), 314);
  }
  return { hud, panel, inside };
}

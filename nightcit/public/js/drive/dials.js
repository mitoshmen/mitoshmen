// Рисунки щитков: у каждой машины свой. Здесь только то, что нарисовано на приборе; кольца, козырёк и руль — в модели салона.
// Щиток — 1248×468 точек. dials: что показывает, где стоит, радиус, откуда и докуда ходит стрелка (доли полного круга, 0,75 — вверх)
const TAU = Math.PI * 2, W = 1248, H = 468, FONT = '"Helvetica Neue", Arial, sans-serif', SLIM = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
const dial = (what, x, y, r, from = 0.39, to = 1.11, more) => ({ what, x, y, r, from, to, ...more });
const small = (what, x, y, r) => dial(what, x, y, r, 0.56, 0.94);

export const LOOKS = {
  // спортивные и большие: чёрный с серебром, красные стрелки, между приборами экран. Кольца — в самой модели салона
  modern: { base: '#050506', well: ['#1b1d22', '#08090b'], ink: '#f4f2ea', glow: '#8fa6c8', needle: '#ff2f22', rings: false, dials: [dial('speed', 378, 234, 198), dial('rpm', 870, 234, 198), small('fuel', 96, 234, 93), small('heat', 1152, 234, 93)], screen: [572, 104, 104, 268, '#eef2f8', '#0a0c11'], tells: [598, 650, 82] },
  // девяностые: чёрные плоские шкалы, оранжевые стрелки, механический счётчик; ночью жёлто-зелёный свет сзади
  nineties: { base: '#0c0d0e', well: ['#17181a', '#101113'], ink: '#eceadf', night: '#c9f08a', needle: '#ff6a1a', font: SLIM, dials: [dial('rpm', 400, 244, 180), dial('speed', 832, 244, 196), small('fuel', 132, 180, 84), small('heat', 132, 350, 84)], trip: [832, 318], gear: [1130, 330, 60], tells: [1090, 1172, 130] },
  // светящиеся шкалы: чёрный щиток, белые цифры горят сами, стрелки белые с красным
  optitron: { base: '#020203', ink: '#ffffff', glow: '#bcd8ff', needle: '#ffffff', tip: '#ff3b2e', ring: '#9db9e6', dials: [dial('rpm', 380, 240, 186), dial('speed', 868, 240, 186), small('fuel', 104, 270, 88), small('heat', 1144, 270, 88)], trip: [868, 312], gear: [624, 262, 64], tells: [588, 660, 96] },
  // новые седаны: два прибора в голубых кольцах, между ними цветной экран
  touring: { base: '#050608', well: ['#12161c', '#07090c'], ink: '#f4f6fa', glow: '#4fa3ff', needle: '#f8fbff', ring: '#5aa9ff', wide: 5, dials: [dial('rpm', 330, 240, 190), dial('speed', 918, 240, 190), small('heat', 330, 330, 66), small('fuel', 918, 330, 66)], screen: [532, 86, 184, 316], tells: [560, 688, 58] },
  // немцы: тонкие цифры, красные стрелки, между приборами красный дисплей
  german: { base: '#08080a', well: ['#1a1b1e', '#0c0d0f'], ink: '#f3f3f0', night: '#ff5a44', needle: '#ff2a1e', ring: '#8f949c', wide: 3, dials: [dial('rpm', 372, 240, 192), dial('speed', 876, 240, 192), small('heat', 110, 300, 82), small('fuel', 1138, 300, 82)], screen: [556, 150, 136, 196, '#ff3b28'], tells: [588, 660, 104] },
  // бюджетные новые: круглый тахометр и рядом голубой экран с цифрами скорости
  digits: { base: '#060709', well: ['#15171b', '#090a0c'], ink: '#eef3f8', glow: '#3f8fd8', needle: '#ff4a32', ring: '#b9c0c9', wide: 6, dials: [dial('rpm', 380, 238, 190)], lcd: [610, 74, 500, 320], tells: [140, 1186, 238] },
  // экран с дугами
  arcs: { base: '#030406', ink: '#eef3fa', glow: '#4aa0ff', needle: '#ffffff', arcs: true, dials: [], tells: [430, 818, 92] },
  // три круга: посередине скорость с экраном в центре, справа обороты
  three: { base: '#040405', well: ['#17181b', '#0a0b0d'], ink: '#f5f5f2', needle: '#ff4f2a', ring: '#cfd4da', wide: 6, dials: [dial('speed', 624, 244, 214, 0.36, 1.14, { open: 0.5 }), dial('rpm', 1046, 262, 162), small('heat', 202, 196, 92), small('fuel', 202, 350, 92)], middle: true, tells: [374, 874, 78] },
  // «семёрка»: прямоугольный щиток, белые шкалы на сером, маленькие приборы столбиком
  soviet: { base: '#17191a', well: ['#1d1f20', '#17191a'], ink: '#e9ebe4', night: '#9fe08c', needle: '#ff3a24', font: SLIM, frame: '#30353a', dials: [dial('speed', 300, 238, 190, 0.37, 1.13), dial('rpm', 716, 238, 168), small('fuel', 1010, 150, 82), small('heat', 1010, 336, 82), small('volt', 1166, 150, 66)], trip: [300, 318], gear: [1166, 340, 50], tells: [476, 548, 96] },
};
export const LOOKING = Object.keys(LOOKS);

function put(g, s, x, y, size, color, font = FONT, weight = 500) {
  g.fillStyle = color;
  g.font = `${weight} ${size}px ${font}`;
  g.fillText(s, x, y);
}
const angle = (d, k) => (d.from + Math.max(0, Math.min(1, k)) * (d.to - d.from)) * TAU;

// то, что на ходу не меняется. top — конец шкалы скорости, right — шкала оборотов (effort из dash.js)
export function drawFace(g, name, { top, right, lit }) {
  const L = LOOKS[name], ink = lit && L.night ? L.night : L.ink, font = L.font ?? FONT;
  Object.assign(g, { textAlign: 'center', textBaseline: 'middle', shadowBlur: 0, lineCap: 'butt' });
  g.fillStyle = L.base;
  g.fillRect(0, 0, W, H);
  if (L.frame) {
    g.strokeStyle = L.frame;
    g.lineWidth = 3;
    for (const [x, w] of [[92, 416], [528, 378], [922, 312]]) g.strokeRect(x, 24, w, H - 48);
  }
  for (const d of L.dials) {
    const big = d.r > 120;
    if (L.well) {
      const well = g.createRadialGradient(d.x, d.y - d.r * 0.2, d.r * 0.1, d.x, d.y, d.r);
      well.addColorStop(0, L.well[0]);
      well.addColorStop(1, L.well[1]);
      g.fillStyle = well;
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, TAU);
      g.fill();
    }
    if (big) { // точёный диск под цифрами и тень от кольца: шкала лежит в глубине
      g.lineWidth = 1;
      for (let r = d.r * 0.16; r < d.r * 0.5; r += 3) {
        g.strokeStyle = (r * 7) % 2 < 1 ? '#ffffff12' : '#00000040';
        g.beginPath();
        g.arc(d.x, d.y, r, 0, TAU);
        g.stroke();
      }
      const deep = g.createRadialGradient(d.x, d.y + d.r * 0.07, d.r * 0.78, d.x, d.y, d.r);
      deep.addColorStop(0, '#00000000');
      deep.addColorStop(1, '#000000b8');
      g.fillStyle = deep;
      g.beginPath();
      g.arc(d.x, d.y, d.r, 0, TAU);
      g.fill();
      if (L.glow) { // свет из-под края
        const halo = g.createRadialGradient(d.x, d.y, d.r * 0.72, d.x, d.y, d.r * 0.99);
        halo.addColorStop(0, `${L.glow}00`);
        halo.addColorStop(1, `${L.glow}5c`);
        g.fillStyle = halo;
        g.fill();
      }
    }
    if (L.ring && big) {
      g.strokeStyle = L.ring;
      g.lineWidth = L.wide ?? 2;
      if (L.glow) Object.assign(g, { shadowColor: L.glow, shadowBlur: 16 });
      g.beginPath();
      g.arc(d.x, d.y, d.r - 3, 0, TAU);
      g.stroke();
      g.shadowBlur = 0;
    }
    if (L.glow) Object.assign(g, { shadowColor: L.glow, shadowBlur: 9 });
    const line = (k, a, b, wide, color) => {
      const c = Math.cos(angle(d, k)), s = Math.sin(angle(d, k));
      Object.assign(g, { strokeStyle: color, lineWidth: wide });
      g.beginPath();
      g.moveTo(d.x + c * d.r * a, d.y + s * d.r * a);
      g.lineTo(d.x + c * d.r * b, d.y + s * d.r * b);
      g.stroke();
    };
    if (big) {
      const speed = d.what === 'speed', max = speed ? top : right.top, major = speed ? (max > 240 ? 40 : 20) : right.mark, minor = speed ? 10 : right.half / 2, red = speed ? Infinity : right.red, far = d.open ? 0.66 : 0.6;
      for (let i = 0; i <= Math.round(max / minor); i++) {
        const v = i * minor, main = Math.abs(v / major - Math.round(v / major)) < 1e-6;
        line(v / max, main ? 0.77 : 0.85, 0.94, main ? 8 : 3, v >= red ? '#ff3b34' : ink);
        if (main) put(g, v, d.x + Math.cos(angle(d, v / max)) * d.r * far, d.y + Math.sin(angle(d, v / max)) * d.r * far, (speed ? (major > 20 ? 34 : max > 200 ? 23 : 29) : 44) * (d.r / 190), v >= red ? '#ff5a50' : ink, font, 700);
      }
      if (red < max) {
        Object.assign(g, { strokeStyle: '#ff2a22', lineWidth: 11 });
        g.beginPath();
        g.arc(d.x, d.y, d.r * 0.9, angle(d, red / max), angle(d, 1));
        g.stroke();
      }
      if (!d.open) put(g, speed ? 'km/h' : right.unit.replace('1/min × 1000', '×1000 r/min'), d.x, d.y - d.r * 0.3, 15, ink, font, 500);
    } else {
      for (const k of [0, 0.25, 0.5, 0.75, 1]) line(k, k % 0.5 ? 0.76 : 0.68, 0.9, k % 0.5 ? 2.5 : 5, (d.what === 'fuel' ? k === 0 : k === 1) ? '#ff3b34' : ink);
      const [a, b] = { fuel: ['E', 'F'], heat: ['C', 'H'], volt: ['8', '16'] }[d.what];
      put(g, a, d.x - d.r * 0.5, d.y + d.r * 0.16, d.r * 0.27, ink, font);
      put(g, b, d.x + d.r * 0.5, d.y + d.r * 0.16, d.r * 0.27, ink, font);
      icon(g, d.what, d.x, d.y + d.r * 0.5, d.r / 88, ink);
    }
    g.shadowBlur = 0;
  }
}
function icon(g, what, x, y, k, color) {
  Object.assign(g, { fillStyle: color, strokeStyle: color, lineWidth: 3 * k });
  if (what === 'fuel') {
    g.strokeRect(x - 9 * k, y - 10 * k, 14 * k, 20 * k);
    g.fillRect(x + 8 * k, y - 4 * k, 3 * k, 14 * k);
  } else if (what === 'heat') {
    g.fillRect(x - 2.5 * k, y - 11 * k, 5 * k, 16 * k);
    g.beginPath();
    g.arc(x, y + 8 * k, 6 * k, 0, TAU);
    g.fill();
  } else {
    g.strokeRect(x - 11 * k, y - 6 * k, 22 * k, 14 * k);
    g.fillRect(x - 8 * k, y - 10 * k, 4 * k, 4 * k);
    g.fillRect(x + 4 * k, y - 10 * k, 4 * k, 4 * k);
  }
}
function needle(g, L, d, k) {
  const a = angle(d, k), c = Math.cos(a), s = Math.sin(a), big = d.r > 120, w = big ? 7.5 : 4, from = d.open ?? -0.18;
  const blade = (r0, r1, color, k = 1, off = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(d.x + c * d.r * r0 - s * w * k, d.y + s * d.r * r0 + c * w * k + off);
    g.lineTo(d.x + c * d.r * r1 - s * w * 0.34 * k, d.y + s * d.r * r1 + c * w * 0.34 * k + off);
    g.lineTo(d.x + c * d.r * r1 + s * w * 0.34 * k, d.y + s * d.r * r1 - c * w * 0.34 * k + off);
    g.lineTo(d.x + c * d.r * r0 + s * w * k, d.y + s * d.r * r0 - c * w * k + off);
    g.fill();
  };
  blade(from, 0.88, '#00000070', 1.1, big ? 9 : 4); // тень на циферблате
  Object.assign(g, { shadowColor: L.tip ?? L.needle, shadowBlur: L.glow ? 14 : 5 });
  blade(from, 0.9, L.needle);
  if (L.tip) blade(0.58, 0.9, L.tip);
  g.shadowBlur = 0;
  blade(0.16, 0.86, '#ffffff66', 0.24); // блик по ребру
  if (d.open) return;
  const R = d.r * (big ? 0.15 : 0.17), cap = g.createLinearGradient(d.x, d.y - R, d.x, d.y + R);
  cap.addColorStop(0, '#8b9098');
  cap.addColorStop(0.45, '#2c2f35');
  cap.addColorStop(1, '#0a0b0d');
  g.fillStyle = cap;
  g.beginPath();
  g.arc(d.x, d.y, R, 0, TAU);
  g.fill();
  const top = g.createRadialGradient(d.x - R * 0.2, d.y - R * 0.3, R * 0.1, d.x, d.y, R * 0.8);
  top.addColorStop(0, '#4a4d54');
  top.addColorStop(1, '#131417');
  g.fillStyle = top;
  g.beginPath();
  g.arc(d.x, d.y, R * 0.76, 0, TAU);
  g.fill();
}
const plate = (g, x, y, w, h, r, color) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
function limitSign(g, limit, x, y, r) {
  Object.assign(g, { fillStyle: '#fff', strokeStyle: '#d5202c', lineWidth: r * 0.26 });
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.stroke();
  put(g, limit, x, y + 1, r * 1.05, '#111', FONT, 700);
}

// v: speed, rpm, fuel, heat — доли шкалы; s: kmh, gear, limit, over, trip, clock, left, right, beam, brake; draw — рисунки ламп из dash.js
export function drawLive(g, name, face, v, s, draw) {
  const L = LOOKS[name], ink = s.lit && L.night ? L.night : L.ink, font = L.font ?? FONT, loud = s.over ? '#ff5148' : ink;
  g.drawImage(face, 0, 0);
  if (L.trip) {
    plate(g, L.trip[0] - 62, L.trip[1] - 18, 124, 36, 4, '#000');
    put(g, s.trip, L.trip[0], L.trip[1] + 1, 28, ink, font, 600);
  }
  if (L.gear) {
    put(g, s.gear, L.gear[0], L.gear[1], L.gear[2], ink, font, 700);
    if (s.limit) limitSign(g, s.limit, L.gear[0], L.gear[1] + 74, 24);
  }
  if (L.screen) {
    const [x, y, w, h, tone, back] = L.screen, c = x + w / 2, hue = tone ?? ink;
    plate(g, x, y, w, h, 14, back ?? (tone ? '#120303' : '#0a1626'));
    put(g, s.gear, c, y + h * 0.2, h * 0.2, hue, FONT, 700);
    put(g, Math.round(s.kmh), c, y + h * 0.48, h * 0.21, s.over ? '#ff5148' : hue, FONT, 600);
    put(g, 'km/h', c, y + h * 0.61, 15, hue);
    if (s.limit) limitSign(g, s.limit, c, y + h * 0.78, h > 240 ? 24 : 17);
    put(g, s.clock, c, y + h * 0.94, 18, hue);
  }
  if (L.lcd) {
    const [x, y, w, h] = L.lcd, back = g.createLinearGradient(x, y, x, y + h);
    back.addColorStop(0, '#0d2f52');
    back.addColorStop(1, '#061729');
    plate(g, x, y, w, h, 26, back);
    g.textAlign = 'right';
    put(g, Math.round(s.kmh), x + w * 0.62, y + h * 0.42, 176, s.over ? '#ff6a60' : '#e9f6ff', SLIM, 600);
    g.textAlign = 'center';
    put(g, 'km/h', x + w * 0.76, y + h * 0.56, 30, '#9fd0ff');
    put(g, s.gear, x + w * 0.76, y + h * 0.27, 64, '#e9f6ff', SLIM, 700);
    put(g, `${s.trip} km`, x + w * 0.22, y + h * 0.86, 26, '#9fd0ff');
    put(g, s.clock, x + w * 0.5, y + h * 0.86, 26, '#9fd0ff');
    for (let i = 0; i < 8; i++) plate(g, x + w * 0.66 + i * 18, y + h * 0.81, 12, 26, 2, v.fuel * 8 > i ? (v.fuel < 0.14 ? '#ff6a60' : '#e9f6ff') : '#1d4468');
    if (s.limit) limitSign(g, s.limit, x + w * 0.93, y + h * 0.27, 24);
  }
  if (L.arcs) {
    const arc = (x, r, a, b, wide, color, glow = 0) => {
      Object.assign(g, { strokeStyle: color, lineWidth: wide, shadowColor: L.glow, shadowBlur: glow });
      g.beginPath();
      g.arc(x, 236, r, a * TAU, b * TAU);
      g.stroke();
      g.shadowBlur = 0;
    };
    arc(624, 200, 0.39, 1.11, 6, '#24476d');
    arc(624, 200, 0.39, 0.39 + 0.72 * Math.min(1, v.speed) + 0.001, 14, s.over ? '#ff5148' : '#4aa0ff', 20);
    put(g, Math.round(s.kmh), 624, 214, 132, loud, FONT, 600);
    put(g, 'km/h', 624, 298, 24, '#9db4cf');
    put(g, s.gear, 624, 362, 54, ink, FONT, 700);
    if (s.limit) limitSign(g, s.limit, 624, 98, 26);
    arc(300, 168, 0.3, 0.74, 5, '#24476d');
    arc(300, 168, 0.3, 0.3 + 0.44 * Math.min(1, v.rpm) + 0.001, 18, v.rpm > 0.86 ? '#ff5148' : '#eef3fa', 14);
    put(g, 'r/min', 300, 200, 22, '#9db4cf');
    put(g, Math.round(s.rpm / 100) * 100, 300, 246, 54, ink, FONT, 600);
    for (const [k, w, what] of [[0.06, v.fuel, 'fuel'], [-0.16, v.heat, 'heat']]) {
      arc(948, 168, k - 0.08, k + 0.1, 5, '#24476d');
      arc(948, 168, k + 0.1 - 0.18 * w, k + 0.1, 16, what === 'fuel' && w < 0.14 ? '#ff5148' : '#eef3fa', 10);
      icon(g, what, 948 + Math.cos((k + 0.01) * TAU) * 118, 236 + Math.sin((k + 0.01) * TAU) * 118, 1.1, '#9db4cf');
    }
    put(g, s.clock, 930, 250, 34, '#9db4cf');
  }
  for (const d of L.dials) needle(g, L, d, d.what === 'volt' ? 0.62 : v[d.what]);
  if (L.middle) {
    const { x, y, r } = L.dials[0];
    plate(g, x - r * 0.36, y - r * 0.38, r * 0.72, r * 0.92, 16, '#08090b');
    put(g, Math.round(s.kmh), x, y - 36, 58, loud, FONT, 600);
    put(g, 'km/h', x, y + 2, 17, '#a9adb3');
    put(g, s.gear, x, y + 40, 44, ink, FONT, 700);
    if (s.limit) limitSign(g, s.limit, x, y + 88, 20);
  }
  const [a, b, y] = L.tells;
  for (const [on, x, side] of [[s.left, a, -1], [s.right, b, 1]]) {
    g.fillStyle = on ? '#3df07f' : '#ffffff14';
    if (on) Object.assign(g, { shadowColor: '#1fff72', shadowBlur: 18 });
    draw.arrow(g, x, y, 20, side);
    g.shadowBlur = 0;
  }
  if (s.beam) {
    g.fillStyle = g.strokeStyle = '#4fa8ff';
    draw.lamp(g, (a + b) / 2 - (b - a > 200 ? 90 : 0), y + (b - a > 200 ? 0 : 52), 15);
  }
  if (s.brake) {
    g.fillStyle = g.strokeStyle = '#ff465a';
    draw.parking(g, (a + b) / 2 + (b - a > 200 ? 90 : 0), y + (b - a > 200 ? 0 : 94), 15);
  }
}

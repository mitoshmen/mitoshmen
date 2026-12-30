// Экраны в залах: рисует сама игра. Числа на бирже и очередь придуманы, к настоящим счетам и курсам отношения не имеют.
import * as THREE from 'three';

const pad = (n) => String(n).padStart(2, '0');
const SIZE = { ticker: [1024, 52], chart: [384, 448], board: [384, 448], queue: [512, 180], qr: [128, 128], ad: [512, 288], atm: [192, 160], work: [256, 160], run: [192, 128], view: [512, 256] };
const LIST = [['ALM', 214.6], ['AST', 87.32], ['SHY', 41.05], ['TNB', 1520.4], ['KZT', 12.88], ['TAU', 330.1], ['QAZ', 65.7], ['NUR', 98.45]];
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export function createScreens(hall) {
  const made = new Map(), red = hall === 'kaspi', main = red ? '#e4312b' : hall === 'gym' ? '#ee681c' : '#2fae4e';
  const font = (px, w = 700) => `${w} ${px}px system-ui, sans-serif`;
  const draw = {
    work(c, w, h) {
      c.fillStyle = '#f5f6f8'; c.fillRect(0, 0, w, h);
      c.fillStyle = main; c.fillRect(0, 0, w, 26);
      c.fillStyle = '#d6dae0'; for (let i = 0; i < 5; i++) c.fillRect(16, 42 + i * 21, 90 + rnd(i) * 110, 9);
      c.fillStyle = main; c.fillRect(170, 126, 70, 20);
    },
    atm(c, w, h) {
      c.fillStyle = red ? '#fff' : '#12241a'; c.fillRect(0, 0, w, h);
      c.fillStyle = main; c.fillRect(0, 0, w, 34);
      c.fillStyle = '#fff'; c.font = font(17); c.textAlign = 'center'; c.fillText('Қош келдіңіз', w / 2, 23);
      ['Ақша алу', 'Толтыру', 'Аударым', 'Баланс'].forEach((s, i) => {
        const x = 8 + (i % 2) * 92, y = 46 + (i >> 1) * 54;
        c.fillStyle = red ? '#f0f1f4' : '#1f3b2a'; c.beginPath(); c.roundRect(x, y, 84, 44, 8); c.fill();
        c.fillStyle = red ? '#2b2d33' : '#dff5e4'; c.font = font(14, 600); c.fillText(s, x + 42, y + 27);
      });
    },
    queue(c, w, h, t) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
      c.fillStyle = main; c.fillRect(0, 0, w, 40);
      c.fillStyle = '#fff'; c.font = font(24); c.textAlign = 'left'; c.fillText('Талон', 24, 29); c.fillText('Терезе', 300, 29);
      const n = 40 + Math.floor(t / 14);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i ? '#4a4d55' : main; c.font = font(i ? 30 : 34); c.fillText(`А ${n - i}`, 24, 78 + i * 42); c.fillText(String(1 + ((n - i) % 5)), 330, 78 + i * 42);
      }
    },
    qr(c, w) { // узор, а не настоящий код
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, w);
      c.fillStyle = '#1b1c20';
      for (let i = 0; i < 21; i++) for (let j = 0; j < 21; j++) if (rnd(i * 31 + j * 7) > 0.52) c.fillRect(11 + i * 5, 11 + j * 5, 5, 5);
      for (const [x, y] of [[11, 11], [81, 11], [11, 81]]) { c.fillStyle = '#1b1c20'; c.fillRect(x, y, 35, 35); c.fillStyle = '#fff'; c.fillRect(x + 5, y + 5, 25, 25); c.fillStyle = main; c.fillRect(x + 10, y + 10, 15, 15); }
    },
    ad(c, w, h, t) {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, main); g.addColorStop(1, red ? '#8e1420' : hall === 'gym' ? '#5a1f08' : '#0c3a24'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.09)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(w * 0.86, h * 0.5, 40 + i * 34, 0, 7); c.fill(); }
      const all = { kaspi: [['Төлем', 'телефонмен бір сәтте'], ['Аударым', 'досыңызға тегін'], ['Депозит', 'ақшаңыз жұмыс істесін']], freedom: [['Инвестиция', 'алғашқы қадамды жасаңыз'], ['Карта', 'қала бойынша төлеңіз'], ['Биржа', 'бағаны осы жерден көріңіз']], gym: [['10 повторов', '3 подхода, минута отдыха'], ['Разминка', '5 минут на дорожке'], ['Вода', 'пейте между подходами']] }[hall] ?? [['NightCit', '']];
      const [a, b] = all[Math.floor(t / 7) % all.length];
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = font(58, 800); c.fillText(a, 36, 140); c.font = font(26, 500); c.fillText(b, 38, 188);
    },
    ticker(c, w, h, t) {
      c.fillStyle = '#07140c'; c.fillRect(0, 0, w, h);
      c.font = font(30); c.textAlign = 'left';
      LIST.forEach(([n, p], i) => {
        const x = ((i * 256 - t * 46) % 2048 + 2048) % 2048 - 256, d = Math.sin(t / 9 + i * 2.1) * 2.4;
        c.fillStyle = '#e9fff0'; c.fillText(n, x, 37); c.fillStyle = d > 0 ? '#5cf07c' : '#ff6b5e'; c.fillText(`${(p * (1 + d / 100)).toFixed(2)}`, x + 78, 37);
      });
    },
    chart(c, w, h, t) {
      c.fillStyle = '#0a1a11'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#1c3a28'; for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(0, i * 56); c.lineTo(w, i * 56); c.stroke(); }
      c.fillStyle = '#e9fff0'; c.font = font(28); c.textAlign = 'left'; c.fillText('ALM', 18, 38);
      const n = Math.floor(t / 3), at = (k) => 230 - Math.sin(k / 5) * 66 - Math.sin(k / 2.3) * 28 - rnd(k) * 34;
      for (let i = 0; i < 22; i++) {
        const a = at(n + i), b = at(n + i + 1), x = 14 + i * 16.4;
        c.fillStyle = c.strokeStyle = b < a ? '#4fe070' : '#ff5a4c';
        c.fillRect(x, Math.min(a, b), 10, Math.max(3, Math.abs(a - b))); c.fillRect(x + 4.2, Math.min(a, b) - 12, 1.8, Math.abs(a - b) + 24);
        c.fillRect(x, h - 14 - rnd(n + i) * 60, 10, rnd(n + i) * 60);
      }
    },
    board(c, w, h, t) {
      c.fillStyle = '#0a1a11'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#9fc7ac'; c.font = font(22, 600); c.textAlign = 'left'; c.fillText('Бағалы қағаз', 18, 36);
      LIST.forEach(([n, p], i) => {
        const d = Math.sin(t / 9 + i * 2.1) * 2.4, y = 82 + i * 46;
        c.font = font(27); c.textAlign = 'left'; c.fillStyle = '#e9fff0'; c.fillText(n, 18, y); c.textAlign = 'right'; c.fillText((p * (1 + d / 100)).toFixed(2), 236, y);
        c.fillStyle = d > 0 ? '#5cf07c' : '#ff6b5e'; c.fillText(`${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}%`, w - 16, y);
      });
    },
    run(c, w, h, t) {
      c.fillStyle = '#081018'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#7ad4ff'; c.font = font(40); c.textAlign = 'center'; c.fillText(`${pad(Math.floor(t / 60) % 60)}:${pad(Math.floor(t) % 60)}`, w / 2, 56);
      c.fillStyle = '#ff9a4a'; c.font = font(24); c.fillText('9.0 км/сағ', w / 2, 96);
    },
    view(c, w, h) {}, // улица за окном: цвет ставит время суток
  };
  const slow = { queue: 14, ad: 7, ticker: 0.12, chart: 3, board: 2, run: 1 };
  function texture(kind) {
    if (made.has(kind)) return made.get(kind).map;
    const [w, h] = SIZE[kind] ?? [64, 64], canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = false; // развёртка из glTF: верх картинки — ноль
    made.set(kind, { map, c: canvas.getContext('2d'), w, h, last: -99 });
    return map;
  }
  return {
    texture,
    frame(t, weak) {
      for (const [kind, s] of made) {
        const wait = slow[kind] === undefined ? Infinity : slow[kind] * (weak && slow[kind] < 1 ? 4 : 1);
        if (s.last > 0 && t - s.last < wait) continue;
        s.last = Math.max(t, 0.001);
        draw[kind]?.(s.c, s.w, s.h, t);
        s.map.needsUpdate = true;
      }
    },
  };
}

// Экраны салона: телефон в держателе с картой и штатный экран с радио. Рисуются на обычных холстах.
import { ARROWS } from './navigator.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const cut = (g, text, wide) => {
  if (g.measureText(text).width <= wide) return text;
  let s = text;
  while (s.length > 1 && g.measureText(`${s}…`).width > wide) s = s.slice(0, -1);
  return `${s}…`;
};
const paths = {};
const shape = (kind) => (paths[kind] ??= new Path2D(ARROWS[kind]));

export function createPhone(view) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 288, height: 626 }), g = canvas.getContext('2d'), W = 288, H = 626;
  const box = (x, y, w, h, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  const write = (text, x, y, size, weight = 600, tint = '#fff', align = 'left', wide = 999) => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = tint;
    g.textAlign = align;
    g.fillText(cut(g, text, wide), x, y);
  };
  return {
    canvas,
    /** near — что показать на карте; hint — подсказка навигатора или null; info — часы, скорость, предел */
    draw(near, hint, { clock, fast, limit, day }) {
      view().draw(canvas, { ...near, span: 250, low: 0.68, size: 13 });
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.textBaseline = 'alphabetic';
      const ink = day ? '#0c1220' : '#fff', card = day ? 'rgba(255,255,255,.94)' : 'rgba(22,26,36,.94)';
      if (hint) { // манёвр: стрелка, сколько осталось, куда
        box(10, 52, W - 20, 92, 20, '#0e7a4a');
        g.save();
        g.translate(22, 70);
        g.scale(1.15, 1.15);
        Object.assign(g, { strokeStyle: '#fff', lineWidth: 5.5, lineCap: 'round', lineJoin: 'round' });
        g.stroke(shape(hint.kind));
        g.restore();
        write(hint.away, 88, 94, 32, 700);
        write(hint.name, 88, 124, 19, 500, '#dff5e8', 'left', W - 110);
      }
      // строка состояния: часы, связь, батарея; посередине вырез камеры
      const top = g.createLinearGradient(0, 0, 0, 50);
      top.addColorStop(0, day ? 'rgba(255,255,255,.95)' : 'rgba(8,10,16,.95)');
      top.addColorStop(1, day ? 'rgba(255,255,255,0)' : 'rgba(8,10,16,0)');
      g.fillStyle = top;
      g.fillRect(0, 0, W, 50);
      write(clock, 50, 33, 19, 700, ink, 'center');
      for (let i = 0; i < 4; i++) box(W - 82 + i * 6, 33 - 5 - i * 3, 4, 5 + i * 3, 1, ink);
      box(W - 50, 19, 27, 14, 4, ink);
      // низ: скорость и время до места
      box(10, H - 86, W - 20, 70, 20, card);
      write(`${fast}`, 30, H - 40, 34, 700, limit && fast > limit + 2 ? '#ff3b30' : ink);
      const w = g.measureText(`${fast}`).width;
      write('км/ч', 36 + w, H - 40, 15, 500, day ? '#5b6475' : '#a7b0c2');
      if (hint) {
        write(hint.clock, W - 28, H - 52, 23, 700, day ? '#0e7a4a' : '#4ade80', 'right');
        write(hint.left, W - 28, H - 30, 15, 500, day ? '#5b6475' : '#a7b0c2', 'right');
      } else if (limit) {
        g.beginPath();
        g.arc(W - 48, H - 51, 23, 0, 7);
        g.fillStyle = '#fff';
        g.fill();
        g.lineWidth = 6;
        g.strokeStyle = '#d5202c';
        g.stroke();
        write(`${limit}`, W - 48, H - 43, 22, 700, '#111', 'center');
      }
      box(W / 2 - 50, H - 9, 100, 4, 2, ink);
    },
  };
}

/** Штатный экран машины: станция, часы и мороз за бортом. Перерисовывается, только когда что-то поменялось. */
export function createMedia() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), g = canvas.getContext('2d');
  let was = '';
  return {
    canvas,
    draw(title, clock, cold, lit) {
      const key = `${title}|${clock}|${cold}|${lit}`;
      if (key === was) return false;
      was = key;
      const back = g.createLinearGradient(0, 0, 512, 256);
      back.addColorStop(0, lit ? '#0b1020' : '#182238');
      back.addColorStop(1, '#05070d');
      g.fillStyle = back;
      g.fillRect(0, 0, 512, 256);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'left';
      g.fillStyle = '#fff';
      g.font = `600 64px ${FONT}`;
      g.fillText(clock, 28, 84);
      g.textAlign = 'right';
      g.font = `500 38px ${FONT}`;
      g.fillStyle = '#b9c6de';
      g.fillText(cold, 484, 78);
      g.fillStyle = '#26334e';
      g.fillRect(28, 112, 456, 2);
      g.beginPath();
      g.roundRect(28, 138, 88, 88, 18);
      g.fillStyle = '#e2483d';
      g.fill();
      // динамик с волнами
      Object.assign(g, { fillStyle: '#fff', strokeStyle: '#fff', lineWidth: 6, lineCap: 'round' });
      g.beginPath();
      g.moveTo(44, 172); g.lineTo(56, 172); g.lineTo(72, 158); g.lineTo(72, 206); g.lineTo(56, 192); g.lineTo(44, 192);
      g.fill();
      for (const r of [14, 26]) {
        g.beginPath();
        g.arc(74, 182, r, -0.8, 0.8);
        g.stroke();
      }
      g.textAlign = 'left';
      g.font = `600 36px ${FONT}`;
      g.fillText(cut(g, title, 350), 136, 178);
      g.font = `400 25px ${FONT}`;
      g.fillStyle = '#8fa0bf';
      g.fillText('FM', 136, 214);
      return true;
    },
  };
}

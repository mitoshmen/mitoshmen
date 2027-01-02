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

/** Штатный экран машины: слева карта с подсказкой, справа часы, мороз и станция. Телефон в таких машинах не нужен. */
export function createMedia(view) {
  const W = 800, H = 400, SIDE = 236, canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = canvas.getContext('2d');
  const map = Object.assign(document.createElement('canvas'), { width: W - SIDE, height: H });
  const write = (text, x, y, size, weight, tint, wide = 999) => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = tint;
    g.fillText(cut(g, text, wide), x, y);
  };
  return {
    canvas,
    draw(near, hint, { title, playing, clock, cold, limit, fast }) {
      view().draw(map, { ...near, span: 300, low: 0.66, size: 17 });
      g.setTransform(1, 0, 0, 1, 0, 0);
      Object.assign(g, { textBaseline: 'alphabetic', textAlign: 'left', fillStyle: '#0c0e13' });
      g.fillRect(0, 0, W, H);
      g.drawImage(map, 0, 0);
      const x = W - SIDE + 24;
      write(clock, x, 72, 62, 600, '#fff');
      write(cold, x, 112, 28, 500, '#9aa4b8');
      g.fillStyle = '#ffffff1f';
      g.fillRect(x, 136, SIDE - 48, 2);
      if (playing) for (let i = 0; i < 5; i++) { // полоски звука
        g.fillStyle = '#fff';
        g.beginPath();
        const h = 12 + ((i * 37 + Math.floor(performance.now() / 200) * 23) % 30);
        g.roundRect(x + i * 15, 206 - h, 9, h, 4);
        g.fill();
      }
      else write('Радио', x, 200, 28, 600, '#fff');
      write(playing ? title : 'выключено', x, 240, 24, 500, '#9aa4b8', SIDE - 40);
      if (limit) {
        g.beginPath();
        g.arc(x + 34, 326, 30, 0, 7);
        g.fillStyle = '#fff';
        g.fill();
        Object.assign(g, { lineWidth: 8, strokeStyle: '#d5202c' });
        g.stroke();
        g.textAlign = 'center';
        write(`${limit}`, x + 34, 337, 30, 700, '#111');
        g.textAlign = 'left';
        write(`${fast}`, x + 82, 340, 44, 600, fast > limit + 2 ? '#ff6a60' : '#fff');
      }
      if (!hint) return;
      g.fillStyle = '#12151ce8';
      g.beginPath();
      g.roundRect(14, 14, W - SIDE - 28, 92, 20);
      g.fill();
      g.save();
      g.translate(28, 32);
      g.scale(1.15, 1.15);
      Object.assign(g, { strokeStyle: '#fff', lineWidth: 5.5, lineCap: 'round', lineJoin: 'round' });
      g.stroke(shape(hint.kind));
      g.restore();
      write(hint.away, 100, 58, 36, 700, '#fff');
      write(hint.name, 100, 90, 22, 500, '#b9c2d3', W - SIDE - 130);
    },
  };
}

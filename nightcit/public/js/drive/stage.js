// Большая машина в автосалоне. Снимки сделаны в белой и чёрной краске (tools/render_stage.py):
// чёрный — всё, что не зависит от цвета, разница между ними — доля краски. Складываем и получаем любой цвет.
const W = 1280, H = 600, WHITE = 0.8;
const light = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), dark = Uint8ClampedArray.from({ length: 4097 }, (_, i) => Math.round((i / 4096) ** (1 / 2.2) * 255));

/** w, k — точки снимков (RGBA), color — 0xrrggbb; пишет в out */
export function tint(w, k, color, out) {
  const paint = [16, 8, 0].map((s) => light[(color >> s) & 255] / WHITE);
  for (let i = 0; i < out.length; i += 4) {
    const a = w[i + 3];
    out[i + 3] = a;
    if (a) for (let c = 0; c < 3; c++) {
      const base = light[k[i + c]], own = light[w[i + c]] - base;
      out[i + c] = dark[Math.min(4096, ((base + (own > 0 ? own * paint[c] : 0)) * 4096) | 0)];
    }
  }
  return out;
}

export function createStage(canvas) {
  Object.assign(canvas, { width: W, height: H });
  const g = canvas.getContext('2d'), shots = new Map();
  let turn = 0;
  const pixels = async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), p = c.getContext('2d', { willReadFrequently: true });
    p.drawImage(img, 0, 0, W, H);
    return p.getImageData(0, 0, W, H).data;
  };
  const shot = (kind) => {
    if (!shots.has(kind)) {
      const job = Promise.all(['w', 'k'].map((t) => pixels(`img/stage/${kind}-${t}.webp`)));
      job.catch(() => shots.delete(kind));
      shots.set(kind, job);
      if (shots.size > 3) shots.delete(shots.keys().next().value); // в памяти держим три последние
    }
    return shots.get(kind);
  };
  return {
    async show(kind, color) {
      const mine = ++turn, changed = canvas.dataset.kind !== kind;
      if (changed) canvas.classList.add('away');
      try {
        const [w, k] = await shot(kind);
        if (mine !== turn) return;
        const frame = g.createImageData(W, H);
        tint(w, k, color, frame.data);
        g.putImageData(frame, 0, 0);
        canvas.dataset.kind = kind;
        canvas.classList.remove('away');
      } catch { /* снимок не скачался: останутся маленькие картинки */ }
    },
    drop() { shots.clear(); }, // уехали из салона: память не держим
  };
}

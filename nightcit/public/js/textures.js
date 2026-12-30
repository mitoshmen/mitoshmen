// Ткань, волосы и орнамент рисуются на canvas: картинки не нужно скачивать.
import * as THREE from 'three';

function texture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

// Псевдослучайность с зерном: у всех игроков ткань одинаковая
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const weave = texture(128, 128, (g, w, h) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 2) {
    g.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.09})`;
    g.fillRect(i, 0, 1, h);
    g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.08})`;
    g.fillRect(0, i, w, 1);
  }
});
weave.repeat.set(28, 28);

const strands = texture(256, 256, (g, w, h) => {
  g.fillStyle = '#b4b4b4';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) {
    const x = rnd() * w, bend = (rnd() - 0.5) * 14, v = Math.floor(70 + rnd() * 185);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 0.6 + rnd() * 1.4;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + bend, h * 0.33, x - bend, h * 0.66, x, h);
    g.stroke();
  }
});

// Қошқар мүйіз («бараний рог»): повторяющийся узор каймы
export function drawHorns(g, w, h, background = '#5a1226', gold = '#f0c04a') {
  g.fillStyle = background;
  g.fillRect(0, 0, w, h);
  g.fillStyle = gold;
  g.fillRect(0, 0, w, h * 0.09);
  g.fillRect(0, h * 0.91, w, h * 0.09);
  g.strokeStyle = gold;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = h * 0.085;
  const horn = (cx, flip) => {
    g.save();
    g.translate(cx, h / 2);
    g.scale(h / 100, (flip * h) / 100);
    g.lineWidth = 8;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 32);
      g.lineTo(0, -8);
      g.bezierCurveTo(0, -34, s * 36, -36, s * 36, -10);
      g.bezierCurveTo(s * 36, 8, s * 12, 8, s * 14, -8);
      g.stroke();
    }
    g.restore();
  };
  horn(w * 0.25, 1);
  horn(w * 0.75, -1);
  for (const x of [0, w / 2, w]) {
    g.beginPath();
    g.arc(x, h / 2, h * 0.07, 0, Math.PI * 2);
    g.fillStyle = gold;
    g.fill();
  }
}

export const ornament = texture(256, 128, (g, w, h) => drawHorns(g, w, h));

export function dress(material) {
  const name = material.name;
  if (name === 'orn') material.map = ornament;
  else if (name === 'cloth' || name === 'cloth2' || name === 'vest' || name === 'shirt' || name === 'suit' || name === 'velvet' || name === 'sport' || name === 'felt') material.map = weave;
  else if (name === 'fur') material.map = material.bumpMap = strands;
  else if (name === 'hair') {
    material.map = strands;
    material.roughness = 0.45;
    material.side = THREE.DoubleSide;
  }
}

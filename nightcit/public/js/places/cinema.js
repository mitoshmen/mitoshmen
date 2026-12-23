// Кинотеатр с VIP-залом: мягкие кресла, светящиеся полосы на стенах, большой экран, снек-бар
import * as THREE from 'three';
import { add, animated, benches, box, brickWall, canvasTexture, collide, door, lamp, shadow, sign, solid } from '../kit.js';
import { prop } from '../props.js';
import { schedule } from '../media.js';
import { onAir } from '../schedule.js';
import { astanaClock, now } from '../astana.js';

export const CINEMA = { x: -19, z: 17, w: 20, d: 18 };
const WALL = 0x17100f, H = 8;
const FIRST_ROW = CINEMA.x - CINEMA.w / 2 + 6, ROW = 2.3, STEP = 0.45;
const smooth = (v) => Math.max(0, Math.min(1, v));

// Высота пола: зал поднимается ступенями, фойе наверху, от двери идёт пандус
export function cinemaFloor(x, z) {
  const { w, d } = CINEMA;
  if (Math.abs(x - CINEMA.x) > w / 2 || Math.abs(z - CINEMA.z) > d / 2) return 0;
  const top = STEP * 3;
  if (x > CINEMA.x + 7) return top * smooth((CINEMA.x + w / 2 - x) / 3);
  const curved = x + (z - CINEMA.z) ** 2 / 40; // ряды стоят дугой
  let y = 0;
  for (let row = 1; row < 4; row++) y += STEP * smooth((curved - (FIRST_ROW + row * ROW - 1.25)) / 0.35);
  return y;
}

// Свой мультфильм для экрана: зимняя степь, скакун и луна
function film(g, w, h, t, air) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1440');
  sky.addColorStop(1, '#5a4a8a');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff6d0';
  g.beginPath();
  g.arc(w * 0.78, h * 0.22, 26, 0, Math.PI * 2);
  g.fill();
  for (const [color, base, speed] of [['#4a5590', 0.66, 6], ['#8f9cc8', 0.76, 14], ['#e8eefc', 0.86, 30]]) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h * base + Math.sin((x + t * speed) * 0.013) * 16);
    g.lineTo(w, h);
    g.fill();
  }
  // скакун
  const hx = ((t * 60) % (w + 200)) - 100, hy = h * 0.74 + Math.sin(t * 9) * 5;
  g.strokeStyle = g.fillStyle = '#1a1030';
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(hx, hy, 38, 17, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(hx + 28, hy - 4);
  g.lineTo(hx + 52, hy - 34);
  g.lineTo(hx + 70, hy - 26);
  g.moveTo(hx - 36, hy - 4);
  g.quadraticCurveTo(hx - 62, hy - 8, hx - 66, hy + 16);
  [-26, -12, 14, 28].forEach((o, i) => {
    g.moveTo(hx + o, hy + 10);
    g.lineTo(hx + o + Math.sin(t * 9 + i * 1.7) * 18, hy + 42);
  });
  g.stroke();
  g.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) g.fillRect((i * 89 + t * 12) % w, (i * 47 + t * (20 + (i % 4) * 9)) % h, 3, 3);
  g.textAlign = 'center';
  g.font = 'bold 30px Georgia, serif';
  g.fillStyle = '#000a';
  g.fillRect(0, h - 74, w, 74);
  g.fillStyle = '#ffd479';
  g.font = 'bold 26px Georgia, serif';
  g.fillText(air?.current ? `● Сейчас: ${air.current.title}` : 'NightCit кино', w / 2, h - 42, w - 30);
  g.fillStyle = '#fff';
  g.font = '19px system-ui, sans-serif';
  g.fillText(air?.next ? `Следующий сеанс в ${air.next.time} — ${air.next.title}` : 'Сядьте в кресло и нажмите «Смотреть кино»', w / 2, h - 13, w - 30);
}

function recliner(g, x, z) {
  const y = cinemaFloor(x, z);
  collide(x, z, 0.9, 0.95, 1.1 + y);
  prop(g, 'recliner', x, y + 0.1, z, -Math.PI / 2);
  shadow(g, x, z, 0.75, 0.75, y + 0.14);
  // ведёрко попкорна на подлокотнике
  if ((Math.round(x * 3 + z * 7) & 3) === 0) prop(g, 'popcorn', x - 0.2, y + 0.8, z + 0.45, 0, 0.55);
  benches.push({ x: x - 0.1, z, ry: -Math.PI / 2 });
}

export function cinema(g, scene) {
  const { x, z, w, d } = CINEMA;
  const face = x + w / 2, west = x - w / 2, hallEdge = x + 4.4;
  box(g, 0x2a1f1c, w, 0.1, d, x, 0.05, z, 0.1);
  // фойе поднято, от двери пандус
  const top = STEP * 3;
  box(g, 0x23408e, 1.8, top, d - 0.8, x + 6.1, top / 2, z, 0.3);
  const ramp = box(g, 0x23408e, Math.hypot(3, top), 0.08, d - 0.8, x + 8.5, top / 2, z, 0.3);
  ramp.rotation.z = -Math.atan2(top, 3);
  for (let i = 0; i < 24; i++) box(g, 0xffc54d, 0.14, 0.012, 0.14, x + 5.5 + (i % 4) * 0.45, top + 0.02, z - 7 + Math.floor(i / 4) * 2.6, 0.5).rotation.y = 0.8;
  // ступени зала: полосы повторяют дугу рядов
  for (let row = 1; row < 4; row++)
    for (let zz = -d / 2 + 0.3; zz < d / 2 - 0.3; zz += 0.6) {
      const edge = FIRST_ROW + row * ROW - 1.1 - (zz + 0.3) ** 2 / 40;
      const end = x + 5.2;
      box(g, 0x2a1512, end - edge, STEP, 0.62, (edge + end) / 2, STEP * (row - 0.5), z + zz + 0.3, 0.08);
      box(g, 0xffb85c, 0.05, 0.05, 0.3, edge - 0.02, STEP * row - 0.03, z + zz + 0.3, 1);
    }

  solid(g, WALL, 0.6, H, d, west, z);
  for (const s of [-1, 1]) {
    solid(g, WALL, w, H, 0.6, x, z + (s * d) / 2);
    // наклонные световые полосы
    for (let i = 0; i < 8; i++) {
      const strip = add(g, new THREE.BoxGeometry(0.11, 4.6 + (i % 3) * 0.6, 0.06), lamp(0xfff3dc), west + 1.6 + i * 1.75, 4.2, z + s * (d / 2 - 0.34));
      strip.rotation.z = (i % 2 ? 0.28 : 0.12) * s;
    }
  }
  const part = d / 2 - 3.1;
  for (const s of [-1, 1]) solid(g, 0x3a1f4a, 0.6, H, part, face, z + s * (3.1 + part / 2));

  // перегородка между фойе и залом с широким проходом
  for (const s of [-1, 1]) solid(g, WALL, 0.3, top + 0.9, d / 2 - 2.6, hallEdge + 0.3, z + s * (2.3 + (d / 2 - 2.6) / 2));
  sign(scene, 'VIP ЗАЛ', 1.8, 0.5, hallEdge + 0.5, top + 0.45, z + 4.6, Math.PI / 2, '#ffd479', '#1c1210');

  // экран: пока идёт сеанс, на нём название фильма
  const cv = canvasTexture(640, 320, (c, cw, ch) => film(c, cw, ch, 0, null));
  box(g, 0x050507, 0.2, 5.9, 11.8, west + 0.38, 4.3, z);
  add(scene, new THREE.PlaneGeometry(11.2, 5.4), new THREE.MeshBasicMaterial({ map: cv }), west + 0.52, 4.35, z).rotation.y = Math.PI / 2;
  box(g, 0x3a241c, 1.6, 0.3, 10, west + 1.3, 0.15, z);
  // бархатный занавес и ламбрекен
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) prop(g, 'curtain', west + 0.75 + (i % 2) * 0.08, 0, z + s * (6.2 + i * 0.62), Math.PI / 2, 1.25);
  for (let i = 0; i < 20; i++) prop(g, 'curtain', west + 0.9, 6.9, z - 8.2 + i * 0.86, Math.PI / 2, 0.22);

  // проектор и луч
  prop(g, 'projector', hallEdge + 0.6, 5.6, z, -Math.PI / 2, 1.3);
  const beam = new THREE.ConeGeometry(2.8, hallEdge - west, 24, 1, true).rotateZ(-Math.PI / 2).scale(1, 0.9, 1.9);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  add(scene, beam, beamMat, (hallEdge + west) / 2 + 0.3, 4.9, z);

  // тёмный потолок со «звёздами» (виден только изнутри)
  add(scene, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0708 }), x, H, z);
  for (let i = 0; i < 90; i++) add(g, new THREE.SphereGeometry(0.035, 6, 4), lamp(i % 5 ? 0x8fa8ff : 0xfff0c8), west + 0.6 + ((i * 7.31) % (w - 1.2)), H - 0.05, z - d / 2 + 0.6 + ((i * 5.17) % (d - 1.2)));

  let drawn = 0, sessions = [], air = null, asked = 0;
  schedule.then((list) => (sessions = list));
  animated.push((t, camera) => {
    beamMat.opacity = 0.04 + Math.sin(t * 9) * 0.006 + Math.sin(t * 23) * 0.004;
    if (t - drawn < 0.1 || Math.hypot(camera.position.x - x, camera.position.z - z) > 26) return;
    drawn = t;
    if (t - asked > 5) {
      asked = t;
      air = onAir(sessions, astanaClock(now()));
    }
    film(cv.image.getContext('2d'), 640, 320, t, air);
    cv.needsUpdate = true;
  });

  // ряды кресел дугой
  for (let row = 0; row < 4; row++)
    for (const oz of [-6.2, -4.7, -2.1, -0.7, 0.7, 2.1, 4.7, 6.2]) recliner(g, west + 6 + row * 2.3 - (oz * oz) / 40, z + oz);
  for (const s of [-3.4, 3.4])
    for (let i = 0; i < 9; i++) add(g, new THREE.BoxGeometry(0.16, 0.04, 0.16), lamp(0xffb85c), west + 3.5 + i, 0.14, z + s);

  // снек-бар: стойка, меню, попкорн, чёрные лампы
  const bz = z - d / 2 + 2.2;
  solid(g, 0x1c1210, 4.2, 1.15 + top, 0.9, face - 3.6, bz);
  box(g, 0xd9a441, 4.3, 0.08, 1, face - 3.6, top + 1.19, bz, 0.4);
  const menu = canvasTexture(1024, 256, (c, cw, ch) => {
    [['#c8283c', 'ПОПКОРН', '900 ₸'], ['#1d6fd1', 'СУСЫН', '500 ₸'], ['#7b2fb5', 'КОМБО', '1500 ₸']].forEach(([color, name, price], i) => {
      c.fillStyle = color;
      c.fillRect(i * 345, 0, 330, ch);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 58px system-ui, sans-serif';
      c.fillText(name, i * 345 + 165, 110);
      c.fillText(price, i * 345 + 165, 195);
    });
  });
  add(scene, new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: menu }), face - 3.6, top + 2.9, z - d / 2 + 0.33);
  for (const ox of [-5, -3.6, -2.2]) {
    prop(g, 'popcorn', face + ox, top + 1.23, bz);
    prop(g, 'soda', face + ox + 0.5, top + 1.23, bz);
    add(g, new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x111114 }), face + ox, top + 3.4, bz);
    add(g, new THREE.CircleGeometry(0.3, 16).rotateX(Math.PI / 2), lamp(0xfff0cc), face + ox, top + 3.4, bz);
    box(g, 0x111114, 0.03, 2.4, 0.03, face + ox, top + 4.9, bz);
  }

  // большой вход, как у настоящего кинотеатра: портал, козырёк, вывеска, дорожка, касса и прожекторы
  door(scene, face, z, 6.2, 5, true, -1, 0x2a1030);
  box(g, 0x3a1f4a, 0.6, H - 5, 6.2, face, 5 + (H - 5) / 2, z);
  box(g, 0xffe3b0, 0.9, 0.3, d + 0.6, face, H + 0.15, z);
  box(g, 0xffffff, 1, 0.18, d + 0.8, face, H + 0.39, z);
  prop(g, 'portal', face + 0.3, 0, z, Math.PI / 2);
  for (const s of [-1, 1]) {
    brickWall(scene, d / 2 - 3.1, H, face + 0.31, H / 2, z + s * (3.1 + (d / 2 - 3.1) / 2), Math.PI / 2, 0xd0788a);
    brickWall(scene, w, H, x, H / 2, z + s * (d / 2 + 0.31), s > 0 ? 0 : Math.PI, 0xd0788a);
    prop(g, 'pilaster', face + 0.42, 0, z + s * (d / 2 - 0.2), Math.PI / 2);
    collide(face + 1.1, z + s * 3.9, 1.3, 1.1, 5);
    for (const o of [1.5, 3]) prop(g, 'rope_post', face + 0.4 + o, 0, z + s * 2.6, Math.PI / 2);
    prop(g, 'searchlight', face + 1.6, H + 0.4, z + s * 7, Math.PI / 2);
  }
  box(g, 0xa3122b, 7.6, 0.03, 4.6, face + 3.9, 0.07, z, 0.15); // красная дорожка
  prop(g, 'kiosk', face + 1.4, 0, z + 9.6, Math.PI / 2);
  collide(face + 1.4, z + 9.6, 1.8, 1.8, 3);
  sign(scene, 'КАССА', 1.5, 0.45, face + 2.42, 2.75, z + 9.6, Math.PI / 2, '#ffd479', '#3a0a22');
  prop(g, 'film_reel', face + 0.9, H + 4.6, z, Math.PI / 2, 1.3);
  sign(scene, 'КИНОТЕАТР · VIP', 7.6, 1.4, face + 2.14, 7.05, z, Math.PI / 2, '#ff8fc4');
  sign(scene, 'СЕГОДНЯ В КИНО', 5.6, 0.7, face + 1.0, 9.9, z, Math.PI / 2, '#ffd479', '#1c1210');
  const beams = [-1, 1].map((s) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 22, 18, 1, true).rotateX(Math.PI).translate(0, 11, 0),
      new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.position.set(face + 1.6, H + 1.1, z + s * 7);
    scene.add(beam);
    return beam;
  });
  animated.push((t) => beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.7 + i * 3) * 0.45, 0, -0.2 + Math.cos(t * 0.5 + i) * 0.25)));
  const poster = (name, top, bottom) => new THREE.MeshBasicMaterial({
    map: canvasTexture(256, 384, (c, cw, ch) => {
      const gr = c.createLinearGradient(0, 0, 0, ch);
      gr.addColorStop(0, top);
      gr.addColorStop(1, bottom);
      c.fillStyle = gr;
      c.fillRect(0, 0, cw, ch);
      posterArt(c, cw, ch, name);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = 'bold 34px Georgia, serif';
      c.fillText(name, cw / 2, ch - 44, cw - 20);
    }),
  });
  [['ҚЫСҚЫ ДАЛА', '#0b1440', '#8f9cc8'], ['АЛТЫН ҚЫРАН', '#7a3b10', '#f0b040'], ['ТҮНГІ ҚАЛА', '#3a0a4a', '#ff5ca8'], ['АҚ БОРАН', '#1d5c7a', '#cfe9f5']]
    .forEach(([name, a, b], i) => {
      const pz = z + [-7.55, -5.3, 5.3, 7.55][i];
      box(g, 0xffd479, 0.1, 3.1, 2.05, face + 0.33, 2.3, pz, 0.4);
      add(scene, new THREE.PlaneGeometry(1.82, 2.85), poster(name, a, b), face + 0.4, 2.3, pz).rotation.y = Math.PI / 2;
    });
}

// рисунок афиши: у каждого фильма свой сюжет
function posterArt(c, w, h, name) {
  const dot = (x, y, r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const poly = (color, points) => {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.fill();
  };
  if (name === 'ҚЫСҚЫ ДАЛА') {
    dot(w * 0.7, h * 0.2, 34, '#fff4d0');
    for (let i = 0; i < 60; i++) dot((i * 71) % w, (i * 113) % (h * 0.6), 1.5, '#fff');
    poly('#dfe8f7', [[0, h * 0.68], [w * 0.4, h * 0.56], [w, h * 0.7], [w, h], [0, h]]);
    poly('#1a1430', [[60, 250], [80, 215], [130, 212], [150, 175], [175, 180], [158, 215], [152, 262], [144, 262], [138, 228], [96, 232], [88, 264], [80, 264], [78, 232]]);
  } else if (name === 'АЛТЫН ҚЫРАН') {
    dot(w / 2, h * 0.38, 70, '#ffe9a0');
    poly('#3a1c08', [[w / 2, 130], [w / 2 + 30, 160], [w - 16, 96], [w / 2 + 62, 190], [w / 2 + 16, 185], [w / 2 + 26, 240], [w / 2, 215], [w / 2 - 26, 240], [w / 2 - 16, 185], [w / 2 - 62, 190], [16, 96], [w / 2 - 30, 160]]);
    poly('#5a2c0c', [[0, h * 0.78], [70, h * 0.62], [130, h * 0.72], [200, h * 0.58], [w, h * 0.74], [w, h], [0, h]]);
  } else if (name === 'ТҮНГІ ҚАЛА') {
    [[10, 180], [50, 120], [95, 210], [135, 90], [180, 160], [218, 200]].forEach(([x, top], i) => {
      c.fillStyle = '#140826';
      c.fillRect(x, top, 34, h - top);
      for (let y = top + 10; y < h - 60; y += 16)
        for (let k = 0; k < 3; k++) if ((y + k * 7 + i) % 3) { c.fillStyle = '#ffd36a'; c.fillRect(x + 5 + k * 9, y, 5, 8); }
    });
    dot(w * 0.22, h * 0.18, 22, '#ffd1ec');
  } else {
    poly('#ffffff', [[0, h * 0.72], [80, h * 0.3], [130, h * 0.52], [190, h * 0.24], [w, h * 0.6], [w, h], [0, h]]);
    poly('#9fc4dc', [[190, h * 0.24], [w, h * 0.6], [w, h], [150, h]]);
    for (let i = 0; i < 140; i++) dot((i * 97) % w, (i * 53) % (h * 0.8), 1 + (i % 3), '#ffffffcc');
  }
}

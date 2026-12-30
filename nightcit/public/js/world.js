import * as THREE from 'three';
import { grade } from './grade.js';
import { daylight, noon, sunElevation } from './astana.js';
import { animated, box, canvasTexture, doors, glows, merge, shadow, shape } from './kit.js';
import { prop } from './props.js';
import { club, CLUB } from './places/club.js';
import { clubCeiling, clubFloor } from './places/club-plan.js';
import { cinemaFloor } from './places/cinema.js';
import { library, LIBRARY } from './places/library.js';
import { hall, HALL } from './places/hall.js';
import { cinema, CINEMA } from './places/cinema.js';
import { park } from './places/park.js';
import { parkEast } from './places/park-east.js';
import { games, GAMES } from './places/games.js';
import { EVENTBAR, TERRACE, barFloor } from './places/eventbar-plan.js';
export { poolTable } from './places/games.js';
export { serve } from './places/club.js';

export { colliders, benches, label } from './kit.js';
export { HALL, LIBRARY, CINEMA, CLUB, GAMES };
export { READING, SPOTS } from './places/library.js';
// высота пола под ногами; y — где игрок сейчас (в клубе два этажа)
export const floorAt = (x, z, y = 0) => cinemaFloor(x, z) || barFloor(x, z) || clubFloor(x, z, y);
// выше этого камера внутри здания не поднимается
export const ceilingAt = (x, z, y) => {
  const room = [[HALL, 7.8], [LIBRARY, 7.8], [CINEMA, 7.8], [GAMES, 6.2], [EVENTBAR, EVENTBAR.high], [TERRACE, TERRACE.high]].find(([r]) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
  return room ? room[1] : clubCeiling(x, z, y);
};
// внутри этих зданий камера не поднимается выше потолка
export const indoorAt = (x, z) => [HALL, LIBRARY, CINEMA, CLUB, GAMES, EVENTBAR, TERRACE].some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
export { RINK, onRink } from './places/park.js';

// Достопримечательности Астаны на горизонте (стилизованные)
function landmarks(g) {
  // Байтерек
  const bx = 0, bz = -68;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rib = box(g, 0xf4f7ff, 0.35, 21, 0.35, bx + Math.cos(a) * 2.4, 10.4, bz + Math.sin(a) * 2.4, 0.3);
    rib.rotation.set(-Math.sin(a) * 0.09, 0, Math.cos(a) * 0.09);
  }
  shape(g, new THREE.CylinderGeometry(1, 1.6, 20, 12), 0xdfe6f5, bx, 10, bz, 0.2);
  shape(g, new THREE.SphereGeometry(4, 24, 18), 0xffb31f, bx, 24, bz, 0.8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const petal = box(g, 0xf4f7ff, 0.3, 6, 0.3, bx + Math.cos(a) * 3.9, 22.5, bz + Math.sin(a) * 3.9, 0.4);
    petal.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
  }
  // Хан Шатыр: наклонный шатёр
  const tent = shape(g, new THREE.ConeGeometry(12, 20, 28, 1, true), 0x7fd4ff, -38, 9.5, -66, 0.35);
  tent.rotation.z = 0.14;
  shape(g, new THREE.CylinderGeometry(0.12, 0.12, 9, 6), 0xf4f7ff, -40.6, 22.5, -66, 0.4);
  // Дворец с голубым куполом и золотым шпилем
  box(g, 0xf1f4fb, 16, 7, 6, 36, 3.5, -68, 0.15);
  for (let i = 0; i < 9; i++) box(g, 0xcfd8ee, 0.6, 6, 0.4, 29 + i * 1.75, 3.2, -64.8, 0.2);
  shape(g, new THREE.SphereGeometry(4.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), 0x1f8fe0, 36, 7, -68, 0.35);
  shape(g, new THREE.ConeGeometry(0.3, 6, 8), 0xffc54d, 36, 14, -68, 0.8);
  // Пирамида Мира и Согласия
  const pyramid = shape(g, new THREE.ConeGeometry(9, 14, 4), 0x9be7d8, 90, 7, -58, 0.3);
  pyramid.rotation.y = Math.PI / 4;
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x0b0e22);
  scene.fog = new THREE.Fog(0x0b0e22, 60, 170);
  const hemi = new THREE.HemisphereLight(0x8fa2ff, 0x2a1c30, 1.5);
  const sun = new THREE.DirectionalLight(0xbfcaff, 0.9);
  sun.position.set(54, 56, 30);
  sun.target.position.set(20, 0, 8);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 200 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  scene.add(hemi, sun);

  const g = new THREE.Group();
  // снег с бликами и неровностями, асфальт с крошкой, тротуар из плитки
  const ground = (w, d, x, y, z, tile, base, draw) => {
    const map = canvasTexture(256, 256, (c) => {
      c.fillStyle = base;
      c.fillRect(0, 0, 256, 256);
      draw(c);
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(w / tile, d / tile);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map }));
    m.position.set(x, y, z);
    scene.add(m);
  };
  const speckle = (c, n, colors, size) => {
    for (let i = 0; i < n; i++) {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(Math.random() * 256, Math.random() * 256, size, size);
    }
  };
  ground(260, 180, 25, -0.01, 0, 7, '#dfe8f7', (c) => {
    for (let i = 0; i < 60; i++) {
      const x = (i * 83) % 256, y = (i * 149) % 256, r = 8 + (i % 7) * 5;
      const grad = c.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, i % 2 ? '#ffffffaa' : '#b7c6e555');
      grad.addColorStop(1, '#ffffff00');
      c.fillStyle = grad;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(c, 500, ['#ffffff', '#c4d2ee'], 2);
  });
  ground(9, 100, 0, 0.025, 30, 4.5, '#343a4c', (c) => speckle(c, 2600, ['#4a5166', '#262b39', '#5b6278'], 2));
  for (const s of [-1, 1]) ground(2.4, 100, s * 5.8, 0.045, 30, 2.4, '#aab4cc', (c) => {
    for (let row = 0; row < 8; row++)
      for (let i = -1; i < 4; i++) {
        c.fillStyle = (row + i) % 3 ? '#c3cbe0' : '#b2bbd2';
        c.fillRect(i * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
      }
  });
  for (let z = -16; z < 60; z += 6) box(g, 0xffd23f, 0.22, 0.02, 2.4, 0, 0.03, z, 0.3);
  for (const s of [-1, 1]) {
    box(g, 0xffffff, 0.5, 0.22, 100, s * 4.6, 0.11, 30); // сугроб у бордюра
  }
  for (let z = -18.5; z < -16; z += 0.9) box(g, 0xf4f4ee, 9, 0.02, 0.45, 0, 0.035, z, 0.2); // переход

  for (const place of [hall, library, cinema, club, games, park, parkEast]) {
    const part = new THREE.Group();
    place(part, scene);
    merge(part, scene);
  }
  landmarks(g);

  const bulbGeo = new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1.45, 1);
  const capGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.07, 8);
  for (let z = -14; z <= 52; z += 13) {
    for (const x of [-6.6, 6.6]) {
      prop(g, 'streetlamp', x, 0, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
      shadow(g, x, z, 0.5, 0.5, 0.06);
    }
    // гирлянда над улицей: провод и настоящие лампочки
    const wire = Array.from({ length: 21 }, (_, i) => new THREE.Vector3(-6.6 + i * 0.66, 4.75 - Math.sin((i / 20) * Math.PI) * 0.7, z));
    shape(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 40, 0.012, 4), 0x2a2e44, 0, 0, 0);
    wire.forEach((p, i) => {
      if (i === 0 || i === 20) return;
      shape(g, bulbGeo, [0xff3b5c, 0xffd23f, 0x22e0ff, 0x6dff8a][i % 4], p.x, p.y - 0.11, p.z, 1);
      shape(g, capGeo, 0x2a2e44, p.x, p.y - 0.035, p.z);
    });
  }
  // город вокруг: три вида башен из Blender, разной высоты
  const towers = ['tower_glass', 'tower_stone', 'tower_round'];
  for (let i = 0; i < 36; i++) {
    const x = -62 + i * 5;
    for (const z of [-82, 68])
      prop(g, towers[(i + (z > 0 ? 1 : 0)) % 3], x, 0, z - (i % 2) * 2.5 * Math.sign(z), z < 0 ? 0 : Math.PI, 0.8 + ((i * 7) % 5) * 0.13);
  }
  for (let i = 0; i < 9; i++)
    for (const s of [-1, 1]) prop(g, towers[(i + 2) % 3], (s < 0 ? -66 - (i % 3) * 3 : 112 + (i % 3) * 3), 0, -56 + i * 14, -s * Math.PI / 2, 0.75 + (i % 4) * 0.15);
  merge(g, scene);

  // кто отбрасывает и принимает тени
  scene.traverse((o) => {
    if (!o.isMesh || o.material.isMeshBasicMaterial || o.material.transparent) return;
    o.castShadow = o.receiveShadow = true;
  });

  const points = (count, place, material) => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) array.set(place(), i * 3);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(array, 3));
    const cloud = new THREE.Points(geo, material);
    cloud.frustumCulled = false;
    scene.add(cloud);
    return cloud;
  };
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false, transparent: true });
  const stars = points(300, () => [(Math.random() - 0.5) * 240, 40 + Math.random() * 45, (Math.random() - 0.5) * 240], starMat);
  const disc = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  scene.add(disc);
  const lights = [hemi, sun, sun.target];

  // мягкие круглые снежинки
  const dot = canvasTexture(64, 64, (c) => {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 64, 64);
  });
  const AREA = 44, HEIGHT = 18;
  const snow = points(1600, () => [(Math.random() - 0.5) * AREA, Math.random() * HEIGHT, (Math.random() - 0.5) * AREA],
    new THREE.PointsMaterial({ map: dot, size: 0.16, transparent: true, depthWrite: false }));
  const flakes = snow.geometry.attributes.position;
  const wrap = (v, c) => c + ((((v - c + AREA / 2) % AREA) + AREA) % AREA) - AREA / 2;
  const indoors = indoorAt; // внутри зданий снег не идёт

  const night = { sky: new THREE.Color(0x0d1233), hemi: new THREE.Color(0x93a6ff), ground: new THREE.Color(0x3a2a55), sun: new THREE.Color(0xc4d2ff) };
  const day = { sky: new THREE.Color(0x58b4ff), hemi: new THREE.Color(0xeaf4ff), ground: new THREE.Color(0xb9c4dd), sun: new THREE.Color(0xffe6b0) };
  const dusk = new THREE.Color(0xff8a5c);
  let lit = -1, outside = null, shelter = null, dimmed = [1, 1];
  // гость ушёл на Көк-Төбе или в квартиру (walls — где стены, там не снежит): город прячем, свет, звёзды и дымку переносим туда
  const town = scene.children.filter((o) => !lights.includes(o) && ![snow, stars, disc].includes(o));
  let cave = false; // под землёй свет не зависит от часа
  function away(place, walls = null, deep = false) {
    cave = deep;
    outside = place;
    shelter = walls;
    for (const o of town) o.visible = !place;
    const [x, z] = place ? [place.x, place.z] : [20, 8];
    sun.position.set(x + 34, 56, z + 22);
    sun.target.position.set(x, 0, z);
    sun.target.updateMatrixWorld();
    stars.position.set(place ? x : 0, 0, 0);
    Object.assign(scene.fog, place ? { near: 260, far: 1900 } : { near: 60, far: 170 });
  }

  function setTime(date) {
    if (cave) date = noon();
    const d = daylight(date);
    const glowOfDusk = Math.max(0, 1 - Math.abs(sunElevation(date) - 1) / 9);
    scene.fog.color.lerpColors(night.sky, day.sky, d).lerp(dusk, glowOfDusk * 0.55);
    grade(scene.fog.color, scene.background);
    hemi.color.lerpColors(night.hemi, day.hemi, d);
    hemi.groundColor.lerpColors(night.ground, day.ground, d);
    hemi.intensity = (1.55 - d * 0.15) * dimmed[0];
    sun.color.lerpColors(night.sun, day.sun, d).lerp(dusk, glowOfDusk * 0.6);
    sun.intensity = (0.7 + d * 1.7) * dimmed[1];
    starMat.opacity = 1 - d;
    disc.material.color.setHex(d > 0.5 ? 0xffe27a : 0xfff4d6);
    disc.position.set(45 + (outside?.x ?? 0), d > 0.5 ? 20 + sunElevation(date) : 55, -100);
    if (Math.abs(d - lit) > 0.01) {
      lit = d;
      for (const { material, glow } of glows) material.emissiveIntensity = glow * (1 - d * 0.85);
    }
    return [d, glowOfDusk];
  }

  function update(dt, t, camera, people) {
    for (const d of doors) {
      const near = people.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < 4.5);
      d.pivot.rotation.y += ((near ? d.turn : 0) - d.pivot.rotation.y) * Math.min(1, dt * 4);
    }
    if (!outside) animated.forEach((fn) => fn(t, camera));
    const c = camera.position, low = outside ? c.y - 9 : 0;
    for (let i = 0; i < flakes.count; i++) {
      let x = flakes.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.4, y = flakes.getY(i) - dt * (0.9 + (i % 5) * 0.16), z = flakes.getZ(i);
      if (y < low || y > low + HEIGHT + 11) y = low + ((((y - low) % HEIGHT) + HEIGHT) % HEIGHT);
      x = wrap(x, c.x);
      z = wrap(z, c.z);
      if (shelter && x > shelter[0] && x < shelter[2] && z > shelter[1] && z < shelter[3]) z = shelter[1] - ((z - shelter[1]) % 14); // в квартире снег только за окном
      if (indoors(x, z) && y < 11) y += 11;
      flakes.setXYZ(i, x, y, z);
    }
    flakes.needsUpdate = true;
  }

  // вспышка салюта подсвечивает снег и крыши
  const plain = new THREE.Color();
  const flash = (color) => sun.color.lerp(plain.copy(color).multiplyScalar(1 / Math.max(0.001, color.r, color.g, color.b)), Math.min(0.5, Math.max(color.r, color.g, color.b) * 0.4));
  // в квартире свой свет: общий и прямой свет города приглушают
  const dim = (soft, direct) => {
    dimmed = [soft, direct];
  };
  // игрок ушёл в город: картинка теней занимает десятки мегабайт, вернётся — нарисуется заново
  const rest = () => {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  };
  return { setTime, update, away, flash, dim, rest, frail: () => sun.shadow.mapSize.set(1024, 1024) };
}

import * as THREE from 'three';
import { daylight, sunElevation } from './astana.js';
import { animated, box, canvasTexture, doors, glows, merge, shadow, shape } from './kit.js';
import { prop } from './props.js';
import { club, CLUB } from './places/club.js';
import { clubCeiling, clubFloor } from './places/club-plan.js';
import { cinemaFloor } from './places/cinema.js';
import { library, LIBRARY } from './places/library.js';
import { hall, HALL } from './places/hall.js';
import { cinema, CINEMA } from './places/cinema.js';
import { park } from './places/park.js';
import { games, GAMES } from './places/games.js';
export { poolTable } from './places/games.js';

export { colliders, benches, label } from './kit.js';
export { HALL, LIBRARY, CINEMA, CLUB, GAMES };
export { READING, SPOTS } from './places/library.js';
// высота пола под ногами; y — где игрок сейчас (в клубе два этажа)
export const floorAt = (x, z, y = 0) => cinemaFloor(x, z) || clubFloor(x, z, y);
// выше этого камера внутри здания не поднимается
export const ceilingAt = (x, z, y) => {
  const room = [[HALL, 7.8], [LIBRARY, 7.8], [CINEMA, 7.8], [GAMES, 6.2]].find(([r]) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
  return room ? room[1] : clubCeiling(x, z, y);
};
// внутри этих зданий камера не поднимается выше потолка
export const indoorAt = (x, z) => [HALL, LIBRARY, CINEMA, CLUB, GAMES].some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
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
  const pyramid = shape(g, new THREE.ConeGeometry(9, 14, 4), 0x9be7d8, 55, 7, -40, 0.3);
  pyramid.rotation.y = Math.PI / 4;
}

export function buildWorld(scene) {
  scene.background = new THREE.Color(0x0b0e22);
  scene.fog = new THREE.Fog(0x0b0e22, 60, 170);
  const hemi = new THREE.HemisphereLight(0x8fa2ff, 0x2a1c30, 1.5);
  const sun = new THREE.DirectionalLight(0xbfcaff, 0.9);
  sun.position.set(20, 40, 25);
  scene.add(hemi, sun);

  const g = new THREE.Group();
  box(g, 0xdfe8f7, 150, 0.1, 150, 0, -0.06, 0); // снег
  box(g, 0x3a4054, 9, 0.02, 100, 0, 0.01, 30);
  for (let z = -16; z < 60; z += 6) box(g, 0xffd23f, 0.22, 0.02, 2.4, 0, 0.03, z, 0.3);
  for (const s of [-1, 1]) {
    box(g, 0xb9c3da, 2.4, 0.04, 100, s * 5.8, 0.02, 30);
    box(g, 0xffffff, 0.5, 0.22, 100, s * 4.6, 0.11, 30); // сугроб у бордюра
  }
  for (let z = -18.5; z < -16; z += 0.9) box(g, 0xf4f4ee, 9, 0.02, 0.45, 0, 0.035, z, 0.2); // переход

  for (const place of [hall, library, cinema, club, games, park]) {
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
  // дальние дома
  for (let i = 0; i < 26; i++) {
    const x = -62 + i * 5, h = 8 + ((i * 7) % 11);
    for (const z of [-82, 66]) {
      box(g, [0x4a5a8a, 0x6a4a86, 0x3f6f86, 0x8a5a6a][i % 4], 4.2, h, 3, x, h / 2, z);
      box(g, 0xffffff, 4.3, 0.2, 3.1, x, h + 0.1, z);
      for (let k = 0; k < 6; k++)
        box(g, 0xffd68a, 0.6, 0.7, 0.1, x - 1.3 + ((i + k) % 3) * 1.2, 2 + ((k * 5 + i) % (h - 2)), z - Math.sign(z) * 1.55, 0.7);
    }
  }
  merge(g, scene);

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
  points(300, () => [(Math.random() - 0.5) * 240, 40 + Math.random() * 45, (Math.random() - 0.5) * 240], starMat);
  const disc = new THREE.Mesh(new THREE.SphereGeometry(3.5, 20, 16), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  scene.add(disc);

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
  const day = { sky: new THREE.Color(0x86c9ff), hemi: new THREE.Color(0xeaf4ff), ground: new THREE.Color(0xb9c4dd), sun: new THREE.Color(0xfff1d0) };
  const dusk = new THREE.Color(0xff8a5c);
  let lit = -1;

  function setTime(date) {
    const d = daylight(date);
    const glowOfDusk = Math.max(0, 1 - Math.abs(sunElevation(date) - 1) / 9);
    scene.background.lerpColors(night.sky, day.sky, d).lerp(dusk, glowOfDusk * 0.55);
    scene.fog.color.copy(scene.background);
    hemi.color.lerpColors(night.hemi, day.hemi, d);
    hemi.groundColor.lerpColors(night.ground, day.ground, d);
    hemi.intensity = 1.5 + d * 0.4;
    sun.color.lerpColors(night.sun, day.sun, d).lerp(dusk, glowOfDusk * 0.6);
    sun.intensity = 0.6 + d * 1.1;
    starMat.opacity = 1 - d;
    disc.material.color.setHex(d > 0.5 ? 0xffe27a : 0xfff4d6);
    disc.position.set(45, d > 0.5 ? 20 + sunElevation(date) : 55, -100);
    if (Math.abs(d - lit) > 0.01) {
      lit = d;
      for (const { material, glow } of glows) material.emissiveIntensity = glow * (1 - d * 0.85);
    }
  }

  function update(dt, t, camera, people) {
    for (const d of doors) {
      const near = people.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < 4.5);
      d.pivot.rotation.y += ((near ? d.turn : 0) - d.pivot.rotation.y) * Math.min(1, dt * 4);
    }
    animated.forEach((fn) => fn(t, camera));
    const c = camera.position;
    for (let i = 0; i < flakes.count; i++) {
      let x = flakes.getX(i) + Math.sin(t * 0.7 + i) * dt * 0.4, y = flakes.getY(i) - dt * (0.9 + (i % 5) * 0.16), z = flakes.getZ(i);
      if (y < 0) y += HEIGHT;
      x = wrap(x, c.x);
      z = wrap(z, c.z);
      if (indoors(x, z) && y < 11) y += 11;
      flakes.setXYZ(i, x, y, z);
    }
    flakes.needsUpdate = true;
  }

  return { setTime, update };
}

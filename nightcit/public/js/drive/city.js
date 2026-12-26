// Алматы вокруг машины: куски по 200 м строятся на ходу из public/almaty/map.json
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { prop } from '../props.js';

const TILE = 200, SEE = 2; // сколько кусков видно в каждую сторону
export const WIDTH = [24, 17, 12, 8];
const key = (i, j) => `${i},${j}`;
const cell = (v) => Math.floor(v / TILE);

export async function loadCity() {
  const data = await (await fetch('almaty/map.json')).json();
  const tiles = new Map();
  const tile = (x, z) => {
    const k = key(cell(x), cell(z));
    if (!tiles.has(k)) tiles.set(k, { roads: [], houses: [] });
    return tiles.get(k);
  };
  const segments = [];
  for (const [level, name, p] of data.roads)
    for (let i = 0; i + 3 < p.length; i += 2) {
      // длинные участки режем, чтобы кусок находил их по середине
      const [ax, az, bx, bz] = p.slice(i, i + 4);
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 90));
      for (let k = 0; k < n; k++) {
        const s = { level, name, ax: ax + ((bx - ax) * k) / n, az: az + ((bz - az) * k) / n, bx: ax + ((bx - ax) * (k + 1)) / n, bz: az + ((bz - az) * (k + 1)) / n };
        segments.push(s);
        tile((s.ax + s.bx) / 2, (s.az + s.bz) / 2).roads.push(s);
      }
    }
  for (const [x, z, w, d, angle, h] of data.buildings) {
    const a = (angle * Math.PI) / 180;
    tile(x, z).houses.push({ x, z, w, d, h, a, cos: Math.cos(a), sin: Math.sin(a) });
  }

  function* around(x, z, r = 1) {
    for (let i = cell(x) - r; i <= cell(x) + r; i++)
      for (let j = cell(z) - r; j <= cell(z) + r; j++) {
        const t = tiles.get(key(i, j));
        if (t) yield [key(i, j), t];
      }
  }

  const project = (s, x, z) => {
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
  };

  // ближайшая дорога: название и расстояние от края асфальта
  function roadAt(x, z) {
    let best = null, gap = Infinity, named = '', namedGap = 6;
    for (const [, t] of around(x, z))
      for (const s of t.roads) {
        const g = project(s, x, z) - WIDTH[s.level] / 2;
        if (g < gap) [best, gap] = [s, g];
        // рядом со съездом показываем большую улицу, а не безымянный кусок
        if (g < namedGap && data.names[s.name]) [named, namedGap] = [data.names[s.name], g];
      }
    return { name: named, gap, segment: best };
  }

  function blocked(x, z) {
    for (const [, t] of around(x, z))
      for (const h of t.houses) {
        const dx = x - h.x, dz = z - h.z;
        if (Math.abs(dx * h.cos + dz * h.sin) < h.w / 2 && Math.abs(-dx * h.sin + dz * h.cos) < h.d / 2) return true;
      }
    return false;
  }

  // где поставить машину на улице с таким названием, ближе всего к точке
  function place(name, x = 0, z = 0) {
    let best = null, dist = Infinity;
    for (const s of segments) {
      if (name && data.names[s.name] !== name) continue;
      const d = Math.hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z);
      if (d < dist && s.level < 3) [best, dist] = [s, d];
    }
    if (!best) return null;
    const heading = Math.atan2(best.bx - best.ax, best.bz - best.az);
    const off = WIDTH[best.level] / 4; // правостороннее движение
    return { x: (best.ax + best.bx) / 2 - Math.cos(heading) * off, z: (best.az + best.bz) / 2 + Math.sin(heading) * off, heading };
  }

  return { data, segments, around, roadAt, blocked, place };
}

// ---------- графика ----------
export const night = { value: 0 };
const flat = (color) => new THREE.MeshLambertMaterial({ color });
const MATS = { side: flat(0xc3cbdd), road: flat(0x353a49), line: flat(0xffd23f), dash: flat(0xf2f4fa) };

// плоские полосы дороги одним куском
function strip(out, ax, az, bx, bz, width, y, cap = true) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  if (!len) return;
  const ux = dx / len, uz = dz / len, ex = cap ? width * 0.3 : 0, nx = (-uz * width) / 2, nz = (ux * width) / 2;
  const x0 = ax - ux * ex, z0 = az - uz * ex, x1 = bx + ux * ex, z1 = bz + uz * ex;
  out.push(x0 + nx, y, z0 + nz, x1 + nx, y, z1 + nz, x1 - nx, y, z1 - nz, x0 + nx, y, z0 + nz, x1 - nx, y, z1 - nz, x0 - nx, y, z0 - nz);
}

const flatMesh = (positions, material) => {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  material.side = THREE.DoubleSide;
  return new THREE.Mesh(geo, material);
};

// дома: коробки с окнами по этажам; часть окон горит ночью
const houseGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const houseMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
houseMat.onBeforeCompile = (shader) => {
  shader.uniforms.night = night;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSize; varying vec3 vLocal; varying vec3 vFace; varying float vSeed;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vLocal = position * vSize; vFace = normal; vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float night; varying vec3 vSize; varying vec3 vLocal; varying vec3 vFace; varying float vSeed;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (abs(vFace.y) < 0.5) {
  float along = abs(vFace.x) > 0.5 ? vLocal.z : vLocal.x;
  vec2 g = vec2(along / 2.6, vLocal.y / 3.1);
  vec2 f = fract(g);
  float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.28, f.y) * step(f.y, 0.82) * step(1.0, vLocal.y);
  float lit = step(0.62, fract(sin(dot(floor(g) + vSeed * 17.0, vec2(12.9898, 78.233))) * 43758.5453));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.22, 0.36), win);
  totalEmissiveRadiance += vec3(1.0, 0.78, 0.42) * win * lit * night;
  diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(0.0, 4.0, vLocal.y));
}`);
};
const roofMat = flat(0xf3f7ff);
const PALETTE = [0xd9c6a5, 0xc98e74, 0xb7c0cf, 0xe6dfd2, 0x9fb0c4, 0xd7b28a, 0xaaa6b8, 0xcfd8c4].map((c) => new THREE.Color(c));

// модели из Blender, склеенные по материалам, чтобы рисовать сотни копий разом
function parts(name) {
  const holder = new THREE.Group();
  prop(holder, name, 0, 0, 0);
  holder.updateMatrixWorld(true);
  const byMaterial = new Map();
  holder.traverse((o) => {
    if (!o.isMesh) return;
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  return [...byMaterial].map(([material, list]) => ({ material, geometry: mergeGeometries(list) }));
}

export function createStreets(scene, city) {
  const shown = new Map();
  const models = { tree_winter: parts('tree_winter'), road_lamp: parts('road_lamp') };
  const signs = new Map();
  const sign = (text) => {
    if (!signs.has(text)) {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 80 });
      const g = canvas.getContext('2d');
      g.fillStyle = '#1747a6';
      g.fillRect(0, 0, 512, 80);
      g.strokeStyle = g.fillStyle = '#fff';
      g.lineWidth = 4;
      g.strokeRect(5, 5, 502, 70);
      g.font = 'bold 36px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 256, 42, 490);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      signs.set(text, new THREE.SpriteMaterial({ map }));
    }
    return signs.get(text);
  };

  function build(t) {
    const group = new THREE.Group();
    const side = [], road = [], line = [], dash = [], trees = [], lamps = [], named = new Set();
    for (const s of t.roads) {
      const w = WIDTH[s.level];
      strip(side, s.ax, s.az, s.bx, s.bz, w + 6, 0.02 - s.level * 0.002);
      strip(road, s.ax, s.az, s.bx, s.bz, w, 0.06 - s.level * 0.004);
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
      if (s.level < 2) strip(line, s.ax, s.az, s.bx, s.bz, 0.22, 0.075, false);
      if (s.level < 3)
        for (let k = 2; k + 3 < len; k += 9)
          for (const o of s.level < 2 ? [-w / 4, w / 4] : [0]) strip(dash, s.ax + ux * k - uz * o, s.az + uz * k + ux * o, s.ax + ux * (k + 3) - uz * o, s.az + uz * (k + 3) + ux * o, 0.16, 0.078, false);
      // деревья и фонари по обочинам, но не посреди другой дороги
      if (s.level < 3)
        for (let k = 6; k < len; k += 17)
          for (const sideOf of [-1, 1]) {
            const x = s.ax + ux * k - uz * sideOf * (w / 2 + 2), z = s.az + uz * k + ux * sideOf * (w / 2 + 2);
            if (city.roadAt(x, z).gap < 1 || city.blocked(x, z)) continue;
            if (Math.floor((s.ax + s.az + k) / 17) % 3 === 0) lamps.push([x, z, Math.atan2(uz * sideOf, -ux * sideOf)]);
            else trees.push([x, z, (x * 7 + z) % 6]);
          }
      const name = city.data.names[s.name];
      if (s.level < 3 && name && !named.has(name) && len > 25) {
        named.add(name);
        const post = new THREE.Sprite(sign(name));
        post.scale.set(9, 1.4, 1);
        post.position.set((s.ax + s.bx) / 2 - uz * (w / 2 + 2.5), 4.6, (s.az + s.bz) / 2 + ux * (w / 2 + 2.5));
        group.add(post);
      }
    }
    for (const [list, material] of [[side, MATS.side], [road, MATS.road], [line, MATS.line], [dash, MATS.dash]])
      if (list.length) group.add(flatMesh(list, material));

    const at = new THREE.Object3D();
    if (t.houses.length) {
      const walls = new THREE.InstancedMesh(houseGeo, houseMat, t.houses.length);
      const roofs = new THREE.InstancedMesh(houseGeo, roofMat, t.houses.length);
      t.houses.forEach((h, i) => {
        at.position.set(h.x, 0, h.z);
        at.rotation.set(0, -h.a, 0);
        at.scale.set(h.w, h.h, h.d);
        at.updateMatrix();
        walls.setMatrixAt(i, at.matrix);
        walls.setColorAt(i, PALETTE[Math.abs(h.x * 3 + h.z) % PALETTE.length]);
        at.position.y = h.h;
        at.scale.set(h.w + 0.5, 0.45, h.d + 0.5);
        at.updateMatrix();
        roofs.setMatrixAt(i, at.matrix);
      });
      group.add(walls, roofs);
    }
    for (const [name, list] of [['tree_winter', trees], ['road_lamp', lamps]]) {
      if (!list.length) continue;
      for (const { geometry, material } of models[name]) {
        const many = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach(([x, z, r], i) => {
          at.position.set(x, 0, z);
          at.rotation.set(0, r, 0);
          at.scale.setScalar(name === 'tree_winter' ? 1.25 : 1);
          at.updateMatrix();
          many.setMatrixAt(i, at.matrix);
        });
        group.add(many);
      }
    }
    return group;
  }

  // не больше двух новых кусков за кадр, чтобы езда не дёргалась
  function update(x, z, all = false) {
    const want = new Map(city.around(x, z, SEE));
    for (const [k, group] of shown) {
      if (want.has(k)) continue;
      scene.remove(group);
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        else if (o.isMesh) o.geometry.dispose();
      });
      shown.delete(k);
    }
    let built = 0;
    for (const [k, t] of want) {
      if (shown.has(k)) continue;
      const group = build(t);
      shown.set(k, group);
      scene.add(group);
      if (++built >= 2 && !all) break;
    }
  }
  return { update };
}

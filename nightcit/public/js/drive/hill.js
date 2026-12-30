// Гора Көк-Төбе на карте города: склоны, лес, телебашня на вершине и канатка от нижней станции.
import * as THREE from 'three';
import { shape, stockMany } from './stock.js';
import { THIN, plant } from './trees.js';
import { AIR, LAWN, air } from './season.js';

// форма горы без графики: высота в точке и куда вытолкнуть машину у подошвы
export function createSlope([tx, tz, high, ...foot]) {
  const ring = [];
  for (let i = 0; i < foot.length; i += 2) ring.push([tx + foot[i], tz + foot[i + 1]]);
  const edge = (x, z) => {
    let on = false, best = Infinity, out = null;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * k - x, pz = az + dz * k - z, d = Math.hypot(px, pz);
      if (d < best) [best, out] = [d, { x: px / (d || 1), z: pz / (d || 1), depth: d }];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) on = !on;
    }
    return on ? out : null;
  };
  const height = (x, z) => {
    const e = edge(x, z);
    if (!e) return 0;
    const k = e.depth / (e.depth + Math.max(0, Math.hypot(x - tx, z - tz) - 45)), rough = Math.sin(x * 0.031 + z * 0.017) * Math.sin(z * 0.041 - x * 0.013);
    return high * (k * k * (3 - 2 * k)) * (1 + rough * 0.13 * (1 - k)) + Math.min(1, e.depth / 30) * (1 - k) * 4;
  };
  return { ring, height, push: (x, z) => (Math.abs(x - tx) < 420 && Math.abs(z - tz) < 600 ? edge(x, z) : null) };
}

// под снегом склона — трава, осенью листва
function slopeMaterial(map) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, air);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
float roll(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roll(i), roll(i + vec2(1.0, 0.0)), f.x), mix(roll(i + vec2(0.0, 1.0)), roll(i + 1.0), f.x), f.y); }
${AIR}
${LAWN}`).replace('#include <color_fragment>', `#include <color_fragment>
if (uCover < 0.999) diffuseColor.rgb = mix(lawn(vMapUv * 14.0, vMapUv * 5.0) * (0.55 + 0.45 * vColor.g), diffuseColor.rgb, uCover);`);
  };
  return m;
}

export function createHill(scene, city, map, tower) {
  const slope = createSlope(city.data.hill), [tx, tz, high] = city.data.hill, group = new THREE.Group();
  group.position.set(tx, 0, tz);
  scene.add(group);
  // дымка тоньше, чем у домов: гору видно издалека
  const haze = (m, key) => {
    const was = m.onBeforeCompile;
    m.onBeforeCompile = (shader, r) => {
      was?.call(m, shader, r);
      shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `float thinAt = (modelMatrix * vec4(position, 1.0)).y;\n${THIN}`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const N = 44, M = 60, pos = [], uv = [], col = [], index = [], own = new Map();
  for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const x = -400 + (i / N) * 690, z = -580 + (j / M) * 1000, h = slope.height(tx + x, tz + z);
    own.set(j * (N + 1) + i, h);
    pos.push(x, h > 0 ? h : -1.5, z);
    uv.push(x / 14, z / 14);
    // на крутых склонах из-под снега видна трава и земля
    const steep = Math.abs(slope.height(tx + x + 8, tz + z) - h) + Math.abs(slope.height(tx + x, tz + z + 8) - h), bare = Math.max(0, Math.min(0.75, (steep - 4.5) / 7 + Math.sin(x * 0.09) * Math.sin(z * 0.07) * 0.3));
    col.push(1 - bare * 0.58, 1 - bare * 0.64, 1 - bare * 0.76);
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    if ([a, b, c, d].some((k) => own.get(k) > 0)) index.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(index);
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, haze(slopeMaterial(map), 'hill')));

  // высота той самой поверхности, что нарисована: по ней едут внедорожники
  const ground = (x, z) => {
    const u = ((x - tx + 400) / 690) * N, v = ((z - tz + 580) / 1000) * M, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= N || j >= M) return 0;
    const at = (a, b) => own.get(b * (N + 1) + a) || -1.5, f = u - i, g = v - j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return Math.max(0, f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g));
  };
  const woods = [], trunks = new Map(), dice = (n) => { const v = Math.sin(n * 91.7 + 11.3) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 2600; i++) {
    const x = -390 + dice(i) * 670, z = -570 + dice(i + 0.37) * 980, h = slope.height(tx + x, tz + z);
    if (h < 3 || h > high - 9 || dice(Math.floor(x / 55) * 7 + Math.floor(z / 55) * 31) < 0.28) continue;
    woods.push([['spruce', 'spruce', 'silver', 'elm', 'birch', 'pine', 'ash'][Math.floor(dice(i + 0.71) * 7)], x, z, 0.8 + dice(i + 0.13) * 0.6, h]);
    const key = `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
    trunks.set(key, [...(trunks.get(key) ?? []), { x: tx + x, z: tz + z, r: 0.28, hold: Infinity }]);
  }
  const forest = plant(woods, true);
  forest.castShadow = false;
  group.add(forest);
  tower.root.position.set(tx + 14, high - 0.1, tz + 26);
  scene.add(tower.root);

  // канатка: два троса, опоры и кабины, все видят их в одном месте
  const mark = city.data.marks.find((m) => m[0] === 'cablecar'), from = new THREE.Vector3(mark[1] - tx, 12, mark[2] - tz), to = new THREE.Vector3(-30, high + 9, -20), flat = Math.hypot(to.x - from.x, to.z - from.z), turn = Math.atan2(to.x - from.x, to.z - from.z);
  const side = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), along = (k, lane, out) => {
    out.lerpVectors(from, to, k).addScaledVector(side, lane * 3);
    out.y = 12 + (high - 3) * (k < 0.72 ? k * 0.75 : 0.54 + (k - 0.72) * 1.643) - Math.sin(((k * 6) % 1) * Math.PI) * 2.2;
    return out;
  };
  const p = new THREE.Vector3(), rope = [];
  for (const lane of [-1, 1]) for (let i = 0; i < 60; i++) rope.push(...along(i / 60, lane, p).toArray(), ...along((i + 1) / 60 - 1e-6, lane, p).toArray());
  const ropes = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rope, 3)), new THREE.LineBasicMaterial({ color: 0x20242c }));
  const spot = new THREE.Object3D(), masts = stockMany(shape('cable_mast'), 5);
  for (let i = 1; i < 6; i++) {
    along(i / 6, 0, p);
    const ground = slope.height(tx + p.x, tz + p.z);
    spot.position.set(p.x, ground, p.z);
    spot.rotation.set(0, turn, 0);
    spot.scale.set(1.15, Math.max(0.4, (p.y - ground) / 12), 1.15);
    spot.updateMatrix();
    masts.setMatrixAt(i - 1, spot.matrix);
  }
  const cabins = stockMany(shape('cable_cabin'), 12);
  cabins.frustumCulled = masts.frustumCulled = ropes.frustumCulled = false;
  group.add(ropes, masts, cabins);
  return {
    ground,
    top: { x: tx, z: tz, high },
    // стволы рядом и телебашня: в них упираются
    posts(x, z) {
      if (Math.abs(x - tx) > 420 || Math.abs(z - tz) > 620) return [];
      const i = Math.floor((x - tx) / 12), j = Math.floor((z - tz) / 12), out = [{ x: tx + 14, z: tz + 26, r: 11 }];
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push(...(trunks.get(`${i + a},${j + b}`) ?? []));
      return out;
    },
    // кабины идут одна за другой: по одному тросу вверх, по другому вниз
    update(time, x, z) {
      tower.from(Math.hypot(x - tx, z - tz));
      const near = Math.min(Math.hypot(x - tx, z - tz), Math.hypot(x - mark[1], z - mark[2])) < 2600;
      cabins.visible = ropes.visible = masts.visible = near;
      forest.visible = Math.hypot(x - tx, z - tz) < 3200;
      if (!near) return;
      for (let i = 0; i < 12; i++) {
        const k = (time / 290 + i / 12) % 1, up = k < 0.5;
        along(up ? k * 2 : 2 - k * 2, up ? 1 : -1, spot.position);
        spot.rotation.set(0, turn, 0);
        spot.scale.setScalar(1);
        spot.updateMatrix();
        cabins.setMatrixAt(i, spot.matrix);
      }
      cabins.instanceMatrix.needsUpdate = true;
    },
  };
}

// город без горы: всюду ноль, рисовать нечего
export const createFlat = () => ({ ground: () => 0, posts: () => [], update() {}, top: null });

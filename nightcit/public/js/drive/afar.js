// Город с высоты: за краем подробных кварталов — простые дома, улицы и парки. Строится понемногу вокруг вертолёта.
// Готовый подробный кусок (200 м) гасит простые дома под собой: его отметка лежит в маленькой картинке.
import * as THREE from 'three';
import { blockMaterial } from './blocks.js';
import { Houses, mesh, ribbon, unpack } from './city3d.js';

const CELL = 800, TILE = 200, N = 64, ROADS = [[26, -0.25], [19, -0.3], [13, -0.35], [8, -0.4]];

export function createAfar({ scene, city, streets }) {
  const root = Object.assign(new THREE.Group(), { name: 'afar', visible: false }), cells = new Map(), plan = new Map();
  const marks = new Uint8Array(N * N), mask = new THREE.DataTexture(marks, N, N, THREE.RedFormat);
  Object.assign(mask, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const uDone = { value: mask }, house = blockMaterial(), look = house.onBeforeCompile;
  house.customProgramCacheKey = () => 'afar-house';
  house.onBeforeCompile = (shader) => {
    look(shader);
    shader.uniforms.uDone = uDone;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tile; uniform sampler2D uDone;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nif (texture2D(uDone, (tile + 0.5) / ${N}.0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  };
  const flat = (color, n) => {
    const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 - n, polygonOffsetUnits: -4 - n * 4 });
    m.customProgramCacheKey = () => 'afar-flat';
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uDone = uDone;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDone; varying vec2 vPlace;')
        .replace('void main() {', `void main() {\nif (texture2D(uDone, (floor(vPlace / ${TILE}.0) + 0.5) / ${N}.0).r > 0.5) discard;`);
    };
    return m;
  };
  const park = flat(0xa9a79d, 0), water = flat(0x8fa6b6, 0), road = flat(0x85878b, 1);
  // земля та же, только шире
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), streets.soil.material);
  soil.geometry.attributes.uv.array.forEach((v, i, a) => (a[i] = v * 1750));
  soil.position.y = -1.2;
  root.add(soil);
  scene.add(root);

  const cellOf = (x, z) => {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    return plan.get(k) ?? plan.set(k, { houses: [], parks: [], water: [], roads: [[], [], [], []] }).get(k);
  };
  for (const b of city.data.buildings) if (b[0] || b[3]) cellOf(b[1][0] / 2, b[1][1] / 2).houses.push(b);
  for (const [name, list] of [['parks', city.data.parks], ['water', city.data.water]]) for (const p of list ?? []) cellOf(p[0] / 2, p[1] / 2)[name].push(p);
  for (const r of city.roads) for (let i = 0; i + 3 < r.pts.length; i += 2) cellOf((r.pts[i] + r.pts[i + 2]) / 2, (r.pts[i + 1] + r.pts[i + 3]) / 2).roads[r.level]?.push(r.pts.slice(i, i + 4));

  function build(c, rich) {
    const group = new THREE.Group(), least = rich > 0.9 ? 0 : rich > 0.6 ? 4 : 9, all = new Houses(), tiles = [];
    let n = 0;
    for (const [h, packed, , was] of c.houses) {
      const high = h || was;
      if (high < least || packed.length < 6) continue;
      const pts = unpack(packed), from = all.pos.length;
      let x = 0, z = 0;
      for (let i = 0; i < pts.length; i += 2) x += pts[i], z += pts[i + 1];
      all.add(pts, high, n++);
      for (let i = from; i < all.pos.length; i += 3) tiles.push((((Math.floor(x / pts.length * 2 / TILE)) % N) + N) % N, (((Math.floor(z / pts.length * 2 / TILE)) % N) + N) % N);
    }
    if (n) {
      const m = all.build(house);
      m.geometry.setAttribute('tile', new THREE.BufferAttribute(new Uint8Array(tiles), 2));
      group.add(m);
    }
    for (const [list, paint] of [[c.parks, park], [c.water, water]]) {
      const pos = [], index = [];
      for (const packed of list) {
        const pts = unpack(packed), from = pos.length / 3, ring = Array.from({ length: pts.length / 2 }, (_, i) => new THREE.Vector2(pts[i * 2], pts[i * 2 + 1]));
        for (const p of ring) pos.push(p.x, -0.6, p.y);
        for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) index.push(...t.map((i) => from + i));
      }
      if (index.length) group.add(mesh(pos, index, paint));
    }
    const pos = [], index = [];
    for (const level of rich > 0.6 ? [3, 2, 1, 0] : [2, 1, 0]) for (const pts of c.roads[level]) ribbon(pts, ...ROADS[level], pos, index);
    if (index.length) group.add(mesh(pos, index, road));
    for (const o of group.children) o.matrixAutoUpdate = false;
    return group;
  }
  const drop = (k) => {
    for (const o of cells.get(k).children) o.geometry.dispose();
    cells.get(k).removeFromParent();
    cells.delete(k);
  };
  let soon = 0;
  return {
    // reach — докуда видно, 0 — спустились: всё убрать
    update({ x, z }, reach, rich) {
      root.visible = reach > 0;
      if (!reach) return void [...cells.keys()].forEach(drop);
      soil.position.x = Math.round(x / 8) * 8;
      soil.position.z = Math.round(z / 8) * 8;
      const t = performance.now();
      if (t > soon) {
        soon = t + 250;
        marks.fill(0);
        for (const [i, j] of streets.tiles()) marks[((j % N) + N) % N * N + ((i % N) + N) % N] = 255;
        mask.needsUpdate = true;
      }
      let best = null, close = Infinity;
      for (const [k, c] of plan) {
        const [i, j] = (c.at ??= k.split(',').map(Number)), away = Math.hypot(Math.max(0, Math.abs((i + 0.5) * CELL - x) - CELL / 2), Math.max(0, Math.abs((j + 0.5) * CELL - z) - CELL / 2));
        if (cells.has(k)) away > reach + CELL * 0.6 && drop(k);
        else if (away < reach + 200 && away < close) [best, close] = [k, away];
      }
      if (best) { // по одному куску за кадр
        const group = build(plan.get(best), rich);
        cells.set(best, group);
        root.add(group);
      }
    },
  };
}

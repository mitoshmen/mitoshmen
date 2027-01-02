// Участки заведений: здание из Blender (tools/build_venues.py), парковка с разметкой, машины, ели и фонари
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARKED, bake, fuse, pulse, stockMaterial } from './stock.js';
import { festive, now } from '../astana.js';
import { plant } from './trees.js';
import { ENTRY, lot, parkedAt } from './venues.js';
import { seasonal } from './season.js';

// деревья рисуются картинками, остальные вещи склеены в один кусок
const GREEN = { tree_spruce: 'spruce', tree_birch: 'birch', tree_elm: 'elm', bush: 'hedge' };
function place(group, items) {
  const solid = items.filter(([name]) => !GREEN[name]), green = items.filter(([name]) => GREEN[name]);
  if (solid.length) group.add(Object.assign(new THREE.Mesh(bake(solid), stockMaterial), { castShadow: true }));
  if (green.length) group.add(plant(green.map(([name, x, z, , k = 1]) => [GREEN[name], x, z, k]), false, true));
}
const PAINTS = [0xe9ecf2, 0x15161c, 0x8b929e, 0x3a3d44, 0x1a2f55, 0xdfe2e6];

// подвижное на заправках: портал мойки, щётки, лапы подъёмника, пистолет — ими двигает crew.js
export const kit = {}, yards = [];
export async function createLots(scene, city, asphaltMap) {
  const files = (await Promise.all(['venues', 'station', ...(city.venues.some((v) => v.model === 'nightclub') ? ['nightclub'] : [])].map((name) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/${name}.glb`)))).map((f) => f.scene), models = new Map();
  const model = (name) => models.get(name) ?? models.set(name, fuse(files.map((f) => f.getObjectByName(`venue_${name}`)).find(Boolean))).get(name);
  // под навесом светло: всё между магазином и стелой ночью чуть светится само
  const { position, extra } = model('station').attributes;
  for (let i = 0; i < position.count; i++) if (position.getZ(i) > 6 && position.getZ(i) < 24 && position.getY(i) < 5.31 && !extra.getX(i)) extra.setX(i, 0.3);
  for (const name of ['wash_gate', 'wash_brush', 'wash_roller', 'lift_arms', 'fuel_nozzle', 'jerrycan', 'air_wrench']) kit[name] = fuse(files.map((f) => f.getObjectByName(name)).find(Boolean));
  // во вторых боксах портал и лапы стоят на месте: они часть здания
  const still = (name, x, y, z) => kit[name].clone().translate(x, y, z);
  models.set('station', mergeGeometries([model('station'), still('wash_gate', 16.725, 0, 2.4), still('wash_brush', 15, 0, 2.45), still('wash_brush', 18.45, 0, 2.45), still('wash_roller', 16.725, 2.75, 2), still('lift_arms', -16.725, 0.5, 0.9)]));
  yards.length = 0;
  const map = asphaltMap.clone();
  map.repeat.set(1, 1);
  const asphalt = new THREE.MeshLambertMaterial({ map, color: new THREE.Color(2, 1.98, 2) }), white = new THREE.MeshLambertMaterial({ color: 0xdfe3ea });
  const plaza = new THREE.MeshLambertMaterial({ map: tiles(), color: 0xe2e2e6 });
  for (const m of [asphalt, plaza]) seasonal(m, 'dry');
  // пятно света под навесом заправки: по вечерам светлеет сама площадка
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 64 }), pen = c.getContext('2d'), fade = pen.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.55, '#8c8c8c');
  fade.addColorStop(1, '#000');
  pen.scale(2, 1);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  const glow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xdfe9ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const all = [];
  for (const v of city.venues) {
    const g = new THREE.Group(), { from, to, half } = lot(v);
    g.position.set(v.x, 0, v.z);
    g.rotation.y = v.h;
    const body = new THREE.Mesh(model(v.model ?? v.id), stockMaterial);
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    const slab = (material, x1, x2, z1, z2, y) => {
      const geo = new THREE.PlaneGeometry(x2 - x1, z2 - z1).rotateX(-Math.PI / 2).translate((x1 + x2) / 2, y, (z1 + z2) / 2), { position, uv } = geo.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 8, position.getZ(i) / 8);
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    slab(plaza, -half, half, v.d / 2 - 8, from, 0.03);
    slab(asphalt, -half, half, from, to, 0.05);
    for (const s of [-1, 1]) slab(asphalt, s * (half - 6) - ENTRY / 2, s * (half - 6) + ENTRY / 2, to - 0.1, v.edge + 0.5, 0.05);
    const items = parkedAt(v).map(([x, z, r, model, paint]) => [PARKED[model], x, z, r, 1, PAINTS[paint]]), n = Math.floor((half - 7) / 2.9);
    for (const s of v.station ? [] : [-1, 1]) {
      for (let k = 0; k <= n; k++) slab(white, s * (7 + k * 2.9) - 0.06, s * (7 + k * 2.9) + 0.06, from + 0.2, from + 5, 0.065);
      items.push(['park_lamp', s * 5.4, from - 1.2], ['park_lamp', s * (half - 0.8), from - 1.2], ['bench', s * (half - 6), from - 1.6, 0], ['bin', s * (half - 7.6), from - 1.6]);
      for (let k = 0; k < 3; k++) items.push(['tree_spruce', s * (half + 3.4 + (k % 2) * 1.4), v.d / 2 + 4 - k * 11, k * 2, 0.75 + (k % 2) * 0.3]);
      items.push(['bush', s * 5, to + 3.6, s, 1.2]);
    }
    if (festive(now()) && !v.station) items.push(['ny_tree', half * 0.62, (v.d / 2 + from) / 2, 0, Math.min(0.62, (from - v.d / 2) / 8)]);
    if (v.id === 'park') for (let k = 0; k < 14; k++) items.push([k % 3 ? 'tree_spruce' : 'tree_birch', -38 + k * 5.9, -28 - (k % 2) * 4, k, 0.9 + (k % 3) * 0.15], ...(k % 2 ? [['tree_elm', (k < 7 ? -1 : 1) * (42 + (k % 4)), -24 + (k % 7) * 7, k, 0.8]] : []));
    if (v.station) {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(38, 24).rotateX(-Math.PI / 2).translate(0, 0.09, 16.5), glow);
      pool.onBeforeRender = () => { glow.opacity = pulse.night.value * 0.75; };
      g.add(pool);
    }
    if (v.station) {
      const part = (name) => g.children[g.add(Object.assign(new THREE.Mesh(kit[name], stockMaterial), { castShadow: true, receiveShadow: true })).children.length - 1];
      const yard = { v, gate: part('wash_gate'), brushes: [part('wash_brush'), part('wash_brush'), part('wash_roller')], arms: part('lift_arms') }, all = [yard.gate, ...yard.brushes, yard.arms];
      yard.move = () => all.forEach((o) => (o.updateMatrix(), o.matrixWorld.multiplyMatrices(g.matrixWorld, o.matrix)));
      yard.rest = () => {
        yard.gate.position.set(10.675, 0, 2.4);
        yard.brushes.forEach((o, k) => o.position.set(10.675 + [-1.72, 1.72, 0][k], k < 2 ? 0 : 2.75, k < 2 ? 2.45 : 2));
        yard.arms.position.set(-10.675, 0.2, 0.9);
        yard.move();
      };
      yards.push(yard);
    }
    if (v.station) for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) items.push(['tree_spruce', s * (half + 3 + (k % 2) * 1.2), 4 - k * 6, k, 0.7 + k * 0.1]);
      items.push(['bush', s * 5, to + 3.4, s, 1.1], ['bin', s * 2.2, v.d / 2 + 0.6]);
    }
    place(g, items);
    scene.add(g);
    if (v.station) yards.at(-1).rest();
    g.updateMatrixWorld(true);
    g.traverse((o) => (o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false)); // участки никуда не едут
    all.push(g);
  }
  return all; // за туманом их прячет streets.update
}

// Площади вокруг известных зданий: плитка, фонари, скамейки, ели и кусты
function tiles() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d');
  g.fillStyle = '#8f939c';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
    const tone = 176 + ((i * 7 + k * 11) % 5) * 9;
    g.fillStyle = `rgb(${tone},${tone + 2},${tone + 7})`;
    g.fillRect(i * 32 + 1, k * 32 + 1, 30, 30);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && cross(out.at(-2), out.at(-1), q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}
// отступить от выпуклого контура наружу на d метров, углы срезаны
const spread = (ring, d) => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = ((b[1] - a[1]) / len) * d, nz = (-(b[0] - a[0]) / len) * d;
  return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz]];
});

export function createSquares(city) {
  const paving = seasonal(new THREE.MeshLambertMaterial({ map: tiles() }), 'dry');
  return (name, x, z) => {
    const group = new THREE.Group();
    let ring = null;
    for (const [, t] of city.around(x, z, 1)) for (const h of t.houses) {
      if (h.h || h.kind === 9 || h.venue || Math.hypot(h.x - x, h.z - z) > 70) continue;
      ring = [...(ring ?? []), ...Array.from({ length: h.pts.length / 2 }, (_, i) => [h.pts[i * 2] - x, h.pts[i * 2 + 1] - z])];
    }
    ring = hull(ring ?? [[-7, -7], [7, -7], [7, 7], [-7, 7]]);
    const edge = spread(ring, 11), shape = new THREE.Shape(edge.map(([a, b]) => new THREE.Vector2(a, -b)));
    const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), { position, uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 4, position.getZ(i) / 4);
    const floor = new THREE.Mesh(geo, paving);
    floor.position.y = name === 'esentai' ? 0.031 : 0.025; // площади башни и молла заходят друг на друга
    floor.receiveShadow = true;
    const items = [], line = spread(ring, 9.4);
    let run = 0, tree = !festive(now()) || !['akimat', 'opera', 'palace', 'auezov', 'residence', 'nbank', 'tvstudio', 'kazakhstan'].includes(name);
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      for (let d = 3; d < len - 2; d += 6.5) {
        const px = a[0] + ux * d, pz = a[1] + uz * d;
        if (city.roadAt(x + px, z + pz).gap < 2.5 || city.blocked(x + px, z + pz)) continue;
        if (!tree && d > len * 0.3 && city.roadAt(x + px, z + pz).gap > 5) {
          items.push(['ny_tree', px, pz, 0, 0.62]);
          tree = true;
          continue;
        }
        const face = Math.atan2(uz, -ux), kind = ['park_lamp', 'bush', 'bench', 'flowerbed', 'tree_spruce', 'park_lamp', 'flowerbed', 'bench', 'tree_birch'][run++ % 9];
        items.push([kind, px, pz, kind === 'bench' ? face + Math.PI : kind === 'flowerbed' ? face : run, kind.startsWith('tree') ? 0.62 : 1]);
      }
    });
    group.add(floor);
    if (items.length) place(group, items);
    return group;
  };
}

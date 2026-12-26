// Участки заведений: здание из Blender (tools/build_venues.py), парковка с разметкой, машины, ели и фонари
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bake, fuse, stockMaterial } from './stock.js';
import { ENTRY, lot } from './venues.js';

const PAINTS = [0xe9ecf2, 0x15161c, 0x8b929e, 0x7d1a22, 0x1d3f7a, 0xc9c2b2];

export async function createLots(scene, city, asphaltMap) {
  const { scene: file } = await new GLTFLoader().loadAsync('models/venues.glb');
  const map = asphaltMap.clone();
  map.repeat.set(1, 1);
  const asphalt = new THREE.MeshLambertMaterial({ map, color: new THREE.Color(1.9, 1.95, 2.1) }), white = new THREE.MeshLambertMaterial({ color: 0xdfe3ea });
  const plaza = new THREE.MeshLambertMaterial({ color: 0xa9adb6 });
  for (const v of city.venues) {
    const g = new THREE.Group(), { from, to, half } = lot(v);
    g.position.set(v.x, 0, v.z);
    g.rotation.y = v.h;
    const body = new THREE.Mesh(fuse(file.getObjectByName(`venue_${v.id}`)), stockMaterial);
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
    const items = [], n = Math.floor((half - 7) / 2.9);
    for (const s of [-1, 1]) {
      for (let k = 0; k <= n; k++) slab(white, s * (7 + k * 2.9) - 0.06, s * (7 + k * 2.9) + 0.06, from + 0.2, from + 5, 0.065);
      for (let k = 0; k < n; k++) {
        const roll = Math.abs(Math.sin(v.x + k * 7.7 + s * 3.1) * 997) % 1;
        if (roll > 0.62) continue;
        items.push([['parked_a', 'parked_b', 'parked_c'][Math.floor(roll * 31) % 3], s * (8.45 + k * 2.9), from + 2.7, roll < 0.3 ? 0 : Math.PI, 1, PAINTS[Math.floor(roll * 97) % PAINTS.length]]);
      }
      items.push(['park_lamp', s * 5.4, from - 1.2], ['park_lamp', s * (half - 0.8), from - 1.2], ['bench', s * (half - 6), from - 1.6, 0], ['bin', s * (half - 7.6), from - 1.6]);
      for (let k = 0; k < 3; k++) items.push(['tree_spruce', s * (half + 3.4 + (k % 2) * 1.4), v.d / 2 + 4 - k * 11, k * 2, 0.75 + (k % 2) * 0.3]);
      items.push([v.id === 'park' ? 'tree_birch' : 'tree_ash', s * 5, to + 3.6, s, 0.7]);
    }
    if (v.id === 'park') for (let k = 0; k < 14; k++) items.push([k % 3 ? 'tree_spruce' : 'tree_birch', -38 + k * 5.9, -28 - (k % 2) * 4, k, 0.9 + (k % 3) * 0.15], ...(k % 2 ? [['tree_elm', (k < 7 ? -1 : 1) * (42 + (k % 4)), -24 + (k % 7) * 7, k, 0.8]] : []));
    const things = new THREE.Mesh(bake(items), stockMaterial);
    things.castShadow = true;
    g.add(things);
    scene.add(g);
  }
}

// Городской автобус: модель из roadside.glb, огни и табло с номером. Ездит как бот, у остановок стоит.
import * as THREE from 'three';
import { BRAKE, HEAD, LEFT, RIGHT } from './carmodel.js';
import { bake, stockMaterial } from './stock.js';

const bodies = new Map(), boards = new Map();
const lampGeo = new THREE.PlaneGeometry(0.2, 0.2), amber = new THREE.MeshBasicMaterial({ color: 0xffa01e, toneMapped: false }), red = new THREE.MeshBasicMaterial({ color: 0xff2a22, toneMapped: false }), cold = new THREE.MeshBasicMaterial({ color: 0xe8f2ff, toneMapped: false });
const boardGeo = new THREE.PlaneGeometry(1.7, 0.24);
export const BUS = { nose: 5.95, tail: -5.95, x: 1.27, pipe: 0.9 };

function board(number) {
  if (!boards.has(number)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 36 }), g = canvas.getContext('2d');
    g.fillStyle = '#0b0c10';
    g.fillRect(0, 0, 256, 36);
    g.fillStyle = '#ffb428';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 30px ui-monospace, monospace';
    g.fillText(`№ ${number}`, 128, 19);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    boards.set(number, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  }
  return boards.get(number);
}

export function makeBus(color, number) {
  if (!bodies.has(color)) bodies.set(color, bake([['bus', 0, 0, 0, 1, color]]));
  const root = Object.assign(new THREE.Group(), { name: 'bus' }), mesh = new THREE.Mesh(bodies.get(color), stockMaterial);
  mesh.castShadow = true;
  root.add(mesh);
  const lamp = (material, x, y, z) => {
    const o = new THREE.Mesh(lampGeo, material);
    o.position.set(x, y, z);
    o.rotation.y = z > 0 ? 0 : Math.PI;
    o.visible = false;
    root.add(o);
    return o;
  };
  const sign = new THREE.Mesh(boardGeo, board(number));
  sign.position.set(0, 2.62, 5.96);
  root.add(sign);
  const both = (material, y, z) => [-1, 1].map((k) => lamp(material, k * 1.06, y, z));
  const head = both(cold, 0.82, 5.97), stop = both(red, 1.1, -5.97), turn = [1, -1].map((k) => [lamp(amber, k * 1.12, 1.08, 5.97), lamp(amber, k * 1.08, 1.42, -5.97)]);
  return {
    root, kind: 'bus', roll() {},
    lights(mask, blink) {
      for (const o of head) o.visible = !!(mask & HEAD);
      for (const o of stop) o.visible = !!(mask & BRAKE);
      [LEFT, RIGHT].forEach((bit, i) => turn[i].forEach((o) => (o.visible = !!(mask & bit) && blink)));
    },
  };
}

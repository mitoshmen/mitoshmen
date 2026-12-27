// Городской автобус: модель из details.glb, огни и табло с номером. Ездит как бот, у остановок стоит.
import * as THREE from 'three';
import { BRAKE, HEAD, LEFT, RIGHT } from './carmodel.js';
import { cardGeometry, glow } from './lamps.js';
import { bake, shape, stockMaterial } from './stock.js';

const bodies = new Map(), boards = new Map();
const lampGeo = new THREE.CircleGeometry(0.08, 14), amber = new THREE.MeshBasicMaterial({ color: 0xffa01e, toneMapped: false }), red = new THREE.MeshBasicMaterial({ color: 0xff2a22, toneMapped: false }), cold = new THREE.MeshBasicMaterial({ color: 0xe8f2ff, toneMapped: false });
const boardGeo = new THREE.PlaneGeometry(1.7, 0.23);
// сияние: [точка, точка, куда светит, радиус, сила]
const dots = (list) => cardGeometry(list.map(([x, y, z, r]) => [[x, y, z + Math.sign(z) * 0.03], [x + 0.01, y, z + Math.sign(z) * 0.03], [0, 0, Math.sign(z)], r, 1]));
const BUS_GLOW = { head: dots([[0.78, 0.82, 6, 0.55], [-0.78, 0.82, 6, 0.55]]), stop: dots([[1.06, 1.1, -6, 0.36], [-1.06, 1.1, -6, 0.36]]), left: dots([[1.09, 0.82, 5.92, 0.32], [1.06, 1.42, -6, 0.32]]), right: dots([[-1.09, 0.82, 5.92, 0.32], [-1.06, 1.42, -6, 0.32]]) };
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
  // оси крутятся отдельно, передняя ещё и поворачивает
  const axles = [3.15, -2.75].map((z) => {
    const axle = new THREE.Mesh(shape('bus_axle'), stockMaterial);
    axle.position.set(0, 0.5, z);
    axle.rotation.order = 'YXZ';
    root.add(axle);
    return axle;
  });
  const lamp = (material, x, y, z) => {
    const o = new THREE.Mesh(lampGeo, material);
    o.position.set(x, y, z);
    o.rotation.y = z > 0 ? 0 : Math.PI;
    o.visible = false;
    root.add(o);
    return o;
  };
  const sign = new THREE.Mesh(boardGeo, board(number));
  sign.position.set(0, 2.6, 5.845);
  sign.rotation.x = -0.12;
  root.add(sign);
  const both = (material, x, y, z) => [-1, 1].map((k) => lamp(material, k * x, y, z));
  const head = both(cold, 0.78, 0.82, 5.985), stop = both(red, 1.06, 1.1, -5.985), turn = [1, -1].map((k) => [lamp(amber, k * 1.09, 0.82, 5.9), lamp(amber, k * 1.06, 1.42, -5.985)]);
  const shine = { head: BUS_GLOW.head, stop: BUS_GLOW.stop, left: BUS_GLOW.left, right: BUS_GLOW.right };
  for (const k of Object.keys(shine)) root.add((shine[k] = glow(k === 'left' || k === 'right' ? 'turn' : k, shine[k], { bulb: true })));
  return {
    root, kind: 'bus', roll(moved, steer) {
      for (const axle of axles) axle.rotation.x += moved / 0.5;
      axles[0].rotation.y = -Math.max(-0.5, Math.min(0.5, steer)) * 0.8;
    },
    lights(mask, night, blink) {
      for (const o of head) o.visible = !!(mask & HEAD);
      for (const o of stop) o.visible = !!(mask & BRAKE);
      [LEFT, RIGHT].forEach((bit, i) => turn[i].forEach((o) => (o.visible = !!(mask & bit) && blink)));
      shine.head.visible = !!(mask & HEAD) && night > 0.15;
      shine.stop.visible = !!(mask & BRAKE);
      shine.left.visible = !!(mask & LEFT);
      shine.right.visible = !!(mask & RIGHT);
    },
  };
}

// Машина на экране: кузов из Blender, колёса, фары, поворотники, номер и тень
import * as THREE from 'three';
import { prop } from '../props.js';
import { CARS } from './physics.js';
import { glowTexture } from './streets.js';

export const LEFT = 1, RIGHT = 2, HEAD = 4, BRAKE = 8, BACK = 16; // огни одним числом: так они уходят по сети
export const FIT = {
  barys: { x: 0.8, front: 1.5, rear: -1.45, wheel: 1, eye: [0.38, 1.1, 0.12], nose: 2.42, tail: -2.42, lampY: 0.67, lampX: 0.66, backY: 0.86, plate: [0.47, 0.62] },
  tulpar: { x: 0.84, front: 1.46, rear: -1.42, wheel: 1.12, eye: [0.4, 1.5, 0.1], nose: 2.42, tail: -2.4, lampY: 0.92, lampX: 0.72, backY: 0.95, plate: [0.62, 0.86] },
  sunqar: { x: 0.73, front: 1.38, rear: -1.32, wheel: 0.93, eye: [0.35, 1.08, 0.08], nose: 2.3, tail: -2.3, lampY: 0.69, lampX: 0.56, backY: 0.74, plate: [0.47, 0.62] },
  samal: { x: 0.74, front: 1.25, rear: -1.22, wheel: 0.92, eye: [0.35, 1.18, 0.1], nose: 2.0, tail: -1.98, lampY: 0.76, lampX: 0.6, backY: 0.88, plate: [0.52, 0.64] },
};

const GLOW = { headlight: [HEAD, 0xf4f8ff, 2.4], taillight: [BRAKE, 0xff1a1a, 2.6], indicator_l: [LEFT, 0xff8a14, 3], indicator_r: [RIGHT, 0xff8a14, 3], reverse_light: [BACK, 0xffffff, 2] };
const cache = new Map();
// погашенная, горящая и (для красных фонарей) вполнакала — по одному материалу на всех
function lampMaterial(source, power) {
  const k = `${source.name}:${power}`;
  if (!cache.has(k)) {
    const m = source.clone();
    const [, color, bright] = GLOW[source.name];
    m.emissive.setHex(color);
    m.emissiveIntensity = power * bright;
    cache.set(k, m);
  }
  return cache.get(k);
}
function paintMaterial(source, color) {
  const k = `paint:${color}`;
  if (!cache.has(k)) cache.set(k, Object.assign(source.clone(), { color: new THREE.Color(color), metalness: 0.45, roughness: 0.22, envMapIntensity: 1.1 }));
  return cache.get(k);
}

const plates = new Map();
function plateMaterial(text) {
  if (!plates.has(text)) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 56 });
    const g = canvas.getContext('2d');
    g.fillStyle = '#f7f7f2';
    g.fillRect(0, 0, 256, 56);
    g.strokeStyle = g.fillStyle = '#15161c';
    g.lineWidth = 3;
    g.strokeRect(3, 3, 250, 50);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = 'bold 36px system-ui, sans-serif';
    g.fillText(text, 146, 31, 200);
    g.fillStyle = '#1597a5';
    g.fillRect(9, 10, 28, 16);
    g.fillStyle = '#15161c';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText('NC', 23, 40);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    plates.set(text, new THREE.MeshLambertMaterial({ map }));
  }
  return plates.get(text);
}
const plateGeo = new THREE.PlaneGeometry(0.52, 0.114);

let shared = null;
function common() {
  if (shared) return shared;
  const glow = glowTexture();
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 128 });
  const g = canvas.getContext('2d');
  g.filter = 'blur(7px)';
  g.fillStyle = '#000';
  g.fillRect(14, 16, 36, 96);
  const sprite = (color) => new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  return (shared = {
    shadow: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.6, depthWrite: false }),
    shadowGeo: new THREE.PlaneGeometry(3.2, 6.6).rotateX(-Math.PI / 2),
    beam: new THREE.MeshBasicMaterial({ map: glow, color: 0x8d8468, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
    beamGeo: new THREE.PlaneGeometry(7, 17).rotateX(-Math.PI / 2),
    head: sprite(0xdfe9ff), tail: sprite(0xb00a0a), stop: sprite(0xff2a2a), turn: sprite(0xff8a14),
  });
}

export function makeCar(kind, color, { full = false, plate = 'KZ 777' } = {}) {
  const root = new THREE.Group(), body = new THREE.Group(), fit = FIT[kind], use = common();
  prop(body, CARS[kind].model, 0, 0, 0);
  const lamps = [];
  body.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'paint') o.material = paintMaterial(o.material, color);
    else if (GLOW[o.material.name]) lamps.push({ mesh: o, source: o.material, power: -1 });
  });
  for (const [z, y, ry] of [[fit.nose + 0.085, fit.plate[0], 0], [fit.tail - 0.085, fit.plate[1], Math.PI]]) {
    const p = new THREE.Mesh(plateGeo, plateMaterial(plate));
    p.position.set(0, y, z);
    p.rotation.y = ry;
    body.add(p);
  }
  root.add(body);
  const shadow = new THREE.Mesh(use.shadowGeo, use.shadow);
  shadow.position.y = 0.1;
  root.add(shadow);
  const beam = new THREE.Mesh(use.beamGeo, use.beam);
  beam.position.set(0, 0.12, fit.nose + 7.5);
  beam.visible = false;
  if (!full) root.add(beam);

  const wheels = [[1, fit.front], [-1, fit.front], [1, fit.rear], [-1, fit.rear]].map(([side, z]) => {
    const hub = new THREE.Group();
    hub.position.set(side * fit.x, 0.352 * fit.wheel, z);
    const spin = prop(hub, full ? 'wheel' : 'wheel_lo', 0, 0, 0, 0, fit.wheel);
    root.add(hub);
    return { hub, spin, front: z > 0 };
  });

  // сияние вокруг ламп
  const halo = (material, x, y, z, size) => {
    const s = new THREE.Sprite(material);
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    s.visible = false;
    body.add(s);
    return s;
  };
  const both = (material, y, z, size) => [-1, 1].map((s) => halo(material, s * fit.lampX, y, z, size));
  const halos = { head: both(use.head, fit.lampY, fit.nose + 0.12, 1.1), tail: both(use.tail, fit.backY, fit.tail - 0.12, 0.9), stop: both(use.stop, fit.backY, fit.tail - 0.14, 0.9) };
  const turns = [LEFT, RIGHT].map((bit, i) => [bit, [halo(use.turn, (i ? -1 : 1) * (fit.lampX + 0.12), fit.lampY, fit.nose, 0.5), halo(use.turn, (i ? -1 : 1) * (fit.lampX + 0.06), fit.backY - 0.08, fit.tail - 0.14, 0.5)]]);

  return {
    root, body, wheels, kind,
    // mask — что включено; blink — сейчас ли фаза, когда поворотники горят
    lights(mask, blink, night) {
      for (const l of lamps) {
        const [bit] = GLOW[l.source.name];
        const turn = bit === LEFT || bit === RIGHT;
        let power = mask & bit && (!turn || blink) ? 1 : 0;
        if (bit === BRAKE && !power && mask & HEAD) power = 0.3;
        if (l.power !== power) l.mesh.material = lampMaterial(l.source, (l.power = power));
      }
      const on = (list, v) => list.forEach((s) => (s.visible = v));
      const lit = !!(mask & HEAD);
      on(halos.head, lit && night > 0.15);
      on(halos.tail, lit && night > 0.15 && !(mask & BRAKE));
      on(halos.stop, !!(mask & BRAKE));
      for (const [bit, list] of turns) on(list, !!(mask & bit) && blink);
      beam.visible = lit && night > 0.3;
    },
    roll(distance, steer) {
      for (const w of wheels) {
        w.spin.rotation.x += distance / (0.352 * fit.wheel);
        if (w.front) w.hub.rotation.y = -steer * 0.5;
      }
    },
  };
}

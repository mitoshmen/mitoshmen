// Event Bar: зал из Blender, бармен, официант, гости. Модель грузится, только когда к нему подъехали.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { animate, makeAvatar } from '../avatar.js';
import { benches, collide, grain } from '../kit.js';
import { reflections } from '../props.js';
import { waiter } from './club.js';
import { EVENTBAR, LANE, SEATS, SOLIDS, TABLES, TAP, place } from './eventbar-plan.js';

const seat = (table, chair) => 12 + table * 4 + chair;
// имя, внешность, место [x, y] или номер стула, куда лицом, сидит ли, на сцене ли
const PEOPLE = [
  ['Бармен Тимур', { g: 0, outfit: 1, hair: 0, hairColor: 0, skin: 1, color: 0x1d1f24 }, [-9.75, 8.2], 90, false],
  ['Пианист Ерлан', { g: 0, outfit: 1, hair: 1, hairColor: 0, skin: 1, color: 0x23242c }, [-2.24, 14.43], 200, true, true],
  ['Гостья', { g: 1, outfit: 1, hair: 2, hairColor: 1, skin: 0, color: 0xa8324a }, seat(3, 0), 0, true],
  ['Гость', { g: 0, outfit: 0, hair: 2, hairColor: 0, skin: 2, color: 0x2c4a6e }, seat(3, 2), 0, true],
  ['Ведущая Айгерім', { g: 1, outfit: 1, hair: 1, hairColor: 0, skin: 1, color: 0xd8b25a }, [0.6, 15.35], 0, false, true],
  ['Гостья', { g: 1, outfit: 0, hair: 0, hairColor: 2, skin: 1, color: 0x2f7a63 }, 5, 0, true],
  ['Гость', { g: 0, outfit: 1, hair: 0, hairColor: 1, skin: 1, color: 0x6a6f7c }, 7, 0, true],
  ['Гардеробщица', { g: 1, outfit: 1, hair: 0, hairColor: 3, skin: 0, color: 0x2b3150 }, [-5.6, 0.98], 180, false],
];

export function createEventbar({ scene, world, weak }) {
  const root = new THREE.Group(), people = [], origin = place(0, 0), k = EVENTBAR.scale;
  let loading = null, open = false, backdrop = null, server = null, serve = null;
  root.position.set(origin.x, 0, origin.z);
  root.scale.setScalar(k);
  root.visible = false;
  for (const [x1, y1, x2, y2, h] of SOLIDS) {
    const a = place(x1, y1), b = place(x2, y2);
    collide((a.x + b.x) / 2, (a.z + b.z) / 2, b.x - a.x, a.z - b.z, h * k);
  }
  benches.push(...SEATS);

  function look(m, looks) {
    if (looks.has(m.name)) return looks.get(m.name);
    let out;
    if (m.name.startsWith('glow_')) {
      out = new THREE.MeshBasicMaterial({ color: m.color, fog: false });
      if (m.name === 'glow_wall') backdrop = out;
    } else if (['gold', 'steel', 'glass', 'mirror', 'lacquer', 'marble_black'].includes(m.name)) {
      out = m.clone();
      Object.assign(out, { envMap: reflections, envMapIntensity: { glass: 0.3, lacquer: 0.35, marble_black: 0.4 }[m.name] ?? 0.8, vertexColors: true });
      if (m.transparent) out.depthWrite = false;
    } else {
      out = new THREE.MeshLambertMaterial({ color: m.color, vertexColors: true });
      out.color.multiply(new THREE.Color(1.5, 1.22, 0.94)); // тёплый свет люстр
      grain(out);
    }
    out.name = m.name;
    looks.set(m.name, out);
    return out;
  }
  const load = () => (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/eventbar.glb').then(({ scene: file }) => {
    const looks = new Map();
    file.traverse((o) => {
      if (!o.isMesh) return;
      o.material = look(o.material, looks);
      if (o.material.transparent) o.renderOrder = 2;
    });
    root.add(file);
    scene.add(root);
  }).catch((e) => {
    loading = null;
    throw e;
  }));

  function crowd() {
    if (people.length) return;
    for (const [name, face, at, turn, sit, up] of weak() ? PEOPLE.slice(0, 4) : PEOPLE) {
      const a = makeAvatar(name, { hat: false, ...face }), spot = Array.isArray(at) ? { ...place(...at), ry: (turn * Math.PI) / 180, y: up ? EVENTBAR.stage : 0 } : SEATS[at];
      a.root.position.set(spot.x, spot.y, spot.z);
      a.root.rotation.y = spot.ry;
      scene.add(a.root);
      people.push({ a, sit, spot });
    }
    const point = ({ x, z }) => new THREE.Vector3(x, 0, z);
    server = waiter(scene, 'Официант Санжар', { g: 0, outfit: 1, hair: 0, hairColor: 0, skin: 1, color: 0xe9e5dc, hat: false }, LANE.map(point), point(TAP), (fn) => { serve = fn; }); // город стоит, пока гость внутри, поэтому шагами управляет бар
  }
  return {
    load,
    get open() { return open; },
    order: (o) => server?.order(o),
    async enter() {
      await load();
      crowd();
      open = root.visible = true;
      for (const p of people) p.a.root.visible = true;
      const { x, z, w, d } = EVENTBAR;
      world.away({ x, y: 0, z }, [x - w / 2 - 1, z - d / 2 - 1, x + w / 2 + 1, z + d / 2 + 2], true); // свет ламп от часа не зависит
      world.dim(0.8, 0.3);
    },
    leave() {
      if (!open) return;
      open = root.visible = false;
      for (const p of people) p.a.root.visible = false;
      server?.hide();
      world.away(null);
      world.dim(1, 1);
    },
    // раз в кадр, пока гость внутри
    frame(dt, t, camera) {
      if (!open) return;
      serve?.(t, camera);
      for (const p of people) animate(p.a, t + p.spot.x, dt, false, p.sit);
      backdrop?.color.setHSL(0.86 + Math.sin(t * 0.25) * 0.09, 0.55, 0.1 + Math.sin(t * 0.7) * 0.02); // экран за сценой медленно меняет цвет
    },
  };
}

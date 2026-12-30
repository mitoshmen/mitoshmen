// Упражнение: человек и подвижные части тренажёра идут по одной записи (tools/build_moves.py).
// Движения — 3D Exercise Library, скелет у неё тот же, что у людей игры.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SCALE } from './plan.js';

const SIZE = [0.95, 0.93]; // как в tools/build_halls.py
let data = null, kit = null, loading = null;
const numbers = (text, scale) => {
  const raw = atob(text), bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(bytes.buffer), (v) => v / scale);
};
function open(m) { // записи распаковываем, только когда они нужны
  if (m.ready) return m;
  Object.assign(m, { ready: true, hips: numbers(m.hips, 8000), body: numbers(m.body, 32767), hand: numbers(m.hand, 32767) });
  for (const p of Object.values(m.parts)) Object.assign(p, { q: numbers(p.q, 32767), t: numbers(p.t, 8000), s: numbers(p.s, 8000) });
  return m;
}
export const loadMoves = () => (loading ??= Promise.all([
  fetch('models/halls/moves.json').then((r) => r.json()), new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/halls/gymkit.glb'),
]).then(([d, g]) => {
  data = d;
  kit = new Map(g.scene.children.map((o) => [o.userData.name ?? o.name, o]));
}).catch((e) => {
  loading = null;
  throw e;
}));

const a = new THREE.Quaternion(), b = new THREE.Quaternion(), u = new THREE.Vector3(), v = new THREE.Vector3();
const spin = (list, i, j, k, out) => out.slerpQuaternions(a.fromArray(list, i * 4), b.fromArray(list, j * 4), k);
const slide = (list, i, j, k, out) => out.lerpVectors(u.fromArray(list, i * 3), v.fromArray(list, j * 3), k);

export function createDrill(name, who, spot, looks) {
  let m = open(data.moves[name][who]), time = Math.random() * m.T, bones = null, person = null, before = [];
  const parts = new THREE.Group(), pieces = [], home = who;
  parts.position.set(spot.x, 0, spot.z);
  parts.rotation.y = spot.ry;
  parts.scale.setScalar(SCALE * SIZE[who]);
  const paint = looks.get('kit') ?? new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  looks.set('kit', paint);
  for (const part of Object.keys(m.parts)) {
    const found = kit.get(`${name}|${who}|${part}`);
    if (!found) continue;
    const holder = new THREE.Group(), mesh = found.clone();
    mesh.traverse((o) => { if (o.isMesh) o.material = paint; });
    holder.add(mesh);
    parts.add(holder);
    pieces.push([holder, part]);
  }
  const pose = () => {
    const f = ((time % m.T) / m.T) * m.n, i = Math.floor(f) % m.n, j = (i + 1) % m.n, k = f - Math.floor(f);
    for (const [o, part] of pieces) {
      const p = m.parts[part];
      if (!p) continue;
      // лента дорожки прыгает в начало: между такими кадрами не скользим
      const jump = Math.hypot(p.t[i * 3] - p.t[j * 3], p.t[i * 3 + 1] - p.t[j * 3 + 1], p.t[i * 3 + 2] - p.t[j * 3 + 2]) > 0.45 ? 0 : k;
      spin(p.q, i, j, jump, o.quaternion);
      slide(p.t, i, j, jump, o.position);
      slide(p.s, i, j, jump, o.scale);
    }
    if (!bones) return;
    slide(m.hips, i, j, k, bones[0].position);
    bones.forEach((bone, n) => bone && spin(m.body, n * m.n + i, n * m.n + j, k, bone.quaternion));
  };
  const take = (avatar) => {
    person = avatar;
    before = [...data.bones, ...data.fingers].map((n) => avatar.rig.getObjectByName(n)).filter(Boolean).map((o) => [o, o.quaternion.clone(), o.position.clone()]);
    bones = data.bones.map((n) => avatar.rig.getObjectByName(n));
    data.fingers.forEach((n, i) => avatar.rig.getObjectByName(n)?.quaternion.fromArray(m.hand, i * 4));
  };
  pose();
  return {
    name, spot, parts, busy: false, guest: null,
    get long() { return m.T; },
    // занимается посетитель зала
    join(avatar) {
      this.guest = avatar;
      avatar.root.position.set(spot.x, 0, spot.z);
      avatar.root.rotation.y = spot.ry;
      take(avatar);
    },
    borrow() { time = 0; },
    release() {
      for (const [o, q, p] of before) { // поза, какой была до упражнения
        o.quaternion.copy(q);
        o.position.copy(p);
      }
      bones = person = null;
      m = open(data.moves[name][home]);
    },
    frame(dt, player) {
      if (player && person !== player) {
        m = open(data.moves[name][player.woman ? 1 : 0]);
        take(player);
      }
      if (!bones) return;
      time += dt;
      pose();
    },
  };
}

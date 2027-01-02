// Лошадь, мотоцикл и вертолёт на улице: модели, седок в седле, камера и звук копыт. Ход считает mounts.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { act } from '../avatar.js';
import { MOUNTS } from '../mounts.js';

const files = {};
const load = (kind) => (files[kind] ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`models/mounts/${kind}.glb`).catch((e) => { delete files[kind]; throw e; }));
// где сидят (таз), куда ставят стопы и чем держатся: точки модели, x — влево, z — вперёд; lean — насколько наклонён вперёд
const SEATS = {
  horse: { seat: [0, 1.73, 0.01], lean: 0.04, feet: [[0.39, 1.03, 0.07], [-0.39, 1.03, 0.07]], hands: [[0.08, 2.03, 0.36], [-0.08, 2.03, 0.36]], knee: [0.75, 0.2, 0.9], eye: [0, 2.52, 0.14] },
  moto: { seat: [0, 0.93, -0.1], lean: 0.42, feet: [[0.2, 0.44, -0.16], [-0.2, 0.44, -0.16]], hands: [[0.33, 1.13, 0.44], [-0.33, 1.13, 0.44]], knee: [0.5, 0.35, 1], eye: [0, 1.62, 0.26] },
  heli: { seat: [0.4, 1.16, 0.66], lean: -0.1, feet: [[0.52, 0.9, 1.22], [0.3, 0.9, 1.22]], hands: [[0.64, 1.16, 0.96], [0.4, 1.31, 1.1]], knee: [0.3, 1, 0.5], eye: [0.4, 1.9, 0.72] },
};
const GAITS = [['Idle', 0, 1], ['Walk', 1.7, 0.25], ['Trot', 3.9, 2.6], ['Gallop', 11, 6.2]]; // движение, его скорость, с какой скорости
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler();

// повернуть кость так, чтобы точка tip смотрела на goal
function aim(bone, tip, goal) {
  bone.getWorldPosition(v1);
  v2.copy(tip).sub(v1).normalize();
  v3.copy(goal).sub(v1).normalize();
  q1.setFromUnitVectors(v2, v3);
  bone.getWorldQuaternion(q2);
  bone.parent.getWorldQuaternion(q3).invert();
  bone.quaternion.copy(q3.multiply(q1.multiply(q2)));
  bone.updateWorldMatrix(false, true);
}
// нога или рука: сустав сгибается в сторону pole, конец ложится на goal
function limb(top, mid, end, goal, pole) {
  const a = top.getWorldPosition(new THREE.Vector3()), b = mid.getWorldPosition(new THREE.Vector3()), c = end.getWorldPosition(new THREE.Vector3());
  const la = a.distanceTo(b), lb = b.distanceTo(c), to = v4.copy(goal).sub(a), d = Math.min(to.length(), (la + lb) * 0.995);
  to.normalize();
  const x = (la * la - lb * lb + d * d) / (2 * d), y = Math.sqrt(Math.max(0, la * la - x * x));
  const side = v5.copy(pole).addScaledVector(to, -pole.dot(to)).normalize();
  const joint = new THREE.Vector3().copy(a).addScaledVector(to, x).addScaledVector(side, y), tip = new THREE.Vector3().copy(a).addScaledVector(to, d);
  aim(top, b, joint);
  aim(mid, end.getWorldPosition(c), tip);
}

/** Седок: man — персонаж, mount — то, на чём он сидит */
function astride(man, mount, dt) {
  const s = SEATS[mount.kind], frame = mount.frame();
  man.bones ??= Object.fromEntries(['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'].map((n) => [n, man.rig.getObjectByName(n)]));
  const b = man.bones, turn = new THREE.Quaternion().setFromRotationMatrix(frame), at = (p) => new THREE.Vector3(...p).applyMatrix4(frame), way = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(turn);
  act(man, 'sit', dt);
  man.root.quaternion.copy(turn).multiply(q1.setFromEuler(e1.set(s.lean, 0, 0)));
  man.root.position.set(0, 0, 0);
  man.root.updateWorldMatrix(true, true);
  b.pelvis.getWorldPosition(v1);
  man.root.position.copy(at(s.seat)).sub(v1);
  man.root.updateWorldMatrix(true, true);
  ['l', 'r'].forEach((side, i) => {
    const k = i ? -1 : 1, foot = b[`foot_${side}`], keep = foot.getWorldQuaternion(new THREE.Quaternion());
    limb(b[`thigh_${side}`], b[`calf_${side}`], foot, at(s.feet[i]), way(k * s.knee[0], s.knee[1], s.knee[2]));
    foot.quaternion.copy(foot.parent.getWorldQuaternion(q3).invert().multiply(keep)); // подошва ровно
    limb(b[`upperarm_${side}`], b[`lowerarm_${side}`], b[`hand_${side}`], at(s.hands[i]), way(k * 0.8, -0.9, -0.5));
  });
}

/** Модель на улице. Пока файл едет, ready — нет. */
export function createMount(scene, kind, blob) {
  const root = new THREE.Group(), body = new THREE.Group(), s = SEATS[kind];
  root.add(body);
  if (blob) {
    const shade = new THREE.Mesh(blob.geo, blob.mat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.045;
    shade.scale.set(kind === 'heli' ? 2.6 : 1.1, kind === 'heli' ? 5 : 3, 1);
    root.add(shade);
    root.shade = shade;
  }
  scene.add(root);
  const m = { kind, root, ready: false, hoof: 0 }, parts = {};
  let mixer, actions, gait = 'Idle', spine, rest, spin = 0, lamp, pane, gone = false;
  load(kind).then((file) => {
    if (gone) return;
    const model = kind === 'horse' ? clone(file.scene) : file.scene.clone(true);
    model.traverse((o) => {
      if (o.name) parts[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = kind !== 'horse';
      if (o.material.name === 'glass') o.material = pane = o.material.clone();
      if (o.material.name === 'lamp') o.material = lamp = o.material.clone();
    });
    body.add(model);
    if (kind === 'horse') {
      mixer = new THREE.AnimationMixer(model);
      actions = Object.fromEntries(file.animations.map((c) => [c.name, mixer.clipAction(c)]));
      spine = model.getObjectByName('Spine');
      model.updateWorldMatrix(true, true);
      // седло стоит на спине: его место считается от кости
      rest = new THREE.Matrix4().copy(spine.matrixWorld).invert().multiply(body.matrixWorld);
      actions.Idle.play();
    }
    m.ready = true;
  }).catch(() => { /* не скачалось: попросят ещё раз */ });
  const frame = new THREE.Matrix4();
  return Object.assign(m, {
    frame() {
      if (!spine) return frame.copy(body.matrixWorld);
      return frame.multiplyMatrices(spine.matrixWorld, rest);
    },
    // b — место и ход: x, y, z, heading, speed, lean, nod, air; night — темно ли
    update(dt, b, man = null, night = 0, first = false) {
      root.position.set(b.x, b.y, b.z);
      root.rotation.y = b.heading;
      body.rotation.set(b.nod ?? 0, 0, kind === 'moto' || kind === 'heli' ? (b.lean ?? 0) : 0);
      if (root.shade) root.shade.visible = !b.air;
      if (!m.ready) return;
      const v = Math.abs(b.speed);
      if (mixer) {
        const next = GAITS.findLast(([, , from]) => v >= from || from === 1)[0], now = v < 0.25 ? 'Idle' : next === 'Idle' ? 'Walk' : next;
        if (now !== gait) {
          actions[now].reset().fadeIn(0.28).play();
          actions[gait].fadeOut(0.28);
          gait = now;
        }
        const own = GAITS.find(([n]) => n === gait)[1];
        actions[gait].timeScale = own ? Math.max(0.5, v / own) : 1;
        mixer.update(dt);
      } else if (kind === 'moto') {
        for (const w of ['wheel_f', 'wheel_r']) if (parts[w]) parts[w].rotation.x += b.speed * dt / 0.34;
      } else {
        spin += ((b.air || man ? 1 : 0) - spin) * Math.min(1, dt * (b.air ? 2 : 0.7));
        if (parts.rotor) parts.rotor.rotation.y += dt * 34 * spin;
        if (parts.rotor_tail) parts.rotor_tail.rotation.x += dt * 52 * spin;
      }
      if (pane) pane.opacity = first ? 0.08 : 0.42; // изнутри стекло почти не видно
      if (lamp) lamp.emissiveIntensity = lamp.emissive.setHex(0xfff0d0) && night * 2.5;
      root.updateWorldMatrix(true, true);
      if (man) astride(man, m, dt);
      m.spin = spin;
    },
    eye: (to) => to.set(...s.eye).applyMatrix4(m.frame()),
    drop() { gone = true; scene.remove(root); },
  });
}

/** Камера верхом. look, pitch — куда смотрит игрок; reach держит расстояние между кадрами */
let reach = 5;
export function chaseView(camera, target, b, mount, { look, pitch, first, tall, blocked, dt, up = 0 }) {
  const m = MOUNTS[mount.kind], sin = Math.sin(look), cos = Math.cos(look), flat = Math.cos(pitch), v = Math.abs(b.speed);
  if (first && mount.ready) {
    mount.eye(camera.position);
    camera.lookAt(target.set(camera.position.x + sin * flat * 10, camera.position.y - Math.sin(pitch) * 10, camera.position.z + cos * flat * 10));
    return 74;
  }
  const want = m.far * (mount.kind === 'heli' && !b.air ? 0.72 : 1) * (tall ? 1.3 : 1) * (1 + Math.min(0.22, v * 0.006));
  let far = want;
  if (!b.air) while (far > 1.6 && blocked(b.x - sin * far, b.z - cos * far)) far -= 0.3;
  reach += (far - reach) * Math.min(1, dt * (far < reach ? 14 : 3));
  camera.position.set(b.x - sin * flat * reach, b.y + Math.max(0.4, m.high + Math.sin(pitch) * reach), b.z - cos * flat * reach);
  target.set(b.x + sin * 2 * flat, b.y + m.high * 0.82 - Math.sin(pitch) * 1.5 + up * 1.6, b.z + cos * 2 * flat);
  camera.lookAt(target);
  return (tall ? 66 : 57) + Math.min(12, v * 0.28);
}

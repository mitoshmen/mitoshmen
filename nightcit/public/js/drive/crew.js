// Работа на заправке, которую видно: заправщик с пистолетом и шлангом, портал мойки с щётками и пеной,
// подъёмник и механик с гайковёртом. Детали из Blender: service_kit() в tools/build_venues.py
import * as THREE from 'three';
import { act } from '../avatar.js';
import { FIT, roofOf, skin } from './carmodel.js';
import { kit, yards } from './lots.js';
import { stockMaterial } from './stock.js';
import { localOf, spotOf } from './venues.js';

const $ = (id) => document.getElementById(id);
const FILL = -0.28; // лючок чуть позади оси заднего колеса
const CUT = 0.3; // секунд темнеет экран на стыке
const LONG = { fuel: 7.8, wash: 10, fix: 8.6 }, ROAD = { fuel: 6.4, wash: 6, fix: 6.4 };
const BAY = { wash: 10.675, fix: -10.675 }, UP = 0.9; // середина бокса и место подъёмника от фасада
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const rnd = (v) => (Math.random() - 0.5) * 2 * v;

export function createCrew({ scene, me, rig, person, others, put, fx, wreck, sound, turnTo }) {
  let run = null, man = null, tool = null, hose = null, foam = null;
  const eye = new THREE.Vector3(), grip = new THREE.Vector3(), veil = $('d-veil'), p = new THREE.Vector3(), q = new THREE.Vector3(), quat = new THREE.Quaternion(), one = new THREE.Object3D();

  const worker = (look) => {
    const a = person('', look);
    a.root.traverse((o) => { // рабочая куртка: оранжевая, её видно издалека
      if (o.isMesh && o.material.name === 'puff') o.material.color.setHex(0xe8701c);
    });
    return a;
  };
  const thing = (name) => {
    const m = new THREE.Mesh(kit[name], stockMaterial);
    m.castShadow = true;
    m.rotation.order = 'YXZ';
    scene.add(m);
    return m;
  };
  // рука тянется к точке: плечо и локоть доворачиваются по очереди
  const chain = {}, a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  function reach(side, goal, much = 1) {
    const [palm, elbow, arm] = ['hand', 'lowerarm', 'upperarm'].map((n) => (chain[n + side] ??= man.rig.getObjectByName(`${n}_${side}`)));
    man.root.updateMatrixWorld(true);
    for (let i = 0; i < 10; i++) for (const bone of [elbow, arm]) {
      bone.getWorldPosition(p);
      palm.getWorldPosition(a1).sub(p).normalize();
      a2.copy(goal).sub(p).normalize();
      q1.setFromUnitVectors(a1, a2);
      bone.getWorldQuaternion(q2).premultiply(q1.slerp(quat.identity(), 1 - much * 0.8));
      bone.quaternion.copy(bone.parent.getWorldQuaternion(quat).invert().multiply(q2));
      bone.updateMatrixWorld(true);
    }
    return palm.getWorldPosition(a1);
  }
  // точка у машины: x — влево, z — вперёд
  const by = (x, y, z, out = new THREE.Vector3()) => out.set(me().x + Math.cos(me().heading) * x + Math.sin(me().heading) * z, (me().y ?? 0) + y, me().z - Math.sin(me().heading) * x + Math.cos(me().heading) * z);
  const at = (v, a, b, y = 0, out = new THREE.Vector3()) => { const s = spotOf(v, a, b); return out.set(s.x, y, s.z); };

  // шланг провисает от колонки к пистолету
  function string(from, to) {
    const mid = p.clone().copy(from).lerp(to, 0.5), geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, q.clone().copy(from).lerp(mid, 0.5).setY(Math.min(from.y, to.y) - 0.42), mid.setY(Math.min(from.y, to.y) - 0.62).clone(), to.clone().lerp(mid, 0.35), to]), 18, 0.017, 6);
    if (hose) hose.geometry.dispose(), (hose.geometry = geo);
    else scene.add((hose = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x17181b }))));
    hose.visible = true;
  }

  // ---------- заправка ----------
  function pumpSide(v) { // ближняя свободная сторона колонки
    const [a, b] = localOf(v, me().x, me().z), list = [];
    for (const cx of [-7, 7]) for (const u of [-1.55, 1.55]) for (const f of [1, -1]) list.push({ px: cx + u, f });
    const tank = FIT[me().kind].rear + FILL;
    const spots = list.map((o) => ({ ...o, a: o.px - tank, b: 17 + o.f * 2.3 })).sort((m, n) => Math.hypot(m.a - a, m.b - b) - Math.hypot(n.a - a, n.b - b));
    return spots.find((o) => { const s = spotOf(v, o.a, o.b); return !others().some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 4.4); }) ?? spots[0];
  }
  function fuel(v) {
    const side = v ? null : 1, spot = v && pumpSide(v);
    if (v) put({ ...spotOf(v, spot.a, spot.b), heading: v.h + Math.PI / 2 });
    const s = side ?? spot.f, z = FIT[me().kind].rear + FILL, y = roofOf(me().kind)[0] * 0.54, x = skin(me().kind, s * 3, y, z, -s, 0, 0)?.x ?? s * 0.9; // лючок над задним колесом
    man = worker({ g: 0, outfit: 0, color: 1, hair: 0, hairColor: 0, skin: 1, hat: false });
    scene.add(man.root);
    tool = thing(v ? 'fuel_nozzle' : 'jerrycan');
    const inlet = by(x, y, z), out = by(x + s, y, z).sub(inlet), yaw = Math.atan2(-out.x, -out.z);
    const from = v ? at(v, spot.px + 0.3, 17 + spot.f * 0.75) : by(s * 1.5, 0, FIT[me().kind].tail - 2.6), root = v ? at(v, spot.px + 0.42, 17 + spot.f * 0.31, 1.62) : null, stand = inlet.clone().addScaledVector(out, v ? 0.72 : 0.62).setY(me().y ?? 0);
    const cam = v ? [s * 1.5, 1.7, FIT[me().kind].tail - 1.75] : [s * 2.5, 1.7, FIT[me().kind].tail - 2.7];
    let last = from.clone();
    return {
      frame(dt, t, u, long) {
        const go = ease((u - 0.25) / 1.7), back = ease((u - long + 2) / 1.6), k = Math.min(go, 1 - back), work = go === 1 && back === 0;
        man.root.position.lerpVectors(from, stand, k);
        const moved = last.distanceTo(man.root.position) / Math.max(dt, 1e-3);
        last.copy(man.root.position);
        man.root.rotation.y = moved > 0.15 && back > 0 ? Math.atan2(from.x - stand.x, from.z - stand.z) : moved > 0.15 && k < 0.8 ? Math.atan2(stand.x - from.x, stand.z - from.z) : yaw;
        act(man, moved > 0.15 ? 'walk' : 'idle', dt, moved > 0.15 ? clamp(moved / 1.4, 0.5, 1.6) : 1);
        const h = man.root.rotation.y, near = work ? ease((u - 1.95) / 0.5) * (1 - ease((u - long + 2.5) / 0.4)) : 0;
        // куда держать руку, пока идёт: перед собой у пояса; у бака носик входит в лючок
        const front = (r, up, out2) => out2.set(man.root.position.x + Math.sin(h) * r - Math.cos(h) * 0.16, man.root.position.y + up, man.root.position.z + Math.cos(h) * r + Math.sin(h) * 0.16);
        if (v) {
          tool.position.copy(front(0.86, 1.08, q)).lerp(one.position.copy(inlet).addScaledVector(out, -0.1), near);
          tool.rotation.set(0.12 + 0.28 * near, h, 0);
          tool.updateMatrixWorld();
          string(root, tool.localToWorld(new THREE.Vector3(0, -0.2, -0.45)));
          reach('r', tool.localToWorld(grip.set(0, -0.05, -0.44)));
        } else {
          tool.position.copy(front(0.34, 0.62, q)).lerp(one.position.copy(inlet).addScaledVector(out, 0.36).setY(inlet.y + 0.05), near);
          tool.rotation.set(near * 0.9, h, 0);
          tool.updateMatrixWorld();
          reach('r', tool.localToWorld(grip.set(-0.02, 0.46, 0)));
          reach('l', tool.localToWorld(grip.set(0.05, near ? 0.05 : 0.46, -0.12)));
        }
        return { pour: clamp((u - 2.3) / (long - 4.7)), loud: near === 1 ? 'fuel' : null };
      },
      view: (camera, u) => look(camera, by(cam[0], cam[1] - u * 0.02, cam[2] + u * 0.05), by(x + s * 0.25, y + 0.1, z + 0.15), 50),
    };
  }

  // ---------- мойка ----------
  function suds() { // комки пены по кузову: где лежат, меряем лучами
    foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a93a0, emissiveIntensity: 0.35 }), 420);
    foam.frustumCulled = false;
    const { nose, tail } = FIT[me().kind], blobs = [];
    for (let i = 0; i < 900 && blobs.length < 420; i++) {
      const z = mix(tail + 0.1, nose - 0.1, Math.random()), top = Math.random() < 0.55, s = Math.random() < 0.5 ? -1 : 1;
      const hit = top ? skin(me().kind, rnd(0.8), 4, z, 0, -1, 0) : skin(me().kind, s * 3, 0.35 + Math.random() * 0.9, z, -s, 0, 0);
      if (hit && hit.y > 0.25) blobs.push([hit.x, hit.y, hit.z, 0.08 + Math.random() * 0.12, Math.random()]);
    }
    foam.count = blobs.length;
    scene.add(foam);
    // much — сколько пены нанесли, cleared — до какого места по длине машины её уже смыли
    return (much, cleared) => {
      blobs.forEach(([x, y, z, r, born], i) => {
        const on = ease((much - born * 0.8) / 0.2) * clamp((z - cleared) / 0.5);
        by(x, y, z, one.position);
        one.rotation.set(0, me().heading, 0);
        one.scale.set(r * 1.5 * on, r * 0.75 * on, r * 1.5 * on);
        one.updateMatrix();
        foam.setMatrixAt(i, one.matrix);
      });
      foam.instanceMatrix.needsUpdate = true;
      foam.visible = much > 0 && cleared < nose;
    };
  }
  function wash(v) {
    if (!v) return fix(null); // на дороге не моют
    const yard = yards.find((y) => y.v === v), { nose, tail } = FIT[me().kind], half = Math.abs(skin(me().kind, 3, 0.7, 0, -1, 0, 0)?.x ?? 0.92), mid = BAY.wash;
    const tops = Array.from({ length: 28 }, (_, i) => skin(me().kind, 0.05, 4, mix(tail, nose, i / 27), 0, -1, 0)?.y ?? 0.7);
    const spot = (b) => Object.assign(me(), spotOf(v, mid, b), { heading: v.h + Math.PI });
    put({ ...spotOf(v, mid, 5.4), heading: v.h + Math.PI });
    const cover = suds(), b0 = 2.1, start = 4.95, end = b0 - nose - 0.35;
    let gate = start, was = 5.4, washed = -99;
    return {
      frame(dt, t, u) {
        const b = mix(mix(5.4, b0, ease((u - 0.2) / 1.5)), -2.9, ease((u - 6.7) / 1.3));
        spot(b);
        rig().roll(was - b, 0);
        was = b;
        // пена, потом щётки едут от багажника к капоту, следом вода
        const much = clamp((u - 1.6) / 1.5), s = clamp((u - 3.1) / 3.5), brushing = s > 0 && s < 1;
        gate = mix(start, end, s);
        cover(much, (washed = s ? Math.max(washed, b - gate) : -99)); // пена осталась впереди портала
        const i = clamp((b - gate - tail) / (nose - tail)) * 27, over = b - gate > tail - 0.5 && b - gate < nose + 0.5, high = over ? Math.max(...tops.slice(Math.max(0, Math.floor(i) - 2), Math.ceil(i) + 3)) : 1;
        yard.gate.position.z = gate;
        yard.brushes.forEach((o, k) => {
          const close = ease(s * 9) * ease((1 - s) * 9);
          if (k < 2) o.position.set(mid + (k ? 1 : -1) * mix(1.72, half + 0.36, close), 0, gate + 0.05), (o.rotation.y = t * 9 * (k ? 1 : -1));
          else o.position.set(mid, o.position.y + (mix(2.86, high + 0.27, close) - o.position.y) * Math.min(1, dt * 7), gate - 0.42), (o.rotation.x = t * 9);
        });
        yard.move();
        const spray = (x, y, z, vx, vy, vz, more) => { const w = at(v, x, z), d = at(v, x + vx, z + vz).sub(w); fx.spray(w.x, y, w.z, d.x, vy, d.z, more); };
        if (u > 1.5 && u < 3.1) for (let n = 0; n < dt * 130; n++) { // тройная пена
          const e = Math.random() < 0.5 ? -1 : 1;
          spray(mid + e * 2, 0.5 + Math.random() * 1.9, mix(b - 2, b + 2.4, Math.random()), -e * (2 + Math.random() * 2), 0.6, rnd(0.6), { size: 0.12, grow: 0.5, life: 0.5, alpha: 0.5 });
        }
        if (brushing) for (let n = 0; n < dt * 260; n++) { // вода от щёток
          const e = Math.random() < 0.5 ? -1 : 1, roof = Math.random() < 0.4;
          if (roof) spray(mid + rnd(0.9), high + 0.25, gate - 0.4, rnd(1.6), 1.2 + Math.random(), rnd(2), { size: 0.07, grow: 0.4, life: 0.55, alpha: 0.5 });
          else spray(mid + e * (half + 0.3), 0.3 + Math.random() * 1.6, gate, e * Math.random() * 1.6, 0.7 + Math.random(), rnd(2.4), { size: 0.07, grow: 0.4, life: 0.55, alpha: 0.5 });
        }
        if (u > 7.4) for (let n = 0; n < dt * 60; n++) { // сушка сдувает капли
          const e = Math.random() < 0.5 ? -1 : 1;
          spray(mid + e * (half + 0.1), 0.6 + Math.random() * 0.9, -4.2 + rnd(0.5), -e * 0.6, 0.9, 1.6 + Math.random() * 2, { size: 0.03, grow: 0.12, life: 0.45, alpha: 0.4 });
        }
        return { pour: clamp((u - 3.1) / 3.6), loud: u > 7.2 ? 'dry' : u > 1.5 ? 'wash' : null };
      },
      view: (camera, u) => look(camera, at(v, mid - 1.35 + u * 0.1, 8.5 - Math.max(0, u - 6.7) * 0.8, 2.15), at(v, mid + 0.05, 1.6 - Math.max(0, u - 6.7) * 0.7, 0.85), 52),
      done: () => yard.rest(),
    };
  }

  // ---------- СТО ----------
  function fix(v) {
    const yard = v && yards.find((y) => y.v === v), { nose, tail, rear } = FIT[me().kind], half = Math.abs(skin(me().kind, 3, 0.7, 0, -1, 0, 0)?.x ?? 0.92), mid = BAY.fix;
    if (v) put({ ...spotOf(v, mid, UP), heading: v.h + Math.PI });
    man = worker({ g: 0, outfit: 0, color: 5, hair: 0, hairColor: 1, skin: 2, hat: false });
    scene.add(man.root);
    tool = thing('air_wrench');
    const spots = v ? [[half + 0.42, rear, -Math.PI / 2], [0.5, tail - 0.5, 0]] : [[0.35, nose + 0.5, Math.PI], [half + 0.45, FIT[me().kind].front, -Math.PI / 2]];
    let buzz = 0;
    return {
      frame(dt, t, u, long) {
        const lift = v ? 1.16 * ease((u - 0.4) / 1.6) * (1 - ease((u - long + 1.7) / 1.4)) : 0;
        run.lift = lift;
        if (yard) {
          yard.arms.position.y = 0.2 + lift;
          yard.move();
        }
        // механик работает у колеса, потом у кормы
        const half1 = long * 0.56, go = ease((u - half1) / 1.1), [x1, z1, h1] = spots[0], [x2, z2, h2] = spots[1], corner = [x1, z2];
        const x = go < 0.5 ? mix(x1, corner[0], go * 2) : mix(corner[0], x2, go * 2 - 1), z = go < 0.5 ? mix(z1, corner[1], go * 2) : z2;
        by(x, 0, z, man.root.position);
        const moving = go > 0.02 && go < 0.98;
        man.root.rotation.y = me().heading + (moving ? (go < 0.5 ? (z2 < z1 ? Math.PI : 0) : x2 < x1 ? -Math.PI / 2 : Math.PI / 2) : go ? h2 : h1);
        const work = !moving && u > (v ? 1.9 : 0.7) && u < long - (v ? 1.7 : 0.8);
        act(man, moving ? 'walk' : 'idle', dt, moving ? 1.1 : 1);
        const h = man.root.rotation.y, shake = work && (t * 1.6) % 1 < 0.62, far = work ? 0.52 : 0.36, high = work ? (go ? 1.25 : 1.42) : 1.02;
        tool.position.set(man.root.position.x + Math.sin(h) * far - Math.cos(h) * 0.1, (me().y ?? 0) + (v || !work ? high : 0.72) + (shake ? rnd(0.006) : 0), man.root.position.z + Math.cos(h) * far + Math.sin(h) * 0.1);
        tool.rotation.set(v || !work ? 0 : 0.35, h, 0);
        tool.updateMatrixWorld();
        reach('r', tool.localToWorld(grip.set(0, -0.12, -0.09)));
        if (work) reach('l', tool.localToWorld(grip.set(0.05, 0.02, -0.02)));
        if (shake) {
          if (t - buzz > 0.055 || buzz > t) {
            buzz = t;
            sound.work('fix');
            wreck().sparks(3, tool.position.x + Math.sin(h) * 0.2, tool.position.y, tool.position.z + Math.cos(h) * 0.2, -Math.sin(h) * 2.4, -Math.cos(h) * 2.4);
          }
        }
        return { pour: clamp((u - 1) / (long - 2.4)), loud: null };
      },
      view: (camera, u) => (v ? look(camera, at(v, mid - 2.3 + u * 0.1, 8.7 - u * 0.05, 1.7), at(v, mid - 0.45, 1.6, 1.35), 47) : look(camera, by(3.4 - u * 0.1, 1.7, nose + 2.6), by(0.4, 0.8, nose - 0.9), 50)),
      done: () => yard?.rest(),
    };
  }

  function look(camera, from, to, fov) {
    camera.fov = camera.aspect < 1 ? fov * 1.42 : fov;
    camera.position.copy(eye.copy(from));
    camera.lookAt(to);
  }
  const dark = (on) => veil.classList.toggle('on', on);
  function clean() {
    run?.scene?.done?.();
    if (man) {
      scene.remove(man.root);
      man.mixer.stopAllAction();
    }
    if (tool) scene.remove(tool);
    if (hose) scene.remove(hose), hose.geometry.dispose();
    if (foam) scene.remove(foam), foam.geometry.dispose(), foam.dispose();
    man = tool = hose = foam = null;
    for (const k in chain) delete chain[k];
  }

  return {
    get on() { return !!run; },
    get lift() { return run?.lift ?? 0; },
    get time() { return run?.u ?? 0; },
    // v — заправка или null, если мастер приехал на дорогу; отвечает, сколько секунд идёт работа
    start(kind, v) {
      if (run) clean();
      const long = (v ? LONG : ROAD)[kind];
      run = { kind, v, long, u: -CUT, scene: null, lift: 0, pour: 0, home: { x: me().x, z: me().z, y: me().y, heading: me().heading } };
      dark(true);
      document.body.classList.add('served');
      return long + CUT * 2;
    },
    skip() {
      if (run) run.u = Math.max(run.u, run.long - 0.05);
    },
    // сколько уже сделано: 0…1
    frame(dt, t) {
      if (!run) return 1;
      run.u += Math.min(dt, 0.1);
      if (run.u < 0) return 0;
      if (!run.scene) {
        turnTo(0);
        run.scene = { fuel, wash, fix }[run.kind](run.v);
        dark(false);
      }
      if (run.u >= run.long) {
        dark(true);
        sound.service(null);
        if (run.u < run.long + CUT) return 1;
        const { kind, v, home } = run;
        clean();
        if (v && kind !== 'fuel') put(home); // из бокса машина выезжает туда, откуда приехала
        run = null;
        turnTo(null);
        dark(false);
        document.body.classList.remove('served');
        return 1;
      }
      const { pour, loud } = run.scene.frame(dt, t, run.u, run.long);
      sound.service(loud);
      return (run.pour = pour);
    },
    view(camera) {
      run.scene?.view(camera, run.u);
    },
    stop() {
      if (!run) return;
      clean();
      run = null;
      sound.service(null);
      turnTo(null);
      dark(false);
      document.body.classList.remove('served');
    },
  };
}

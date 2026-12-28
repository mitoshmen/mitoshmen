// Человек в горах: позы лыжника и сноубордиста поверх записанных движений, лыжи, доска, палки, кабина
import * as THREE from 'three';
import { act, makeAvatar, stride } from '../avatar.js';
import { BOARD, LIFT, SKATE, SKI } from './plan.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const spin = new THREE.Quaternion(), up = new THREE.Quaternion(), base = new THREE.Quaternion(), p = new THREE.Vector3(), rad = Math.PI / 180;

export function createRider(name, look, things) {
  const a = makeAvatar(name, look, { street: true }), body = a.root.children[0], bones = {};
  a.rig.traverse((o) => o.isBone && (bones[o.name] = o));
  const gear = new THREE.Group();
  a.root.add(gear);
  const put = (name, n) => Array.from({ length: n }, () => {
    const m = things.boxes(name);
    m.castShadow = true;
    m.visible = false;
    gear.add(m);
    return m;
  });
  const skis = put('ski', 2), poles = put('ski_pole', 2), [board] = put('board', 1), box = [...put('cabin', 1), ...put('cabin_glass', 1)], [chair] = put('chair', 1);
  let foot = null, tuck = 0, lean = 0, mode = -1, phase = 0;

  // повернуть кость вокруг осей тела: x — вбок, y — вверх, z — вперёд
  const own = new Map(); // как кость стояла в записанном движении: перед следующим кадром возвращаем
  function bend(bone, axis, degrees) {
    const b = bones[bone];
    if (!own.has(b)) own.set(b, b.quaternion.clone());
    b.parent.getWorldQuaternion(up).premultiply(base);
    b.quaternion.premultiply(spin.setFromAxisAngle(axis, degrees * rad).premultiply(up.clone().invert()).multiply(up));
    b.updateWorldMatrix(false, true);
  }
  const at = (bone) => a.root.worldToLocal(bones[bone].getWorldPosition(p));

  function pose(kind, s, dt) {
    a.root.updateWorldMatrix(true, true);
    body.getWorldQuaternion(base).invert();
    foot ??= at('foot_l').y;
    tuck += (s.tuck - tuck) * Math.min(1, dt * 7);
    const deep = tuck * 26 + (s.high > 0.3 ? 14 : 0) + Math.sin(phase) * Math.min(3, s.speed * 0.2);
    if (kind === SKI) {
      const push = s.push ? Math.sin(phase * 1.2) : 0, inside = lean * 10;
      bend('spine_01', X, 20 + deep * 0.9 + push * 8);
      bend('spine_03', X, 8 + deep * 0.3);
      bend('head', X, -20 - deep * 0.95);
      for (const [k, side] of [['l', 1], ['r', -1]]) {
        bend(`thigh_${k}`, X, -38 - deep - inside * side);
        bend(`thigh_${k}`, Z, side * 4);
        bend(`calf_${k}`, X, 60 + deep * 1.5 + inside * side);
        bend(`foot_${k}`, X, -22 - deep * 0.5);
        bend(`upperarm_${k}`, X, -34 - tuck * 22 - push * 34);
        bend(`upperarm_${k}`, Z, side * (16 - tuck * 12));
        bend(`lowerarm_${k}`, X, -38 - tuck * 40 + push * 26);
      }
    } else {
      bend('spine_01', X, 14 + deep * 0.6);
      bend('head', X, -10 - deep * 0.4);
      bend('head', Y, 62);
      bend('spine_03', Y, 14);
      for (const [k, side] of [['l', 1], ['r', -1]]) {
        bend(`thigh_${k}`, X, -34 - deep);
        bend(`thigh_${k}`, Z, side * 14);
        bend(`calf_${k}`, X, 58 + deep * 1.6);
        bend(`foot_${k}`, X, -24 - deep * 0.6);
        bend(`upperarm_${k}`, Z, side * (44 - tuck * 20 + (s.high > 0.3 ? 24 : 0)));
        bend(`lowerarm_${k}`, X, -26);
      }
    }
    body.position.y -= at('foot_l').y - foot - 0.02; // присел — ноги остаются на снегу
    body.updateWorldMatrix(true, true);
  }

  const show = (m, on) => m.forEach((o) => (o.visible = on));
  // s: { mode, x, y, z, h, speed, tuck, lean, high, pitch, box, push }
  function update(s, dt) {
    if (s.mode !== mode) {
      mode = s.mode;
      show(skis, mode === SKI);
      show(poles, mode === SKI);
      show([board], mode === BOARD);
      for (const m of a.skates) m.visible = mode === SKATE;
      for (const m of a.shoes) m.visible = mode !== SKATE;
    }
    show(box, mode === LIFT && s.box === 1); // у других игроков кабина своя: каждый видит канатку по своим часам
    show([chair], mode === LIFT && s.box === 2);
    phase += dt * 9;
    lean += ((s.lean ?? 0) - lean) * Math.min(1, dt * 8);
    for (const [b, q] of own) b.quaternion.copy(q);
    own.clear();
    a.root.position.set(s.x, s.y, s.z);
    a.root.rotation.set(0, s.h, 0);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    gear.rotation.set(0, 0, 0);
    if (mode === LIFT) {
      act(a, 'sit', dt);
      body.position.y = s.box === 2 ? 0 : 0.02;
      gear.position.y = s.box === 2 ? 3.94 : 4.12;
      return;
    }
    gear.position.y = 0;
    if (mode === SKATE) {
      act(a, s.speed > 0.7 ? 'skate' : 'idle', dt, 0.8 + s.speed * 0.07);
      body.rotation.set(Math.min(0.22, s.speed * 0.02), 0, lean * 0.3);
      return;
    }
    if (mode !== SKI && mode !== BOARD) return stride(a, s.speed, dt);
    act(a, 'idle', dt);
    if (mode === BOARD) body.rotation.y = -Math.PI / 2;
    pose(mode, s, dt);
    // корпус уходит внутрь поворота, лыжи встают на кант и ложатся по склону
    body.rotation.z = mode === SKI ? lean * 0.42 : 0;
    if (mode === BOARD) body.rotation.set(0, -Math.PI / 2, 0), (body.rotation.x = -lean * 0.42);
    const tilt = s.pitch ?? 0;
    if (mode === SKI) {
      body.updateWorldMatrix(true, true);
      ['l', 'r'].forEach((k, i) => {
        const f = at(`foot_${k}`);
        skis[i].position.set(f.x, Math.max(0, f.y - foot) * 0.6 - Math.sin(tilt) * f.z, f.z - 0.02);
        skis[i].rotation.set(tilt, 0, lean * 0.6);
        const h = at(`hand_${k}`);
        poles[i].position.copy(h);
        poles[i].rotation.set(0.75 + tuck * 0.65 - (s.push ? Math.sin(phase * 1.2) * 0.5 : 0), 0, (i ? -1 : 1) * -0.16);
      });
    } else {
      board.position.set(0, 0.01, 0);
      board.rotation.set(tilt, 0, lean * 0.6);
    }
  }
  return { root: a.root, update, a };
}

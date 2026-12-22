import * as THREE from 'three';
import { box, label } from './world.js';

export function makeAvatar(name, color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = 0xe8b48c;
  box(body, color, 0.8, 0.9, 0.45, 0, 1.3, 0, 0.15);
  box(body, skin, 0.55, 0.55, 0.5, 0, 2.05, 0, 0.15);
  box(body, 0x231812, 0.6, 0.2, 0.55, 0, 2.38, 0);
  for (const s of [-0.13, 0.13]) box(body, 0x111111, 0.08, 0.08, 0.02, s, 2.1, 0.26);
  const limb = (c, x, y, len, w) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    box(pivot, c, w, len, w, 0, -len / 2, 0, 0.1);
    body.add(pivot);
    return pivot;
  };
  const arms = [limb(color, -0.53, 1.7, 0.8, 0.22), limb(color, 0.53, 1.7, 0.8, 0.22)];
  const legs = [limb(0x2a2f55, -0.21, 0.85, 0.85, 0.3), limb(0x2a2f55, 0.21, 0.85, 0.85, 0.3)];
  if (name) {
    const tag = label(name, 0.45);
    tag.position.y = 3;
    root.add(tag);
  }
  return { root, body, arms, legs, danceUntil: 0, walk: 0 };
}

export function animate(a, t, dt, moving, sitting) {
  a.walk = moving ? a.walk + dt * 10 : 0;
  const swing = Math.sin(a.walk) * 0.7;
  const dancing = t < a.danceUntil && !moving && !sitting;
  a.body.position.y = sitting ? -0.25 : dancing ? Math.abs(Math.sin(t * 7)) * 0.18 : 0;
  a.body.rotation.y = dancing ? Math.sin(t * 3.5) * 0.5 : 0;
  a.legs.forEach((l, i) => (l.rotation.x = sitting ? -Math.PI / 2 : i ? -swing : swing));
  a.arms.forEach((arm, i) => {
    // қара жорға: руки вперёд и поочерёдные взмахи плечами
    arm.rotation.x = dancing ? -1.4 + Math.sin(t * 7 + i * Math.PI) * 0.45 : i ? swing : -swing;
  });
}

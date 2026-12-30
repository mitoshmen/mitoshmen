// Руки водителя: держат обод, крутят руль вместе с ним и перехватываются, когда повернуть дальше уже неудобно.
import * as THREE from 'three';
import { upholster } from './upholstery.js';

// Насколько рука может уйти со своего места на ободе (рад): вверх дальше, чем вниз. side: 1 — левая, −1 — правая.
const UP = 1.7, DOWN = 1.15, HOME = 0.25, SWAP = 0.3;

/** Чистый счёт хвата, без картинки: r — поворот руля. at — угол руки от её стороны, off — 0…1, насколько рука в воздухе. */
export function createGrip(side) {
  const g = { side, grip: side * HOME, at: side * HOME, off: 0, still: 0 };
  let from = 0, to = 0, k = 1;
  g.update = (dt, r, other) => {
    const d = g.grip + r;
    g.still = Math.abs(r) < 0.12 ? g.still + dt : 0;
    if (k >= 1 && !(other?.off > 0)) {
      const up = d * side, away = up > UP || up < -DOWN, back = g.still > 0.5 && Math.abs(d - side * HOME) > 0.2;
      if (away || back) {
        from = d;
        to = back ? side * HOME : side * HOME - Math.sign(d) * 0.45; // берёмся с запасом на дальнейший поворот
        k = 0;
      }
    }
    if (k < 1) {
      k = Math.min(1, k + dt / SWAP);
      const s = k * k * (3 - 2 * k);
      g.at = from + (to - from) * s;
      g.off = Math.sin(Math.PI * k) * (k < 1);
      if (k === 1) g.grip = to - r;
    } else g.at = d;
    return g;
  };
  return g;
}

const BACK = new THREE.Vector3(0, 0, -1), WRIST = new THREE.Vector3(-0.03, 0.004, -0.0984); // запястье в осях кисти (tools/build_driver.py)
const FORE = 0.265, UPPER = 0.36, SLIM = new THREE.Vector3(0.84, 0.84, 1); // рукав у самых глаз: в толщину настоящего он закрывал бы пол-экрана
const a = new THREE.Vector3(), b = new THREE.Vector3(), way = new THREE.Vector3(), pole = new THREE.Vector3();

// ткань вблизи не такая яркая, как палитра образа
const fabric = (color, k) => {
  const c = new THREE.Color(color), grey = (c.r + c.g + c.b) / 3;
  return c.lerp(new THREE.Color(grey, grey, grey), 0.35).multiplyScalar(k);
};

// Обод у каждой машины свой: меряем по модели
function rim(node) {
  let far = 0, sum = 0, n = 0;
  const v = new THREE.Vector3(), all = [];
  node.updateMatrixWorld(true);
  node.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 2) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      const r = Math.hypot(v.x, v.y);
      far = Math.max(far, r);
      all.push(r, v.z);
    }
  });
  for (let i = 0; i < all.length; i += 2) if (all[i] > far * 0.93) sum += all[i + 1], n++;
  return { r: far - 0.0165, z: sum / n };
}

/** kit(name) — деталь из models/cars/cabins/driver.glb; tilt — ось руля; root — салон (ноль — глаза водителя) */
export function createDriver({ kit, root, tilt, steering, skin, cloth }) {
  const { r: R, z: Z } = rim(steering), tints = { skin: new THREE.Color(skin), sleeve: fabric(cloth, 0.6), cuff: fabric(cloth, 0.4) }, looks = new Map();
  const part = (name) => {
    const o = new THREE.Group().add(kit(name));
    o.traverse((m) => {
      if (!m.isMesh) return;
      const key = m.material.name;
      if (!looks.has(key)) looks.set(key, upholster(Object.assign(m.material.clone(), tints[key] ? { color: tints[key] } : {}), key, { person: true }));
      m.material = looks.get(key);
      m.userData.person = true;
      m.frustumCulled = false;
    });
    return o;
  };
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group(), fore = new THREE.Group(), upper = new THREE.Group(), grip = createGrip(side);
    hand.add(part('driver_hand'));
    fore.add(part('driver_fore'));
    upper.add(part('driver_upper'));
    if (side > 0) for (const g of [hand, fore, upper]) g.children[0].scale.x *= -1; // левая — зеркало правой
    for (const g of [fore, upper]) g.children[0].scale.multiply(SLIM);
    tilt.add(hand);
    root.add(fore, upper);
    return { side, hand, fore, upper, grip, shoulder: new THREE.Vector3(side * 0.2, -0.29, -0.2), wrist: WRIST.clone().setX(WRIST.x * -side) };
  });
  const lap = part('driver_lap');
  root.add(lap);
  const show = (on) => ((lap.visible = on), arms.forEach((m) => [m.hand, m.fore, m.upper].forEach((o) => (o.visible = on))));
  function update(dt, turn) {
    arms.forEach((m, i) => {
      const { at, off } = m.grip.update(Math.min(dt, 0.1), turn, arms[1 - i].grip), r = R + off * 0.03;
      m.hand.position.set(m.side * Math.cos(at) * r, m.side * Math.sin(at) * r, Z - off * 0.05);
      m.hand.rotation.set(0, 0, at);
      // от запястья к локтю и плечу: локоть смотрит вниз и наружу
      m.hand.updateMatrix();
      tilt.updateMatrix();
      a.copy(m.wrist).applyMatrix4(m.hand.matrix).applyMatrix4(tilt.matrix);
      way.subVectors(m.shoulder, a);
      const far = way.length(), d = Math.min(far, FORE + UPPER - 0.004);
      way.divideScalar(far);
      const along = (d * d + FORE * FORE - UPPER * UPPER) / (2 * d), out = Math.sqrt(Math.max(0, FORE * FORE - along * along));
      pole.set(m.side * 0.55, -1, 0);
      pole.addScaledVector(way, -pole.dot(way)).normalize();
      b.copy(a).addScaledVector(way, along).addScaledVector(pole, out);
      m.fore.position.copy(a);
      m.fore.quaternion.setFromUnitVectors(BACK, pole.subVectors(b, a).normalize());
      m.upper.position.copy(b);
      m.upper.quaternion.setFromUnitVectors(BACK, pole.subVectors(m.shoulder, b).normalize());
    });
  }
  update(0, 0);
  return { update, show };
}

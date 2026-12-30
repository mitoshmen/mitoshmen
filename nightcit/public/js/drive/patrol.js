// Патрульные машины на экране: кузов из Blender, маячки и цветной отсвет на снегу. Свои преследователи и те, что гонятся за другими игроками.
import * as THREE from 'three';
import { BRAKE, HEAD, makeCar } from './carmodel.js';
import { CARS, patrolOf } from './physics.js';
import { glowTexture } from './streets.js';

const TINT = { red: 0xff2010, blue: 0x2048ff };

export function createPatrols(scene, city) {
  const shown = new Map(), at = new THREE.Vector3();
  const light = (color, flat) => new (flat ? THREE.MeshBasicMaterial : THREE.SpriteMaterial)({ map: glowTexture(), color, blending: THREE.AdditiveBlending, transparent: true, opacity: flat ? 0.4 : 0.85, depthWrite: false });
  const kit = { red: [light(TINT.red), light(TINT.red, true)], blue: [light(TINT.blue), light(TINT.blue, true)] }, pool = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  function make(id) {
    const car = makeCar(patrolOf(id), CARS.kuzet.color, { plate: `0${(id.length * 7 + id.charCodeAt(id.length - 1)) % 90 + 10} KZT 02`, pooled: true });
    car.root.rotation.order = 'YXZ';
    const flare = new THREE.Sprite(kit.red[0]), spill = new THREE.Mesh(pool, kit.red[1]);
    flare.position.set(0, 1.56, -0.3);
    spill.position.y = 0.16;
    spill.renderOrder = flare.renderOrder = 3;
    car.root.add(flare, spill);
    scene.add(car.root);
    const o = { car, flare, spill, x: null, z: 0, steer: 0 };
    shown.set(id, o);
    return o;
  }

  return {
    cars: () => [...shown.values()].map((o) => o.car),
    // list: { id, x, z, y, h, v, brake, steer?, smooth? } — smooth: координаты пришли по сети, двигаем плавно
    show(list, dt, t, night, blink) {
      const alive = new Set();
      list.forEach((u, i) => {
        alive.add(u.id);
        const o = shown.get(u.id) ?? make(u.id), { root } = o.car, first = o.x === null || Math.hypot(u.x - root.position.x, u.z - root.position.z) > 40;
        const k = first || !u.smooth ? 1 : Math.min(1, dt * 9), ox = root.position.x, oz = root.position.z;
        root.position.set(ox + (u.x - ox) * k, 0, oz + (u.z - oz) * k);
        o.y = first || !u.smooth ? u.y ?? 0 : o.y;
        if (u.smooth) o.y += (Math.max(city.decks.at(root.position.x, root.position.z, o.y, u.h), o.y > -1 ? city.ground?.(root.position.x, root.position.z) ?? 0 : -99) - o.y) * k;
        root.position.y = o.y;
        const turn = Math.atan2(Math.sin(u.h - root.rotation.y), Math.cos(u.h - root.rotation.y));
        root.rotation.set(-(u.climb ?? 0), root.rotation.y + turn * k, 0);
        o.x = u.x;
        o.car.roll(first ? 0 : at.set(root.position.x - ox, 0, root.position.z - oz).dot(new THREE.Vector3(Math.sin(u.h), 0, Math.cos(u.h))), u.steer ?? -turn * 2);
        o.car.lights(HEAD | (u.brake ? BRAKE : 0), night, blink);
        const lit = o.car.beacon(t + i * 0.23);
        o.flare.visible = !!lit;
        o.spill.visible = !!lit && night > 0.1;
        if (!lit) return;
        [o.flare.material, o.spill.material] = kit[lit];
        o.flare.position.x = lit === 'red' ? 0.4 : -0.4;
        o.flare.scale.setScalar(1.7 + night * 2.6);
        o.spill.scale.set(12, 1, 12);
        o.spill.position.x = lit === 'red' ? 2 : -2;
      });
      for (const [id, o] of shown) if (!alive.has(id)) {
        scene.remove(o.car.root);
        shown.delete(id);
      }
    },
  };
}

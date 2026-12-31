// Буксир с тросом: приезжает машина помощи, цепляет трос и везёт до АЗС или СТО. Так же игрок берёт на трос игрока.
import * as THREE from 'three';
import { FIT, makeCar, loadFlow } from './carmodel.js';
import { FAST, ROPE, haul, pointAt } from './hitch.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HELPER = 'kruzak', PAINT = 0xf0a01c;
export function createTow({ scene, me, path, others, blocked, dark, rise, say, bar }) {
  let run = null, line = null, mate = null;
  const rope = () => {
    if (!line) {
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 6 * 3), 3));
      geo.setIndex(Array.from({ length: 11 }, (_, i) => Array.from({ length: 6 }, (_, k) => { const a = i * 6 + k, b = i * 6 + (k + 1) % 6; return [a, a + 6, b, b, a + 6, b + 6]; })).flat(2));
      line = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xe87a1c, side: THREE.DoubleSide }));
      line.frustumCulled = false;
      scene.add(line);
    }
    line.visible = true;
    return line;
  };
  // трос провисает, когда натяжение слабое
  function string(a, b) {
    const o = rope(), p = o.geometry.attributes.position, far = Math.hypot(b.x - a.x, b.z - a.z), sag = Math.max(0.03, (ROPE - far) * 0.35), dx = (b.x - a.x) / (far || 1), dz = (b.z - a.z) / (far || 1);
    for (let i = 0; i < 12; i++) {
      const k = i / 11, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * sag, z = a.z + (b.z - a.z) * k;
      for (let c = 0; c < 6; c++) { const t = (c / 6) * Math.PI * 2; p.setXYZ(i * 6 + c, x + Math.cos(t) * 0.022 * -dz, Math.max(0.03 + rise(x, z, a.y), y + Math.sin(t) * 0.022), z + Math.cos(t) * 0.022 * dx); }
    }
    p.needsUpdate = true;
    o.geometry.computeVertexNormals();
  }
  const noseOf = (car) => { const f = FIT[car.kind ?? me().kind].nose - 0.08; return { x: car.x + Math.sin(car.heading) * f, y: (car.y ?? 0) + 0.42, z: car.z + Math.cos(car.heading) * f }; };
  function stop() {
    if (line) line.visible = false;
    if (run?.car) {
      scene.remove(run.car.root);
      run.car.scrap?.();
    }
    run = mate = null;
    document.body.classList.remove('towed');
  }
  const seat = (s) => { // поставить буксир на путь
    const p = pointAt(run.route, s), { root } = run.car;
    root.position.set(p.x, rise(p.x, p.z, root.position.y), p.z);
    root.rotation.y += wrap(p.h - root.rotation.y) * (run.set ? Math.min(1, run.v * 0.03 + 0.02) : 1);
    run.set = true;
    return p;
  };
  function finish(dt, m) { // темнеет, и машина уже на месте
    if (run.over && (run.over += dt) > 0.4) {
      const { done } = run;
      stop();
      m.speed = 0;
      done();
      dark(false);
    }
    return true;
  }
  return {
    get on() { return !!run; },
    get mate() { return mate; },
    get kind() { return run?.mode; },
    get car() { return run?.car ? { x: run.car.root.position.x, z: run.car.root.position.z } : null; },
    // вызвать буксир: to — { x, z, heading? }, title; done зовут в конце
    async call(to, done) {
      if (run) return false;
      const m = me(), route = path({ x: m.x, z: m.z, h: m.heading }, to) ?? null;
      if (!route || route.len < 25) return false;
      await loadFlow(HELPER).catch(() => {});
      const car = makeCar(HELPER, PAINT, { plate: '911 QLA 02' });
      car.root.rotation.order = 'YXZ';
      const first = pointAt(route, 0.5); // цепляют, пока темно: машина уже стоит носом по пути
      run = { mode: 'tow', first, route, to, done, s: 0, v: 0, u: -0.35, car, wait: 0, over: 0 };
      dark(true);
      document.body.classList.add('towed');
      return true;
    },
    // игрок взял нас на трос: где он сейчас, спрашиваем каждый кадр
    follow(id, where) { stop(); run = { mode: 'mate', mate: id, where, v: 0 }; mate = id; document.body.classList.add('towed'); },
    // вытащить из сугроба: машина помощи стоит на дороге и сматывает трос. spot — место на дороге
    async winch(spot, done) {
      if (run) return false;
      await loadFlow(HELPER).catch(() => {});
      const m = me(), car = makeCar(HELPER, PAINT, { plate: '911 QLA 02' }), far = Math.hypot(spot.x - m.x, spot.z - m.z);
      car.root.position.set(spot.x + Math.sin(spot.heading) * 5, 0, spot.z + Math.cos(spot.heading) * 5);
      car.root.position.y = rise(car.root.position.x, car.root.position.z, m.y ?? 0);
      car.root.rotation.y = spot.heading;
      run = { mode: 'winch', done, car, u: -0.35, over: far > 60 ? 0.01 : 0, rope: 0 };
      dark(true);
      return true;
    },
    skip() {
      if (run?.route) run.u = Math.max(run.u, 1.6), run.s = Math.max(run.s, run.route.len - 0.5);
      else if (run?.mode === 'winch') run.over ||= 0.01, dark(true);
    },
    stop,
    // каждый кадр вместо физики. Возвращает true, пока нас везут
    frame(dt, t, blink) {
      if (!run) return false;
      const m = me(), nose = FIT[m.kind].nose;
      if (run.mate) {
        const it = run.where();
        if (!it || Math.hypot(it.x - m.x, it.z - m.z) > 45) return stop(), say('Трос отцепился', 3500), false;
        const tail = FIT[it.kind].tail + 0.1, hook = { x: it.x + Math.sin(it.h) * tail, y: (it.y ?? 0) + 0.45, z: it.z + Math.cos(it.h) * tail }, go = haul(m, hook, nose);
        m.speed += (go / Math.max(dt, 1e-3) - m.speed) * Math.min(1, dt * 8);
        string(noseOf(m), hook);
        return true;
      }
      run.u += dt;
      if (run.u < 0) return (m.speed = 0), true;
      if (!run.shown) {
        run.shown = true;
        scene.add(run.car.root);
        if (run.route) {
          Object.assign(m, { x: run.first.x, z: run.first.z, heading: run.first.h });
          seat((run.s = Math.min(run.route.len, 0.5 + nose + ROPE - 0.3 - FIT[HELPER].tail)));
        }
        run.car.root.updateMatrixWorld();
        dark(false);
      }
      if (run.mode === 'winch') {
        const { root } = run.car, tail = FIT[HELPER].tail + 0.12, hook = { x: root.position.x + Math.sin(root.rotation.y) * tail, y: root.position.y + 0.55, z: root.position.z + Math.cos(root.rotation.y) * tail }, n = noseOf(m), far = Math.hypot(hook.x - n.x, hook.z - n.z);
        run.car.lights(1 | 2 | 4, 1, blink);
        run.rope ||= Math.max(far, 1);
        if (run.u > 1.4 && !run.over) run.rope = Math.max(ROPE * 0.8, run.rope - dt * 1.7);
        m.speed = Math.min(2, haul(m, hook, nose, run.rope) / Math.max(dt, 1e-3));
        string(noseOf(m), hook);
        if (!run.over && (run.rope <= ROPE * 0.8 || run.u > 45 || blocked(m.x, m.z))) run.over = 0.01, dark(true);
        return finish(dt, m);
      }
      // перед буксиром кто-то стоит — ждём, но не вечно
      const { root } = run.car, sin = Math.sin(root.rotation.y), cos = Math.cos(root.rotation.y);
      const ahead = others().some((o) => { const dx = o.x - root.position.x, dz = o.z - root.position.z, a = dx * sin + dz * cos; return a > 2 && a < 6 + run.v * 1.2 && Math.abs(dx * cos - dz * sin) < 1.5; });
      run.wait = ahead ? run.wait + dt : 0;
      const p1 = pointAt(run.route, run.s), p2 = pointAt(run.route, Math.min(run.route.len, run.s + 14)), bend = Math.abs(wrap(p2.h - p1.h)), left = run.route.len - run.s;
      const want = run.u < 1.6 ? 0 : ahead && run.wait < 4 ? 0 : Math.min(FAST, 4 + 9.5 / (1 + bend * 3), 1.2 + left * 0.45);
      run.v += Math.max(-5 * dt, Math.min(1.9 * dt, want - run.v));
      run.s = Math.min(run.route.len, run.s + run.v * dt);
      seat(run.s);
      run.car.roll(run.v * dt, 0);
      run.car.lights(1 | 2 | 4, 1, blink);
      const tail = FIT[HELPER].tail + 0.12, hook = { x: root.position.x + Math.sin(root.rotation.y) * tail, y: root.position.y + 0.55, z: root.position.z + Math.cos(root.rotation.y) * tail };
      const go = haul(m, hook, nose);
      m.speed = go / Math.max(dt, 1e-3);
      string(noseOf(m), hook);
      bar(run.s / run.route.len, left);
      if (left < 0.8 && !run.over) run.over = 0.01, dark(true);
      return finish(dt, m);
    },
    // мы сами тянем игрока: рисуем трос от своей кормы к его носу
    pulling(it) {
      if (!it) { if (!run && line) line.visible = false; return; }
      const m = me(), tail = FIT[m.kind].tail + 0.1;
      string(noseOf({ x: it.x, y: it.y, z: it.z, heading: it.h, kind: it.kind }), { x: m.x + Math.sin(m.heading) * tail, y: (m.y ?? 0) + 0.45, z: m.z + Math.cos(m.heading) * tail });
    },
  };
}

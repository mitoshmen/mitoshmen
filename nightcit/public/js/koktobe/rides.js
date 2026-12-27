// Поездки: канатка, колесо обозрения, горка, лифт телебашни, бинокль. Каждая — { frame(dt, t) → false, когда кончилась }.
import * as THREE from 'three';
import { X0, createTrack, rollCart } from './plan.js';
import { bearing } from './view.js';
import { PLACES } from '../drive/places.js';

const pi = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCable(k) {
  const { from, dir, len, slope, post, ground } = k.plan.cable, side = [-dir[1], dir[0]], lane = 2.6, turn = Math.atan2(-dir[1], dir[0]);
  const at = (s, way) => [from[0] + dir[0] * s + side[0] * lane * way, from[1] - slope * s - Math.sin(Math.min(1, s / post) * pi) * 1.4 * (s < post ? 1 : 0), from[2] + dir[1] * s + side[1] * lane * way];
  for (const way of [-1, 1]) {
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => new THREE.Vector3(...at((i / 25) * len, way))));
    k.root.add(new THREE.Mesh(new THREE.TubeGeometry(line, 60, 0.05, 5), new THREE.MeshLambertMaterial({ color: 0x30343c })));
  }
  const pylon = k.model('pylon'), head = at(post, 0);
  pylon.position.set(head[0], head[1] - 0.8, head[2]);
  pylon.rotation.y = turn;
  pylon.scale.y = (head[1] - ground) / 34;
  k.root.add(pylon);
  const cabins = Array.from({ length: 8 }, () => {
    const c = new THREE.Group();
    c.add(k.model('cabin'), k.model('cabin_glass'));
    c.rotation.y = turn;
    k.root.add(c);
    return c;
  });
  const put = (c, s, way, t) => {
    c.position.set(...at(s, way));
    c.rotation.x = Math.sin(t * 0.9 + s) * 0.02;
  };
  let taken = null;
  return {
    tick(t) {
      cabins.forEach((c, i) => {
        if (c === taken) return;
        const u = (t * 4.5 + (i * 2 * len) / cabins.length) % (2 * len);
        put(c, u < len ? len - u : u - len, u < len ? 1 : -1, t);
      });
    },
    // подъём из города; вид можно крутить
    ride(up, done) {
      const cabin = (taken = cabins[0]);
      let s = up ? len : 2;
      k.ui.open(up ? 'Поднимаемся на Көк-Төбе' : 'Спускаемся в город', { off: 'Пропустить' });
      k.look(Math.atan2(-dir[0], -dir[1]) + (up ? 0.15 : 0), 0.12);
      return {
        frame(dt, t) {
          s += (up ? -1 : 1) * 11 * dt * clamp(Math.min(s, len - s) / 14 + 0.25, 0.25, 1);
          put(cabin, s, 1, t);
          const p = cabin.position;
          k.place(p.x, p.y - 4.1, p.z);
          k.eyes(p.x, p.y - 2.95, p.z, 0);
          return up ? s > 2 : s < len * 0.62;
        },
        end() {
          taken = null;
          done();
        },
      };
    },
  };
}

export function createWheel(k) {
  const SIZE = 1.45, x = -32, z = 8, hub = 12.4 * SIZE, R = 10 * SIZE, legs = k.prop('ferris_legs', x, 0, z, -pi / 2, SIZE);
  k.root.add(legs);
  const wheel = new THREE.Group(), ring = k.prop('ferris_ring', 0, 0, 0, 0, SIZE);
  wheel.position.set(x, hub, z);
  wheel.rotation.y = -pi / 2;
  wheel.add(ring);
  k.root.add(wheel);
  const cabins = Array.from({ length: 12 }, () => {
    const c = k.prop('gondola', 0, 0, 0, 0, SIZE);
    wheel.add(c);
    return c;
  });
  let turn = 0, riding = null;
  const low = (i) => turn + (i / 12) * 2 * pi;
  return {
    tick(dt) {
      turn += dt * (riding === null ? 0.055 : 0.105);
      ring.rotation.z = turn;
      cabins.forEach((c, i) => c.position.set(Math.cos(low(i)) * R, Math.sin(low(i)) * R, 0));
    },
    ride() {
      // садимся в ту кабинку, что сейчас внизу
      riding = cabins.reduce((best, _, i) => (Math.sin(low(i)) < Math.sin(low(best)) ? i : best), 0);
      const start = turn, panes = [];
      cabins[riding].traverse((o) => o.isMesh && /glass|window|pane/.test(o.material.name) && panes.push(o));
      for (const o of panes) o.visible = false; // изнутри стекло прозрачное
      let high = false;
      k.ui.open('Колесо обозрения', { off: 'Сойти' });
      k.look(pi / 2, 0.02);
      const p = new THREE.Vector3();
      return {
        frame() {
          cabins[riding].getWorldPosition(p);
          p.x -= X0;
          k.place(p.x, p.y - 2.9, p.z);
          k.eyes(p.x, p.y - 1.72, p.z, 0);
          k.ui.info(`Высота ${Math.max(0, Math.round(p.y - 3))} м`);
          if (!high && turn - start > pi) {
            high = true;
            k.note('Самый верх. Слева горы, справа город');
          }
          return turn - start < 2 * pi;
        },
        end() {
          riding = null;
          for (const o of panes) o.visible = true;
          k.stand('wheel');
        },
      };
    },
  };
}

export function createCoaster(k) {
  const track = createTrack(k.plan), cart = k.model('cart'), a = new THREE.Vector3(), b = new THREE.Vector3();
  k.root.add(cart);
  const set = (s) => {
    a.set(...track.point(s));
    b.set(...track.point(s + 1.2));
    cart.position.copy(a);
    cart.lookAt(b.x + X0, b.y, b.z);
  };
  set(0);
  return {
    track,
    ride() {
      const me = { s: 0, v: 3, clock: 0, time: 0 };
      let bank = 0, before = null, wind = 0, told = false;
      k.ui.open('Горка по склону', { hold: 'Тормоз', off: 'Сойти' });
      k.look(0, 0.1);
      return {
        frame(dt, t) {
          const brake = k.ui.held() || k.keys.has('KeyS') || k.keys.has('ArrowDown') || k.keys.has('Space');
          for (let i = 0; i < 4; i++) rollCart(track, me, dt / 4, brake);
          set(me.s);
          const heading = Math.atan2(-(b.x - a.x), -(b.z - a.z)), rise = Math.atan2(b.y - a.y, 1.2);
          const bend = before === null ? 0 : Math.atan2(Math.sin(heading - before), Math.cos(heading - before)) / Math.max(dt, 0.001);
          before = heading;
          bank += (clamp(bend * me.v * 0.022, -0.32, 0.32) - bank) * Math.min(1, dt * 5);
          cart.rotateZ(-bank);
          k.place(a.x, a.y - 0.05, a.z, heading + pi, true);
          k.center(dt); // взгляд сам возвращается вперёд
          if (k.first()) k.eyes(a.x, a.y + 1.3, a.z, heading, rise * 0.9 + Math.sin(t * 34) * 0.0012 * me.v * 0.25, bank * 0.7);
          else k.behind(a.x, a.y + 1.1, a.z, heading, 5.2, rise);
          if ((wind += dt * me.v) > 9) {
            wind = 0;
            k.sound.rattle(Math.min(1, me.v / 18));
          }
          k.ui.info(`${Math.round(me.v * 3.6)} км/ч · ${(me.time || me.clock).toFixed(1)} с`);
          if (me.time && !told) {
            told = true;
            const best = k.record('coaster', me.time, true);
            k.note(best ? `Спуск за ${me.time.toFixed(1)} с. Это ваш рекорд!` : `Спуск за ${me.time.toFixed(1)} с. Лучший ${k.best('coaster').toFixed(1)} с. Без тормоза быстрее`, 6000);
          }
          return me.s < track.long - 1.5;
        },
        end() {
          set(0);
          k.stand('coaster');
        },
      };
    },
  };
}

export function liftRide(k, up) {
  let clock = 0, moved = false;
  k.ui.open('Лифт телебашни', {});
  k.ui.veil(true);
  return {
    frame(dt) {
      clock += dt;
      const part = clamp((clock - 0.4) / 2.6, 0, 1), soft = part * part * (3 - 2 * part);
      k.ui.info(`${Math.round((up ? soft : 1 - soft) * 146)} м`);
      if (!moved && clock > 0.5) {
        moved = true;
        k.stand(up ? 'back' : 'up');
      }
      k.eyes(k.self.x - X0, k.self.y + 1.6, k.self.z, 0);
      return clock < 3.3;
    },
    end() {
      k.ui.veil(false);
      if (up) k.note('146 метров над вершиной. Обойдите площадку вокруг: город, горы, Медеу', 6000);
    },
  };
}

// бинокль: сильное увеличение, взгляд тянут пальцем, у известных зданий подписаны имена
export function scope(k, spot) {
  const stand = { x: k.self.x - X0, y: k.self.y + 1.66, z: k.self.z }, signs = k.plan.views.filter(([id]) => PLACES[id]).map((v) => ({ id: v[0], ...bearing(v) }));
  const box = document.getElementById('scope'), names = document.getElementById('scope-names'), tags = Array.from({ length: 6 }, () => names.appendChild(document.createElement('span')));
  const v = new THREE.Vector3();
  let zoom = 15;
  k.ui.open('Бинокль', { off: 'Убрать бинокль' });
  k.look(spot.turn + pi, 0.045);
  k.calm(0.22);
  k.panorama.zoom(true);
  for (const o of k.stands) o.visible = false;
  box.hidden = false;
  const wheel = (e) => (zoom = clamp(zoom + Math.sign(e.deltaY) * 1.5, 7, 24));
  addEventListener('wheel', wheel, { passive: true });
  return {
    frame() {
      const [yaw, pitch] = k.view();
      k.hide(); // смотрим своими глазами
      k.limit(-0.12, 0.3);
      k.camera.fov = zoom;
      k.camera.updateProjectionMatrix();
      k.eyes(stand.x, stand.y, stand.z, 0);
      const seen = signs.map((s) => ({ s, off: Math.hypot(Math.atan2(Math.sin(s.yaw - yaw), Math.cos(s.yaw - yaw)), s.up + pitch) })).filter((q) => q.off < THREE.MathUtils.degToRad(zoom) * 0.62)
        .sort((p, q) => p.off - q.off);
      const put = [];
      for (const { s } of seen) {
        if (put.length === tags.length) break;
        v.set(-Math.sin(s.yaw) * Math.cos(s.up), Math.sin(s.up), -Math.cos(s.yaw) * Math.cos(s.up)).multiplyScalar(900).add(k.camera.position).project(k.camera);
        const x = (v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v.y * 0.5) * innerHeight;
        if (put.every((q) => Math.abs(q.y - y) > 24 || Math.abs(q.x - x) > 250)) put.push({ x, y, s });
      }
      tags.forEach((el, i) => {
        el.hidden = !put[i];
        if (!put[i]) return;
        el.textContent = `${PLACES[put[i].s.id]} · ${(put[i].s.far / 1000).toFixed(1)} км`;
        el.style.translate = `${put[i].x}px ${put[i].y}px`;
      });
      return true;
    },
    end() {
      removeEventListener('wheel', wheel);
      box.hidden = true;
      names.replaceChildren();
      k.panorama.zoom(false);
      for (const o of k.stands) o.visible = true;
      k.calm(1);
      k.lens();
    },
  };
}

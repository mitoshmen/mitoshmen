// Игры парка: тир, скалодром, автодром, ферма
import * as THREE from 'three';
import { X0 } from './plan.js';

const pi = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), roll = (a, b) => a + Math.random() * (b - a);

// ---------- тир: 30 секунд, три полки ----------
export function createShoot(k) {
  const shelves = [[35.5, 0.92], [38.6, 1.87], [41.5, 2.82]], group = new THREE.Group(), things = [];
  k.root.add(group);
  const KINDS = [['duck', 10, 0], ['duck', 10, 0], ['duck', 10, 0], ['duck', 10, 0], ['target', 20, 1], ['target', 20, 1], ['target', 20, 1], ['can', 15, 2], ['can', 15, 2], ['can', 15, 2], ['can', 15, 2]];
  KINDS.forEach(([name, points, row], i) => {
    const node = k.model(name), z = row === 0 ? 4 + i * 3.1 : row === 1 ? 5.5 + (i - 4) * 4.4 : 4.6 + (i - 7) * 3.5;
    node.position.set(shelves[row][0], shelves[row][1], z);
    node.rotation.y = name === 'duck' ? 0 : -pi / 2;
    node.scale.setScalar(name === 'duck' ? 1.25 : name === 'can' ? 1.1 : 1.15);
    group.add(node);
    things.push({ node, name, points, home: z, down: 0, dir: i % 2 ? 1 : -1, wait: roll(1, 4) });
  });
  const rifle = k.model('rifle'), ray = new THREE.Raycaster(), flash = new THREE.PointLight(0xffd080, 0, 6);
  rifle.visible = false;
  k.root.add(rifle, flash);
  let live = false;
  const idle = (dt) => {
    for (const q of things) {
      const p = q.node.position;
      if (q.name === 'duck') {
        p.z += q.dir * dt * (live ? 2.6 : 1.1);
        if (p.z < 3.8 || p.z > 16.2) q.dir *= -1;
        q.node.rotation.y = q.dir > 0 ? 0 : pi;
        p.y = shelves[0][1] + Math.abs(Math.sin(p.z * 2.2)) * 0.06;
      }
      if (q.down > 0) {
        q.down -= dt;
        q.node.rotation.x = q.name === 'duck' ? 0 : 0;
        q.node.scale.y = Math.max(0.05, q.node.scale.y - dt * 9);
        if (q.down <= 0) q.node.scale.setScalar(q.name === 'duck' ? 1.25 : 1.12);
      } else if (q.name === 'target' && live) {
        if ((q.wait -= dt) < 0) q.wait = roll(2.4, 4.4);
        const show = q.wait > 1.1 ? 1 : 0.02;
        q.node.scale.y += (show * 1.15 - q.node.scale.y) * Math.min(1, dt * 10);
      }
    }
  };
  return {
    tick: idle,
    ride() {
      let left = 30, score = 0, kick = 0, load = 0, shots = 0, hits = 0;
      live = true;
      rifle.visible = true;
      const aim = new THREE.Vector3(38, 1.9, 10);
      k.ui.open('Тир: нажимайте на мишени', { off: 'Хватит' });
      const wide = () => (innerWidth < innerHeight ? 74 : 46);
      return {
        frame(dt) {
          left -= dt;
          load -= dt;
          kick = Math.max(0, kick - dt * 6);
          flash.intensity = Math.max(0, flash.intensity - dt * 160);
          k.camera.fov = wide();
          k.camera.updateProjectionMatrix();
          k.camera.position.set(X0 + 27.1 - kick * 0.05, 2.0, 10);
          k.camera.lookAt(X0 + 38, 1.95, 10);
          k.place(27, k.ground.walk(10), 10);
          rifle.position.set(27.9 - kick * 0.12, 1.62, 10.22);
          rifle.lookAt(aim.x + X0, aim.y - 0.05, aim.z);
          k.ui.info(`${Math.max(0, Math.ceil(left))} с · ${score} очков`);
          return left > 0;
        },
        tap(x, y) {
          if (load > 0 || left <= 0) return;
          load = 0.24;
          kick = 1;
          shots++;
          k.sound.shot();
          flash.position.set(28.9, 1.75, 10.1);
          flash.intensity = 26;
          ray.setFromCamera(new THREE.Vector2(x, y), k.camera);
          const wall = ray.ray.at(12, new THREE.Vector3());
          aim.set(wall.x - X0, wall.y, wall.z);
          const hit = ray.intersectObjects(things.filter((q) => q.down <= 0 && q.node.scale.y > 0.4).map((q) => q.node), true)[0];
          if (!hit) return;
          const q = things.find((o) => { for (let n = hit.object; n; n = n.parent) if (n === o.node) return true; return false; });
          const middle = q.name === 'target' && Math.hypot(hit.point.y - q.node.position.y - 0.48, hit.point.z - q.node.position.z) < 0.14;
          q.down = roll(1.4, 2.4);
          hits++;
          score += middle ? 40 : q.points;
          k.sound.ding(middle ? 1500 : q.name === 'can' ? 620 : 980);
          k.sparks(hit.point.x - X0, hit.point.y, hit.point.z, middle ? 0xffd23f : 0xffffff, 10);
        },
        end() {
          live = rifle.visible = false;
          flash.intensity = 0;
          for (const q of things) if (q.name === 'target') q.node.scale.setScalar(1.15);
          k.lens();
          k.stand('shoot');
          if (left > 0 && !shots) return;
          k.note(k.record('shoot', score) ? `${score} очков, попаданий ${hits} из ${shots}. Рекорд!` : `${score} очков, попаданий ${hits} из ${shots}. Рекорд ${k.best('shoot')}`, 6000);
        },
      };
    },
  };
}

// ---------- скалодром: светящийся зацеп слева или справа ----------
export function createClimb(k) {
  const hold = k.model('hold'), WALL = 33.05, MID = 34.3;
  hold.visible = false;
  k.root.add(hold);
  return {
    ride() {
      const way = [];
      for (let i = 0, y = 1.7; y < 10.9; i++, y += roll(0.5, 0.68)) way.push([clamp(MID + (Math.random() < 0.5 ? -1 : 1) * roll(0.35, 1.5) + Math.sin(i * 0.7) * 1.1, 30.9, 37.8), y]);
      let n = 0, clock = 0, left = 3, z = MID, y = 0, slip = 0, last = MID, began = false;
      hold.visible = true;
      k.ui.open('Скалодром', { off: 'Спуститься' });
      k.note('Зелёный зацеп слева — нажмите левую половину экрана (или A), справа — правую (или D)', 6000);
      const pace = () => Math.max(0.75, 1.75 - n * 0.055);
      const grab = (right) => {
        if (n >= way.length || slip > 0) return;
        began = true;
        if ((way[n][0] > z) === right) {
          last = z;
          [z] = way[n];
          n++;
          left = pace();
          k.sound.ding(420 + n * 45, 0.05);
          k.sparks(WALL, way[n - 1][1], z, 0xffffff, 4);
        } else fall();
      };
      const fall = () => {
        slip = 0.6;
        n = Math.max(0, n - 3);
        left = 2.2;
        z = n ? way[n - 1][0] : MID;
        k.sound.thud();
        k.ui.info('Сорвались! Страховка держит');
      };
      let bodyY = 0, bodyZ = MID, armed = true;
      return {
        frame(dt, t) {
          if (began) clock += dt;
          slip = Math.max(0, slip - dt);
          if (began && n < way.length && slip <= 0 && (left -= dt) < 0) fall();
          const right = k.keys.has('KeyD') || k.keys.has('ArrowRight'), leftKey = k.keys.has('KeyA') || k.keys.has('ArrowLeft');
          if ((right || leftKey) && armed) grab(right);
          armed = !(right || leftKey);
          y = n ? way[n - 1][1] - 1.55 : k.ground.walk(MID);
          bodyY += (y - bodyY) * Math.min(1, dt * 7);
          bodyZ += ((z + last) / 2 - bodyZ) * Math.min(1, dt * 7);
          k.place(WALL - 0.42, bodyY, bodyZ, pi / 2, false, n > 0 && Math.abs(y - bodyY) > 0.05);
          const next = way[n];
          hold.visible = !!next;
          if (next) hold.position.set(WALL - 0.06, next[1], next[0]);
          hold.scale.setScalar(1.15 + Math.sin(t * 9) * 0.25);
          k.camera.position.set(X0 + WALL - (innerWidth < innerHeight ? 7.4 : 5.6), bodyY + 1.9, bodyZ * 0.6 + MID * 0.4 + 0.8);
          k.camera.lookAt(X0 + WALL, bodyY + 1.75, bodyZ * 0.7 + MID * 0.3);
          if (slip <= 0) k.ui.info(began ? `${Math.round(bodyY)} м · ${clock.toFixed(1)} с` : 'Начните с первого зацепа', began ? left / pace() : null);
          return n < way.length || Math.abs(y - bodyY) > 0.1;
        },
        tap: (x) => grab(x > 0),
        end() {
          hold.visible = false;
          const up = n >= way.length;
          k.stand('climb');
          if (!up) return;
          k.sound.bell();
          k.sparks(32.4, 11.2, MID, 0xffd23f, 40);
          k.note(k.record('climb', clock, true) ? `Вершина за ${clock.toFixed(1)} с. Рекорд!` : `Вершина за ${clock.toFixed(1)} с. Рекорд ${k.best('climb').toFixed(1)} с`, 6000);
        },
      };
    },
  };
}

// ---------- автодром ----------
export function createBumpers(k) {
  const HALF = [-9.2, 13.2, 46.2, 59.8], COLORS = [0xe23b3b, 0x2f7de0, 0xf2b01e, 0x2fae62, 0xa346d8, 0xff7a2a, 0x1fb5bd, 0xf05b9a];
  const cars = COLORS.map((color, i) => {
    const node = k.model('bumper', color);
    k.root.add(node);
    return { node, x: -7 + (i % 4) * 6, z: 49 + Math.floor(i / 4) * 7, vx: 0, vz: 0, h: i, goal: null, hurt: 0, wait: i * 0.3 };
  });
  const drivers = cars.slice(1).map((c, i) => {
    const who = k.person({ g: i % 2, outfit: i % 3, hair: i % 3, hairColor: i % 5, skin: i % 4, color: COLORS[(i + 3) % 8], hat: i % 3 === 0 });
    who.root.traverse((o) => o.isSprite && (o.visible = false));
    k.root.add(who.root);
    return who;
  });
  let mine = null, hits = 0;
  function step(dt) {
    cars.forEach((c, i) => {
      let gas = 0, turn = 0;
      if (c === mine) {
        const down = (a, b) => (k.keys.has(a) || k.keys.has(b) ? 1 : 0);
        gas = clamp(down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - k.stick.y, -0.7, 1);
        turn = clamp(down('KeyA', 'ArrowLeft') - down('KeyD', 'ArrowRight') - k.stick.x, -1, 1);
      } else {
        // бот едет к случайной точке, а иногда целится в вас
        if (!c.goal || (c.wait -= dt) < 0 || Math.hypot(c.goal[0] - c.x, c.goal[1] - c.z) < 1.5) {
          c.wait = roll(2, 5);
          c.goal = mine && Math.random() < 0.35 ? [mine.x, mine.z] : [roll(HALF[0], HALF[1]), roll(HALF[2], HALF[3])];
        }
        const want = Math.atan2(c.goal[0] - c.x, c.goal[1] - c.z), off = Math.atan2(Math.sin(want - c.h), Math.cos(want - c.h));
        turn = clamp(off * 1.6, -1, 1);
        gas = mine ? 0.72 - Math.min(0.4, Math.abs(off) * 0.2) : 0.42;
      }
      if (c.hurt > 0) c.hurt -= dt;
      c.h += turn * dt * 2.5;
      const push = gas * 9 * dt, drag = Math.exp(-dt * 1.55), fx = Math.sin(c.h), fz = Math.cos(c.h), along = c.vx * fx + c.vz * fz, slide = Math.exp(-dt * 3);
      c.vx = (fx * along + (c.vx - fx * along) * slide) * drag + fx * push;
      c.vz = (fz * along + (c.vz - fz * along) * slide) * drag + fz * push;
      c.x += c.vx * dt;
      c.z += c.vz * dt;
      if (c.x < HALF[0] || c.x > HALF[1]) c.vx *= -0.7;
      if (c.z < HALF[2] || c.z > HALF[3]) c.vz *= -0.7;
      c.x = clamp(c.x, HALF[0], HALF[1]);
      c.z = clamp(c.z, HALF[2], HALF[3]);
    });
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (d > 2.05) continue;
      const nx = dx / d, nz = dz / d, push = (2.05 - d) / 2, hit = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      if (hit <= 0) continue;
      a.vx -= nx * hit * 0.95; a.vz -= nz * hit * 0.95; b.vx += nx * hit * 0.95; b.vz += nz * hit * 0.95;
      if (hit > 1.2 && (a === mine || b === mine)) {
        const other = a === mine ? b : a, front = (a === mine ? 1 : -1) * (nx * Math.sin(mine.h) + nz * Math.cos(mine.h));
        k.sound.thud(Math.min(1, hit / 5));
        k.sparks((a.x + b.x) / 2, 0.6, (a.z + b.z) / 2, 0xffe08a, 8);
        if (front > 0.4 && other.hurt <= 0) {
          hits++;
          other.hurt = 1.2;
        }
      }
    }
    cars.forEach((c, i) => {
      c.node.position.set(c.x, 0.05, c.z);
      c.node.rotation.y = c.h;
      if (!i) return;
      const who = drivers[i - 1];
      who.root.position.set(c.x - Math.sin(c.h) * 0.3, 0.12, c.z - Math.cos(c.h) * 0.3);
      who.root.rotation.y = c.h;
    });
  }
  return {
    tick(dt, t, near) {
      if (!near) return;
      step(dt);
      for (const who of drivers) k.animate(who, t, dt, false, true);
    },
    ride() {
      [mine] = cars;
      hits = 0;
      let left = 60, cam = mine.h;
      k.ui.open('Автодром: бейте передом', { off: 'Выйти', stick: true });
      return {
        frame(dt) {
          left -= dt;
          k.place(mine.x - Math.sin(mine.h) * 0.3, 0.12, mine.z - Math.cos(mine.h) * 0.3, mine.h, true);
          cam += Math.atan2(Math.sin(mine.h - cam), Math.cos(mine.h - cam)) * Math.min(1, dt * 4);
          const far = innerWidth < innerHeight ? 5.6 : 4.6;
          k.camera.position.set(X0 + clamp(mine.x - Math.sin(cam) * far, -10.6, 14.6), 3.5, clamp(mine.z - Math.cos(cam) * far, 45, 61));
          k.camera.lookAt(X0 + mine.x + Math.sin(cam) * 2, 1, mine.z + Math.cos(cam) * 2);
          k.ui.info(`${Math.max(0, Math.ceil(left))} с · ударов ${hits}`);
          return left > 0;
        },
        end() {
          mine = null;
          k.stand('bump');
          k.note(k.record('bump', hits) ? `Ударов: ${hits}. Рекорд!` : `Ударов: ${hits}. Рекорд ${k.best('bump')}`, 5000);
        },
      };
    },
  };
}

// ---------- ферма: животные гуляют и сбегаются к кормушке ----------
export function createFarm(k) {
  const PENS = [[24, 38, 53, 58.4, 57.0], [24, 38, 61.8, 67, 65.4]]; // границы и кормушка
  const herd = [['ram', 0], ['ram', 0], ['sheep', 0], ['sheep', 0], ['sheep', 0], ['alpaca', 1], ['alpaca', 1], ['goat', 1], ['goat', 1], ['deer', 1]].map(([name, pen], i) => {
    const node = name === 'deer' ? k.prop('deer', 0, 0, 0, 0, 0.62) : k.model(name), p = PENS[pen];
    node.scale.multiplyScalar(roll(0.92, 1.12));
    node.position.set(roll(p[0], p[1]), 0, roll(p[2], p[3]));
    k.root.add(node);
    return { node, pen, h: roll(0, 6), wait: roll(0, 5), goal: null, i };
  });
  let feast = 0;
  return {
    tick(dt, t, near) {
      if (!near) return;
      feast = Math.max(0, feast - dt);
      for (const a of herd) {
        const p = a.node.position, pen = PENS[a.pen];
        if ((a.wait -= dt) < 0) {
          a.goal = feast ? [25.2 + (a.i % 5) * 0.75, pen[4] - 1.1] : Math.random() < 0.6 ? [roll(pen[0], pen[1]), roll(pen[2], pen[3])] : null;
          a.wait = feast ? 2 : roll(2, 6);
        }
        let step = 0;
        if (a.goal) {
          const dx = a.goal[0] - p.x, dz = a.goal[1] - p.z, d = Math.hypot(dx, dz);
          if (d < 0.25) {
            a.goal = null;
            if (feast) a.h = 0;
          } else {
            const want = Math.atan2(dx, dz);
            a.h += Math.atan2(Math.sin(want - a.h), Math.cos(want - a.h)) * Math.min(1, dt * 5);
            step = (feast ? 2.4 : 0.7) * dt;
            p.x += Math.sin(a.h) * Math.min(step, d);
            p.z += Math.cos(a.h) * Math.min(step, d);
          }
        }
        a.node.rotation.y = a.h;
        p.y = step ? Math.abs(Math.sin(t * (feast ? 11 : 6) + a.i)) * 0.05 : 0;
        a.node.rotation.x = !step && feast ? 0.16 + Math.sin(t * 7 + a.i) * 0.05 : 0;
      }
    },
    feed() {
      feast = 14;
      for (const a of herd) a.wait = a.i * 0.12;
      k.sound.ding(700, 0.08);
      for (const z of [57.5, 66]) k.sparks(26.3, 1, z, 0xf2c14e, 14);
      k.note('Насыпали корма. Все бегут к кормушкам', 4000);
    },
  };
}

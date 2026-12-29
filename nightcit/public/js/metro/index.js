// Метро изнутри: зал станции, поезда по общим часам и поездка в вагоне. Модели — tools/build_metro.py, станции и расписание — plan.js.
// Человек ходит по одной и той же комнате: в зале едут поезда, а в вагоне мимо него едет зал.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { reflections } from '../props.js';
import { BELT, CARS, DOORS, EDGE, FAR, GONE, HALF, HALL_SEATS, HERE, LANES, LAST, STATIONS, TRACK, TREADS, blocked, carSeats, climb, laneOf, laneWay, onStairs, rise, sideOf, trainAt, treadAt, treadUnder, tripAt, wait, zone } from './plan.js';
import { master } from '../volume.js';

const $ = (id) => document.getElementById(id);
const SHINE = /^(floor_t|accent_t|granite|steel|steel_dark|gold|glass_dark|seat_gold)$/, SEEN = 72, NOSE = 9.8, INNER = TRACK - 1.5;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const ROOM = [HERE.x - 30, -70, HERE.x + 30, 70];

export function createMetro({ scene, world, self, send, note, time, muted, exit }) {
  const root = new THREE.Group(), hall = new THREE.Group();
  root.position.set(HERE.x, 0, HERE.z);
  root.visible = false;
  root.add(hall);
  const looks = {
    dull: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    shine: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.46, metalness: 0.1, envMap: reflections, envMapIntensity: 0.32 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  };
  const nodes = {}, kits = {}, arts = [];
  let loading = null, open = false, at = 0, trip = null, hallZ = 0, shift = 0, painted = -1, doors = [false, false], gates = [0, 0], steps, level = 0, warned = false, shown = '', told = -1, cars, noses, leaves, tunnels, tables, sound = null, said = 0;

  // ---------- модели: у каждой части до четырёх сеток, по виду материала ----------
  function pack(node, dim = 1) {
    const sets = {}, p = new THREE.Vector3(), n = new THREE.Vector3(), turn = new THREE.Matrix3();
    node.updateMatrixWorld(true);
    node.traverse((o) => {
      if (!o.isMesh) return;
      const { name, color } = o.material, kind = name.startsWith('glow') ? 'glow' : name === 'glass' ? 'glass' : SHINE.test(name) ? 'shine' : 'dull';
      const s = (sets[kind] ??= { pos: [], nor: [], col: [], index: [], tints: [] }), { position, normal, color: shade } = o.geometry.attributes, from = s.pos.length / 3, k = kind === 'glow' ? 1 : dim;
      turn.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
        n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
        s.pos.push(p.x, p.y, p.z);
        s.nor.push(n.x, n.y, n.z);
        s.col.push(shade.getX(i) * color.r * k, shade.getY(i) * color.g * k, shade.getZ(i) * color.b * k);
      }
      for (let i = 0; i < o.geometry.index.count; i++) s.index.push(from + o.geometry.index.getX(i));
      // краска станции: помним одну только тень, цвет придёт с названием
      if (name.endsWith('_t')) s.tints.push({ key: name.slice(0, -2), from, shade: Float32Array.from({ length: position.count }, (_, i) => shade.getX(i) * k) });
    });
    return Object.entries(sets).map(([kind, s]) => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, list] of [['position', s.pos], ['normal', s.nor], ['color', s.col]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
      geometry.setIndex(s.index);
      return { kind, geometry, tints: s.tints };
    });
  }
  function put(parts, parent) {
    const group = new THREE.Group();
    group.parts = parts;
    for (const { kind, geometry } of parts) {
      const m = new THREE.Mesh(geometry, looks[kind]);
      m.receiveShadow = kind !== 'glow' && kind !== 'glass';
      if (kind === 'glass') m.renderOrder = 2;
      group.add(m);
    }
    parent.add(group);
    return group;
  }
  function many(parts, n) {
    return parts.map(({ kind, geometry }) => {
      const m = new THREE.InstancedMesh(geometry, looks[kind], n);
      m.frustumCulled = false;
      m.count = 0;
      if (kind === 'glass') m.renderOrder = 2;
      else m.receiveShadow = kind !== 'glow';
      root.add(m);
      return m;
    });
  }

  // ---------- надписи ----------
  const plate = (w, h) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return { map, g: canvas.getContext('2d'), w, h, text: '' };
  };
  const write = (p, text, x, y, size, color, wide, align = 'center') => {
    Object.assign(p.g, { font: `700 ${size}px system-ui, sans-serif`, fillStyle: color, textAlign: align, textBaseline: 'middle' });
    p.g.fillText(text, x, y, wide);
  };
  const title = plate(1024, 96), next = plate(512, 108), boards = [plate(1024, 200), plate(1024, 200)];
  function signs() {
    const face = (p, w, h, x, y, z, turn, parent) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: p.map }));
      m.position.set(x, y, z);
      m.rotation.y = turn;
      parent.add(m);
    };
    for (const s of [-1, 1]) for (const z of [-20, 0, 20]) face(title, 7.4, 0.7, s * 9.3, 2.4, z, (-s * Math.PI) / 2, hall);
    for (const z of [-13, 13]) for (const s of [-1, 1]) face(boards[s < 0 ? 0 : 1], 4.5, 0.86, 0, 3.5, z + s * 0.13, s < 0 ? Math.PI : 0, hall);
    tables = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 0.25), new THREE.MeshBasicMaterial({ map: next.map }), 24);
    tables.frustumCulled = false;
    root.add(tables);
  }
  const lamp = (p, bg) => {
    p.g.fillStyle = bg;
    p.g.fillRect(0, 0, p.w, p.h);
  };
  function paint(i) {
    if (painted === i) return;
    painted = i;
    const s = STATIONS[i], tone = new THREE.Color();
    for (const [name, group] of Object.entries(kits)) {
      group.visible = name === 'hall' || name === `hall_${s.hall}`;
      if (group.visible) for (const { geometry, tints } of group.parts) {
        const { color } = geometry.attributes;
        for (const { key, from, shade } of tints) {
          tone.setHex(s[key]).multiplyScalar(key === 'floor' ? 0.62 : key === 'glow' ? 1 : 0.86);
          for (let j = 0; j < shade.length; j++) color.setXYZ(from + j, tone.r * shade[j], tone.g * shade[j], tone.b * shade[j]);
        }
        color.needsUpdate = true;
      }
    }
    arts.forEach((a) => a && (a.visible = false));
    arts[i] ??= put(pack(nodes[`art_${i}`]), hall);
    arts[i].rotation.y = Math.PI;
    arts[i].position.set(0, 3.35, HALF - 0.12);
    arts[i].scale.setScalar(1.75);
    arts[i].visible = true;
    lamp(title, '#0d4c55');
    title.g.fillStyle = '#dfb058';
    title.g.fillRect(0, 88, 1024, 8);
    write(title, s.name, 512, 46, 62, '#ffffff', 980);
    title.map.needsUpdate = true;
    for (const b of boards) b.text = '';
  }
  // указатели в зале: куда идёт поезд слева и справа и через сколько придёт
  function boardsAt(t) {
    boards.forEach((b, back) => {
      const show = (dir) => {
        const end = at === (dir ? 0 : LAST), train = trainAt(dir, at, t);
        return [end ? 'посадки нет' : STATIONS[dir ? 0 : LAST].name, end ? '—' : train.here ? 'стоит' : clock(wait(dir, at, t))];
      };
      const left = show(back ? 0 : 1), right = show(back ? 1 : 0), text = `${at}${left}${right}`;
      if (b.text === text) return;
      b.text = text;
      lamp(b, '#0a1518');
      write(b, '←', 60, 100, 110, '#19a0a8');
      write(b, '→', 964, 100, 110, '#19a0a8');
      write(b, left[0], 130, 56, 44, '#ffffff', 360, 'left');
      write(b, left[1], 130, 138, 74, '#ffb545', 360, 'left');
      write(b, right[0], 894, 56, 44, '#ffffff', 360, 'right');
      write(b, right[1], 894, 138, 74, '#ffb545', 360, 'right');
      b.map.needsUpdate = true;
    });
  }
  function nextTable(text) {
    if (next.text === text) return;
    next.text = text;
    lamp(next, '#050607');
    write(next, text, 256, 56, 50, '#ffb02e', 490);
    next.map.needsUpdate = true;
  }

  // ---------- загрузка ----------
  const load = () => (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/metro.glb').then(({ scene: file }) => {
    for (const n of [...file.children]) nodes[n.name] = n;
    for (const name of ['hall', 'hall_rings', 'hall_columns']) kits[name] = put(pack(nodes[name]), hall);
    cars = many(pack(nodes.metro_car), 6);
    noses = many(pack(nodes.metro_nose), 4);
    leaves = many(pack(nodes.metro_leaf), 96);
    tunnels = many(pack(nodes.tunnel, 0.5), 60);
    steps = many(pack(nodes.metro_step), LANES.length * TREADS);
    signs();
    for (const s of [-1, 1]) { // за тоннелем темно
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({ color: 0x050608, side: THREE.DoubleSide, fog: false }));
      dark.position.z = s * (SEEN - 2);
      root.add(dark);
    }
    for (const z of [-20, 0, 20]) {
      const p = new THREE.PointLight(0xffe8c6, 6.5, 30, 1.1);
      p.position.set(0, 5.4, z);
      hall.add(p);
    }
    scene.add(root);
  }).catch((e) => {
    loading = null;
    throw e;
  }));

  // ---------- звук: гул колёс и два тона ----------
  function hear() {
    if (sound || muted()) return;
    try {
      const ctx = new (window.AudioContext ?? window.webkitAudioContext)(), noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = Object.assign(ctx.createBufferSource(), { buffer: noise, loop: true }), low = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' }), gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(low).connect(gain).connect(master(ctx));
      src.start();
      sound = { ctx, low, gain };
    } catch {}
  }
  function hum(v, far) {
    if (!sound) return;
    const now = sound.ctx.currentTime;
    sound.low.frequency.setTargetAtTime(90 + v * 26, now, 0.2);
    sound.gain.gain.setTargetAtTime(muted() ? 0 : (Math.min(1, v / 16) * 0.22) / (1 + far / 22), now, 0.15);
  }
  function chime(notes) {
    if (!sound || muted()) return;
    notes.forEach((f, i) => {
      const { ctx } = sound, o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.24;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.1, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
      o.connect(g).connect(master(ctx));
      o.start(t0);
      o.stop(t0 + 0.75);
    });
  }

  // ---------- вход и выход ----------
  async function enter(i) {
    await load();
    at = i;
    trip = null;
    hallZ = 0;
    told = i;
    gates = [0, 0];
    if (!open) {
      open = true;
      root.visible = true;
      world.away(root.position, ROOM, true);
      world.dim(0.62, 0.16);
    }
    hear();
    sound?.ctx.resume?.();
    document.body.classList.add('at-metro');
    // спускаемся сами: лента довозит до зала
    Object.assign(self, { x: HERE.x + LANES[0], z: -HALF - 6.4, y: (level = climb(-HALF - 6.4)), ry: 0, sit: false, at: `m${i}` });
    warned = true;
    paint(i);
    note(`Метро «${STATIONS[i].name}». Поезд слева — до «${STATIONS[0].name}», справа — до «${STATIONS[LAST].name}»`, 6000);
    frame(0);
  }
  function leave() {
    if (!open) return null;
    open = false;
    root.visible = false;
    world.away(null);
    world.dim(1, 1);
    delete self.at;
    document.body.classList.remove('at-metro');
    $('metro-line').hidden = $('metro-step').hidden = $('metro-out').hidden = true;
    sound?.ctx.suspend?.();
    return at;
  }

  // ---------- эскалатор: ступени едут и везут ----------
  function belts(dt, t) {
    const d = -HALF - self.z, stairs = side(self.x) && d > 0.7;
    for (const m of steps) m.visible = self.z < 6; // из середины зала ступеней не разглядеть
    if (self.z < 6) {
      let n = 0;
      for (const lane of LANES) for (let k = 0; k < TREADS; k++) {
        const at = treadAt(lane, k, t);
        set(steps, n++, lane, -HALF - at, 0, rise(at) + 0.002);
      }
      count(steps, n);
    }
    if (!side(self.x) || d < -1.6) return void (warned = false);
    const lane = laneOf(self.x), off = HERE.x + lane - self.x;
    if (d > -0.7 || Math.cos(self.ry) < -0.5) self.x += off * Math.min(1, dt * (d > -0.7 ? 6 : 3)); // поручни направляют к середине ленты
    if (!stairs) return;
    self.z -= laneWay(lane) * BELT * dt;
    if (lane < 0 && !warned && Math.cos(self.ry) < 0) {
      warned = true;
      note('Эта лента идёт вниз. К выходу — средняя и правая', 3500);
    }
  }
  const side = (x) => Math.abs(x - HERE.x) < 3.4;
  // высота под ногами: ступень, на которой стоит человек, без рывков при переходе на соседнюю
  function footing(x, z) {
    const want = onStairs(x, z) ? treadUnder(laneOf(x), -HALF - z, time()) : 0;
    level += (want - level) * (Math.abs(want - level) > 1.2 ? 1 : 0.35);
    return Math.abs(level) < 0.004 ? 0 : level;
  }

  // ---------- ход поездов ----------
  const arm = new THREE.Object3D();
  const set = (list, i, x, z, turn = 0, y = 0) => {
    arm.position.set(x, y, z);
    arm.rotation.y = turn;
    arm.updateMatrix();
    for (const m of list) m.setMatrixAt(i, arm.matrix);
  };
  const count = (list, n) => list.forEach((m) => {
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });
  function board(dir, k) {
    trip = { dir, k };
    self.at = `t${dir}-${k}`;
  }
  function alight(i) {
    trip = null;
    at = i;
    hallZ = 0;
    self.at = `m${i}`;
  }
  function frame(dt) {
    if (!open) return;
    const t = time();
    let ride = null, side = zone(self.x), v = 0;
    if (trip) {
      ride = tripAt(trip.dir, trip.k, t);
      if (ride.done || (side === 'hall' && ride.here)) { // конечная или вышел сам
        alight(ride.i);
        if (ride.done && side !== 'hall') {
          Object.assign(self, { x: HERE.x + sideOf(side) * (EDGE - 0.9), sit: false });
          note('Конечная станция. Поезд дальше не идёт', 4000);
        }
        ride = null;
        side = zone(self.x);
      }
    } else if (side !== 'hall') {
      const train = trainAt(side, at, t);
      if (train.here) {
        board(side, train.k);
        ride = tripAt(side, train.k, t);
      } else self.x = HERE.x + sideOf(side) * (EDGE - 0.6);
    }
    if (ride) {
      const forth = trip.dir ? -1 : 1, later = ride.d > FAR / 2;
      at = later ? ride.next : ride.i;
      hallZ = forth * (later ? FAR - ride.d : -ride.d);
      v = ride.v;
    }
    paint(at);
    if (!trip) belts(dt, t);
    hall.position.z = hallZ;
    hall.visible = Math.abs(hallZ) < SEEN + HALF + 16;

    // поезда: свой стоит, остальные считаются от зала
    let car = 0, nose = 0, leaf = 0, loud = 0, far = 0;
    for (const dir of [0, 1]) {
      const own = trip?.dir === dir, train = own ? null : trainAt(dir, at, t), forth = dir ? -1 : 1, x = sideOf(dir) * TRACK;
      doors[dir] = own ? ride.open : train.open;
      gates[dir] += Math.sign((doors[dir] ? 1 : 0) - gates[dir]) * Math.min(dt * 1.5, Math.abs((doors[dir] ? 1 : 0) - gates[dir]));
      const z = own ? 0 : train.d === null ? null : hallZ + forth * train.d;
      if (train && z !== null && Math.abs(z) < 90 && train.v > loud) [loud, far] = [train.v, Math.abs(z - self.z) * 0.6];
      if (z === null || Math.abs(z) > SEEN + 30) continue;
      for (const c of CARS) set(cars, car++, x, z + c);
      set(noses, nose++, x, z + CARS[2] + NOSE);
      set(noses, nose++, x, z + CARS[0] - NOSE, Math.PI);
      for (const c of CARS) for (const d of DOORS) for (const s of [-1, 1]) for (const half of [-1, 1]) {
        const gate = s === -sideOf(dir) ? gates[dir] : 0; // открываются только к платформе
        set(leaves, leaf++, x + s * (1.47 + 0.05 * Math.min(1, gate * 5)), z + c + d + half * (0.375 + 0.7 * gate), s > 0 ? 0 : Math.PI);
      }
    }
    count(cars, car);
    count(noses, nose);
    count(leaves, leaf);
    // тоннель начинается за торцами зала
    let ring = 0;
    for (let n = Math.ceil((-SEEN - hallZ) / 6 - 0.5); ; n++) {
      const rel = n * 6 + (n < 0 ? 2 : 4), z = hallZ + rel; // шаг решётки совпадает у соседних станций
      if (z > SEEN) break;
      if (Math.abs(rel) < HALF + 2.9 || ring > 58) continue;
      set(tunnels, ring++, -TRACK, z);
      set(tunnels, ring++, TRACK, z);
    }
    count(tunnels, ring);
    // табло над дверями
    tables.visible = !!trip;
    if (trip) {
      const x = sideOf(trip.dir) * TRACK;
      let n = 0;
      for (const c of CARS) for (const d of DOORS) for (const s of [-1, 1]) set([tables], n++, x + s * 1.34, c + d, (-s * Math.PI) / 2, 2.49);
      count([tables], n);
    }

    // закрывается дверь — с порога внутрь или обратно в зал
    const a = Math.abs(self.x - HERE.x), sign = self.x < HERE.x ? -1 : 1;
    if (!doors[self.x < HERE.x ? 0 : 1] && a > EDGE - 0.3 && a < INNER + 0.38) self.x = HERE.x + sign * (trip ? INNER + 0.42 : EDGE - 0.34);
    if (trip) hum(v, 0);
    else hum(loud, far);
    if (!trip && self.z < -HALF - GONE) return exit();
    words(t, ride);
  }

  // ---------- что видно на экране ----------
  function words(t, ride) {
    if (ride) {
      if (told !== ride.i + ride.here * 100) {
        told = ride.i + ride.here * 100;
        if (ride.here) {
          note(`Станция «${STATIONS[ride.i].name}»`, 3000);
          chime([659, 523]);
        } else {
          note(`Келесі бекет: ${STATIONS[ride.next].name}`, 3500);
          chime([523, 659, 784]);
        }
      }
      nextTable(ride.here ? STATIONS[ride.i].name : `Келесі: ${STATIONS[ride.next].name}`);
    } else told = at;
    if (Math.abs(t - said) < 0.25) return;
    said = t;
    boardsAt(t);
    const left = (dir) => {
      const train = trainAt(dir, at, t);
      return at === (dir ? 0 : LAST) ? '' : `${STATIONS[dir ? 0 : LAST].name}: ${train.here ? 'стоит' : clock(wait(dir, at, t))}`;
    };
    const [name, about] = !ride ? [STATIONS[at].name, [left(1) && `← ${left(1)}`, left(0) && `${left(0)} →`].filter(Boolean).join(' · ')]
      : ride.here ? [STATIONS[ride.i].name, ride.next < 0 ? 'конечная' : `отправление через ${Math.ceil(ride.left)} с`]
        : [`Дальше «${STATIONS[ride.next].name}»`, `через ${Math.ceil(ride.left)} с, ${Math.round(ride.v * 3.6)} км/ч`];
    const text = name + about + (ride?.next ?? '');
    if (text !== shown) {
      shown = text;
      $('metro-line').hidden = false;
      $('metro-name').textContent = name;
      $('metro-info').textContent = about;
      [...$('metro-dots').children].forEach((dot, i) => {
        dot.className = ride && !ride.here && i === ride.next ? 'next' : i === (ride ? ride.i : at) ? 'now' : '';
      });
    }
    // шаг через дверь одной кнопкой: на телефоне так удобнее, чем целиться
    const dir = trip ? trip.dir : self.x < HERE.x ? 0 : 1, can = doors[dir] && (trip || at !== (dir ? 0 : LAST)) && !onStairs(self.x, self.z);
    $('metro-step').hidden = !can;
    if (can) $('metro-step').textContent = trip ? '🚪 Выйти на станцию' : `🚇 Сесть до «${STATIONS[dir ? 0 : LAST].name}»`;
    $('metro-out').hidden = !!trip;
  }
  $('metro-dots').replaceChildren(...STATIONS.map((s) => Object.assign(document.createElement('i'), { title: s.name })));
  $('metro-step').onclick = () => {
    const dir = trip ? trip.dir : self.x < HERE.x ? 0 : 1;
    if (!doors[dir]) return;
    const z = CARS.flatMap((c) => DOORS.map((d) => c + d)).sort((a, b) => Math.abs(a - self.z) - Math.abs(b - self.z))[0];
    Object.assign(self, { sit: false, z, x: HERE.x + sideOf(dir) * (trip ? EDGE - 1.1 : TRACK - 0.35), ry: (sideOf(dir) * (trip ? -1 : 1) * Math.PI) / 2 });
  };
  $('metro-out').onclick = () => exit();

  return {
    load, enter, leave, frame,
    get open() { return open; },
    get i() { return at; },
    get trip() { return trip; },
    get far() { return trip ? 3.4 : 6; },
    get seats() { return trip ? carSeats(trip.dir) : HALL_SEATS; },
    blocked: (x, z) => blocked(x, z, { open: doors, columns: STATIONS[at].hall === 'columns', ride: trip?.dir ?? null }),
    floorAt: footing,
    // где камере нельзя быть: за стенами зала и вагона
    solid(x, z, y) {
      const a = Math.abs(x - HERE.x);
      if (trip) return Math.abs(a - TRACK) > 1.36 || y > 2.7 || Math.abs(z) > CARS[2] + 9.4;
      if (z < -HALF) return a > 3.2 || y > climb(z) + 3.9 || y < climb(z) + (LANES.some((l) => Math.abs(x - HERE.x - l) < 0.5) ? 0.3 : 1.15);
      const vault = 3.3 + 4.4 * Math.max(0, 1 - (a / 9.4) ** 2.3) ** 0.62;
      return a > 9 || y > vault - 0.35 || z > HALF - 0.4 || (z < -HALF + 0.4 && a > 3.2);
    },
    // насколько сдвинут по пути другой игрок: 0 — рядом, null — его отсюда не видно
    apart(key) {
      if (key === self.at) return 0;
      if (typeof key !== 'string') return null;
      if (key[0] === 'm') return +key.slice(1) === at && Math.abs(hallZ) < SEEN ? hallZ : null;
      const dir = +key[1], other = tripAt(dir, +key.slice(3), time()), forth = dir ? -1 : 1;
      if (other.done) return null;
      const z = other.i === at ? hallZ + forth * other.d : other.next === at ? hallZ - forth * (FAR - other.d) : null;
      return z !== null && Math.abs(z) < SEEN ? z : null;
    },
  };
}

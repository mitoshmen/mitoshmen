// Метро изнутри: зал станции, поезда по общим часам и поездка в вагоне. Модели — tools/build_metro.py, станции и расписание — plan.js.
// Человек ходит по одной и той же комнате: в зале едут поезда, а в вагоне мимо него едет зал.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { reflections } from '../props.js';
import { BELT, CARS, DOORS, EDGE, FAR, GONE, HALF, HALLS, HERE, LANES, LAST, PIER, STATIONS, TRACK, TREADS, blocked, carSeats, climb, hallSeats, inArch, laneOf, laneWay, onStairs, rise, sideOf, trainAt, treadAt, treadUnder, tripAt, wait, zone } from './plan.js';
import { createCrowd } from './crowd.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const SHINE = /^(floor_t|accent_t|granite|steel|steel_dark|gold|glass_dark|seat_gold)$/, SEEN = 72, NOSE = 9.8, INNER = TRACK - 1.5;
// картинки камня и панно: public/img/metro. Размер в метрах: [ширина, высота, начало по ширине, начало по высоте]
const TILES = {
  m_beige: [2.4, 2.4], m_trav: [3.2, 3.2], m_brown: [1.6, 1.6], m_tile: [1.6, 1.6], m_grey: [2.4, 2.4], m_white: [2, 2], m_green: [1.6, 1.6], p_white: [2, 2], p_blue: [1.6, 1.6], w_almaly: [1.7, 1.7], w_silk: [1.8, 4], w_frieze: [2.6, 0.33, 0, 3.67],
  ...Object.fromEntries(['silk', 'almaly', 'ray', 'abay', 'theatre', 'baik', 'alatau', 'frame'].map((n) => [`f_${n}`, [11, 7.75, 5.5, 0]])),
  ...Object.fromEntries(['silk', 'almaly', 'abay', 'theatre'].map((n) => [`a_${n}`, [6, 6.6, 3, 0.35]])), a_raiymbek: [10.8, 3.4, 5.4, 4.2], a_alatau: [14.6, 3.35, 7.3, 4.2], a_screen: [3.96, 2.31, 1.98, 1.82],
};
const WHITE = new THREE.Color(1, 1, 1);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const ROOM = [HERE.x - 30, -70, HERE.x + 30, 70];

export function createMetro({ scene, world, self, send, note, time, muted, few, exit }) {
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
  let loading = null, open = false, at = 0, trip = null, hallZ = 0, shift = 0, painted = -1, doors = [false, false], gates = [0, 0], steps, level = 0, warned = false, shown = '', told = -1, cars, noses, leaves, tunnels, tables, said = 0, called = -1, warnedAt = 0;
  const sound = createSound(muted), wasOpen = [false, false], crowd = createCrowd(root, { few }), screens = [];

  // ---------- модели: у каждой части до четырёх сеток, по виду материала ----------
  function pack(node, dim = 1) {
    const sets = {}, p = new THREE.Vector3(), n = new THREE.Vector3(), turn = new THREE.Matrix3();
    node.updateMatrixWorld(true);
    node.traverse((o) => {
      if (!o.isMesh) return;
      const { name, color: own } = o.material, color = name.startsWith('x_') ? WHITE : own, kind = name.startsWith('x_') ? name : name.startsWith('glow') ? 'glow' : name === 'glass' ? 'glass' : SHINE.test(name) ? 'shine' : 'dull';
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
      if (kind.startsWith('x_')) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(spread(kind.slice(2), s.pos, s.nor), 2));
      geometry.setIndex(s.index);
      return { kind, geometry, tints: s.tints };
    });
  }
  // куда на картинке попадает точка: по полу — поперёк и вдоль, по стене — вдоль и вверх, в торце — поперёк и вверх
  function spread(name, pos, nor) {
    const uv = [];
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], up = Math.abs(nor[i + 1]) > 0.75, end = name[0] === 'a' || (!up && Math.abs(nor[i + 2]) > 0.75);
      if (name === 'r_medal') { // четыре рельефа на одном листе, по кругу
        const k = Math.round((z + 23.25) / 7.75), side = x > 0 ? 1 : -1, n = (k + (side > 0 ? 2 : 0)) % 4;
        uv.push(0.25 + (n % 2) * 0.5 + ((z + 23.25 - k * 7.75) * side * 0.236) / 0.65, 0.75 - (n > 1 ? 0.5 : 0) + ((y - 2.35) * 0.236) / 0.65);
        continue;
      }
      const [w, h, u0 = 0, v0 = 0] = TILES[name];
      uv.push(((up || end ? (end ? -x : x) : z) + u0) / w, ((up ? z : y) - v0) / h);
    }
    return uv;
  }
  // камень и пол: картинка ложится, когда загрузится, до того — ровный цвет
  const stone = {};
  function stoneOf(kind) {
    if (stone[kind]) return stone[kind];
    const name = kind.slice(2), lit = name[0] === 'a' || name[0] === 'r', shiny = name[0] === 'f' || name[0] === 'p';
    const m = shiny
      ? new THREE.MeshStandardMaterial({ color: name[0] === 'f' ? 0x9a9a9a : 0xd8d8d8, vertexColors: true, side: THREE.DoubleSide, roughness: name[0] === 'f' ? 0.55 : 0.5, metalness: name[0] === 'p' ? 0.25 : 0, envMap: reflections, envMapIntensity: name[0] === 'f' ? 0.42 : 0.3 })
      : name === 'a_almaly' || name === 'a_screen' ? new THREE.MeshBasicMaterial({}) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: lit ? 0.4 : 0.12 });
    stone[kind] = m;
    if (name === 'a_screen') m.map = show.map;
    else new THREE.TextureLoader().load(`img/metro/${name}.webp`, (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      if (!lit) map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 4;
      m.map = map;
      if (m.emissive && !shiny) m.emissiveMap = map;
      m.needsUpdate = true;
    });
    return m;
  }
  function put(parts, parent) {
    const group = new THREE.Group();
    group.parts = parts;
    for (const { kind, geometry } of parts) {
      const m = new THREE.Mesh(geometry, looks[kind] ?? stoneOf(kind));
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
  const title = plate(1024, 192), strip = plate(1536, 72), next = plate(512, 108), boards = [plate(1024, 200), plate(1024, 200)], show = plate(384, 224), tv = plate(448, 260), names = [];
  function signs() {
    const face = (p, w, h, x, y, z, turn, parent, clear = false) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: p.map, transparent: clear }));
      m.position.set(x, y, z);
      m.rotation.y = turn;
      parent.add(m);
      return m;
    };
    for (const s of [-1, 1]) {
      for (const z of [-20.4, 0, 20.4]) names.push(face(title, 5.4, 1.01, s * 9.2, 2.4, z, (-s * Math.PI) / 2, hall, true));
      for (const z of [-10.2, 10.2]) names[names.length] = face(strip, 6, 0.28, s * 9.18, 2.35, z, (-s * Math.PI) / 2, hall);
    }
    for (const z of [-13, 13]) for (const s of [-1, 1]) face(boards[s < 0 ? 0 : 1], 4.5, 0.86, 0, 3.5, z + s * 0.13, s < 0 ? Math.PI : 0, hall);
    for (const z of [-19, 0, 19]) for (const s of [-1, 1]) screens.push(face(tv, 0.9, 0.52, 0, 2.69, z + s * 0.765, s < 0 ? Math.PI : 0, hall));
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
    crowd.place([i === LAST, i === 0]);
    const s = STATIONS[i], tone = new THREE.Color();
    for (const [name, group] of Object.entries(kits)) {
      if (name !== 'hall') group.visible = false;
    }
    kits[`hall_${s.hall}`] ??= put(pack(nodes[`hall_${s.hall}`]), hall); // убранство собираем, когда приехали на станцию
    for (const name of ['hall', `hall_${s.hall}`]) {
      const group = kits[name];
      group.visible = true;
       for (const { geometry, tints } of group.parts) {
        const { color } = geometry.attributes;
        for (const { key, from, shade } of tints) {
          tone.setHex(s[key]).multiplyScalar(key === 'floor' ? 0.62 : key === 'glow' ? 1 : 0.86);
          for (let j = 0; j < shade.length; j++) color.setXYZ(from + j, tone.r * shade[j], tone.g * shade[j], tone.b * shade[j]);
        }
        color.needsUpdate = true;
      }
    }
    arts.forEach((a) => a && (a.visible = false));
    if (nodes[`art_${i}`]) {
      arts[i] ??= put(pack(nodes[`art_${i}`]), hall);
      arts[i].rotation.y = Math.PI;
      arts[i].position.set(0, 3.35, HALF - 0.12);
      arts[i].scale.setScalar(s.hall === 'frame' ? 1.4 : 1.75);
      arts[i].visible = true;
    }
    // название буквами на стене и схема линии
    const ink = `#${s.sign[0].toString(16).padStart(6, '0')}`;
    title.g.clearRect(0, 0, 1024, 192);
    write(title, (s.title ?? s.name).toUpperCase(), 512, 70, 96, ink, 1000);
    title.g.letterSpacing = '14px';
    write(title, 'БЕКЕТІ', 512, 150, 48, ink, 500);
    title.g.letterSpacing = '0px';
    title.map.needsUpdate = true;
    for (const m of names) {
      if (m.material.map === title.map) m.position.y = s.sign[1];
      m.position.x = Math.sign(m.position.x) * (s.hall === 'ray' ? 8.76 : m.material.map === title.map ? 9.2 : 9.18); // на «Райымбеке» — поверх пилястр
    }
    for (const m of screens) m.visible = s.hall === 'ray';
    lamp(strip, '#1c86c8');
    STATIONS.forEach((o, k) => {
      const w = 1536 / STATIONS.length, x = (LAST - k) * w;
      strip.g.fillStyle = '#eef3f6';
      strip.g.fillRect(x + 4, 6, w - 8, 60);
      strip.g.fillStyle = k === i ? '#d02330' : '#d8808a';
      strip.g.fillRect(x + 4, k === i ? 6 : 48, w - 8, k === i ? 60 : 18);
      write(strip, o.name, x + w / 2, k === i ? 36 : 28, 20, k === i ? '#ffffff' : '#20303c', w - 16);
    });
    strip.map.needsUpdate = true;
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
      lamp(b, '#f2f7fb');
      b.g.fillStyle = '#1b7fc4';
      b.g.fillRect(0, 92, 1024, 108);
      b.g.fillRect(508, 0, 8, 92);
      write(b, '←', 62, 146, 96, '#ffffff');
      write(b, '→', 962, 146, 96, '#ffffff');
      write(b, left[0], 28, 48, 50, '#12496f', 460, 'left');
      write(b, left[1], 130, 148, 74, '#ffffff', 360, 'left');
      write(b, right[0], 996, 48, 50, '#12496f', 460, 'right');
      write(b, right[1], 894, 148, 74, '#ffffff', 360, 'right');
      b.map.needsUpdate = true;
    });
  }
  // экраны на тумбах «Райымбек батыра»: часы и ближайший поезд
  function tvAt(t) {
    if (STATIONS[at].hall !== 'ray') return;
    const now = new Date(), hour = now.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }), train = trainAt(1, at, t), text = hour + (train.here ? 'стоит' : clock(wait(1, at, t)));
    if (tv.text === text) return;
    tv.text = text;
    lamp(tv, '#0d3f74');
    tv.g.fillStyle = '#e8b23c';
    tv.g.fillRect(0, 150, 448, 5);
    write(tv, hour, 224, 78, 112, '#ffffff', 420);
    write(tv, STATIONS[0].name, 224, 184, 30, '#ffffff', 420);
    write(tv, train.here ? 'поезд на станции' : `через ${clock(wait(1, at, t))}`, 224, 226, 34, '#ffd77a', 420);
    tv.map.needsUpdate = true;
  }
  function nextTable(text) {
    if (next.text === text) return;
    next.text = text;
    lamp(next, '#050607');
    write(next, text, 256, 56, 50, '#ffb02e', 490);
    next.map.needsUpdate = true;
  }

  // видеостена Байқоңыра: старт ракеты по кругу, рисуем раз в 0,1 с и только на этой станции
  let film = 0;
  function rocket(t) {
    if (STATIONS[at].hall !== 'baik' || Math.abs(t - film) < 0.1) return;
    film = t;
    const { g } = show, k = (t % 24) / 24, W = 384, H = 224, rise = k < 0.25 ? 0 : ((k - 0.25) / 0.75) ** 2.2, sky = Math.min(1, rise * 1.5);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgb(${40 - 34 * sky},${96 - 84 * sky},${170 - 130 * sky})`);
    grad.addColorStop(1, `rgb(${206 - 190 * sky},${190 - 160 * sky},${170 - 90 * sky})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.fillStyle = `rgba(255,255,255,${sky})`;
    for (let i = 0; i < 50; i++) g.fillRect((i * 97) % W, (i * 61 + rise * 300 * (1 + (i % 3))) % H, 1.6, 1.6);
    const land = 190 + rise * 520, x = W / 2 + rise * 30, y = 176 - Math.min(70, rise * 260);
    g.fillStyle = '#5a4a38';
    g.fillRect(0, land, W, H);
    g.fillStyle = '#39424c';
    g.fillRect(W / 2 + 26, land - 96, 12, 96);
    for (let j = 0; j < 5; j++) g.fillRect(W / 2 + 12, land - 90 + j * 18, 16, 3);
    if (k > 0.16) for (let i = 0; i < 26; i++) { // пламя и дым
      const p = ((i * 0.618 + t * 1.7) % 1), wide = 4 + p * (rise > 0.02 ? 26 : 60);
      g.fillStyle = p < 0.25 ? '#fff2b0' : p < 0.45 ? '#ffab3c' : `rgba(226,220,214,${0.5 * (1 - p)})`;
      g.beginPath();
      g.arc(x + Math.sin(i * 7.1) * wide * 0.6, y + 14 + p * (60 + rise * 40), wide * 0.35 + 2, 0, 7);
      g.fill();
    }
    g.fillStyle = '#f0f2f4';
    g.beginPath();
    g.moveTo(x - 7, y + 12);
    g.lineTo(x - 7, y - 58);
    g.quadraticCurveTo(x - 6, y - 82, x, y - 92);
    g.quadraticCurveTo(x + 6, y - 82, x + 7, y - 58);
    g.lineTo(x + 7, y + 12);
    g.fill();
    g.fillStyle = '#c8501e';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + s * 6, y - 22);
      g.lineTo(x + s * 15, y + 14);
      g.lineTo(x + s * 6, y + 14);
      g.fill();
    }
    g.fillStyle = '#1e7fc0';
    g.fillRect(x - 7, y - 50, 14, 9);
    g.fillStyle = '#0a2236c0';
    g.fillRect(0, 0, W, 22);
    Object.assign(g, { font: '600 14px system-ui, sans-serif', fillStyle: '#cfe8ff', textAlign: 'left', textBaseline: 'middle' });
    g.fillText('БАЙҚОҢЫР', 10, 12);
    g.textAlign = 'right';
    const sec = Math.round((k - 0.16) * 24);
    g.fillText(sec < 0 ? `T−${-sec} с` : `T+${sec} с`, W - 10, 12);
    g.strokeStyle = 'rgba(8,16,26,.55)';
    for (let i = 1; i < 4; i++) g.strokeRect(-1, (i * H) / 4, W + 2, 0.5), g.strokeRect((i * W) / 4, -1, 0.5, H + 2);
    show.map.needsUpdate = true;
  }

  // ---------- загрузка ----------
  const load = () => (loading ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/metro.glb').then(({ scene: file }) => {
    for (const n of [...file.children]) nodes[n.name] = n;
    kits.hall = put(pack(nodes.hall), hall);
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
      const p = new THREE.PointLight(0xffe8c6, 3.4, 30, 1.1);
      p.position.set(0, 4.6, z);
      hall.add(p);
    }
    root.add(new THREE.HemisphereLight(0x3a3630, 0xfff0d8, 1.5)); // свет, отражённый полом и стенами: без него своды серые
    scene.add(root);
  }).catch((e) => {
    loading = null;
    throw e;
  }));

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
    sound.start();
    setTimeout(() => open && !trip && sound.say(['mt-hold'], [659, 523]), 900);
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
    sound.stop();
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
    told = at + 100;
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
    rocket(t);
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

    // пассажиры на платформе; чужой поезд их увозит по-настоящему
    crowd.frame(dt, { hall: STATIONS[at].hall, hallZ, eye: self.z, trains: [0, 1].map((dir) => (trip?.dir === dir ? ride : trainAt(dir, at, t))) });

    // закрывается дверь — с порога внутрь или обратно в зал
    const a = Math.abs(self.x - HERE.x), sign = self.x < HERE.x ? -1 : 1;
    if (!doors[self.x < HERE.x ? 0 : 1] && a > EDGE - 0.3 && a < INNER + 0.38) self.x = HERE.x + sign * (trip ? INNER + 0.42 : EDGE - 0.34);
    if (trip) sound.frame({ dt, v, far: 0, inside: true, soon: 99, stairs: 99 });
    else {
      const soon = Math.min(...[0, 1].filter((dir) => at !== (dir ? 0 : LAST) && !trainAt(dir, at, t).here).map((dir) => wait(dir, at, t)));
      sound.frame({ dt, v: loud, far, inside: false, soon, stairs: Math.max(0, self.z + HALF) });
      if (soon < 8 && soon > 6 && t - warnedAt > 25) {
        warnedAt = t;
        sound.say(['mt-come'], [784, 587]);
      }
    }
    // двери: своего поезда слышно рядом, соседнего — издали
    for (const dir of [0, 1]) if (doors[dir] !== wasOpen[dir]) {
      wasOpen[dir] = doors[dir];
      if (!trip || trip.dir === dir) sound.doors(doors[dir], trip ? 0 : Math.abs(self.x - HERE.x - sideOf(dir) * TRACK));
    }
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
          sound.say(ride.next < 0 ? [`mt-at-${ride.i}`, 'mt-last'] : [`mt-at-${ride.i}`], [659, 523]);
        } else {
          note(`Келесі бекет: ${STATIONS[ride.next].name}`, 3500);

        }
      }
      if (ride.here && ride.next >= 0 && ride.left < 8 && called !== ride.i) { // «двери закрываются» — пока они ещё открыты
        called = ride.i;
        sound.say([`mt-go-${ride.next}`], [523, 659, 784]);
      }
      nextTable(ride.here ? STATIONS[ride.i].name : `Келесі: ${STATIONS[ride.next].name}`);
    } else [told, called] = [at, -1];
    if (Math.abs(t - said) < 0.25) return;
    said = t;
    boardsAt(t);
    tvAt(t);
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
    get seats() { return trip ? carSeats(trip.dir) : hallSeats(STATIONS[at].hall); },
    blocked: (x, z) => blocked(x, z, { open: doors, hall: STATIONS[at].hall, ride: trip?.dir ?? null }),
    floorAt: footing,
    // где камере нельзя быть: за стенами зала и вагона
    solid(x, z, y) {
      const a = Math.abs(x - HERE.x);
      if (trip) return Math.abs(a - TRACK) > 1.36 || y > 2.7 || Math.abs(z) > CARS[2] + 9.4;
      if (z < -HALF) return a > 3.2 || y > climb(z) + 3.9 || y < climb(z) + (LANES.some((l) => Math.abs(x - HERE.x - l) < 0.5) ? 0.3 : 1.15);
      const { hall: name } = STATIONS[at], walls = HALLS[name].gaps;
      if (walls && (a > PIER[0] - 0.15 && a < PIER[1] + 0.15 ? y > 2.6 || !inArch(name, z) : a <= PIER[0] - 0.15 ? y > 6 - a * 0.7 : y > 4.6)) return true;
      if (name === 'frame' && y > 4.9) return true;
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

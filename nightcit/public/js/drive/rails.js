// ЛРТ на улице: рельсы, провода, опоры, остановки с табло и трамваи (модели — tools/build_transit.py). Где трамвай, решает transit.js по общим часам
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fuse, stockMaterial } from './stock.js';
import { trainAt, wait as metroWait } from '../metro/plan.js';
import { DOORS, FLOOR, HALF, PLATFORM, TRACK } from './transit.js';

const SNOW = 0xdfe6f0, WET = 0x5a5f69, CURB = 0x9b9da3, STEEL = 0xb9c0ca, DARK = 0x33373f, GAUGE = 0.76;
const CHUNK = 160, SEEN = 620; // длина куска пути; дальше путь не рисуем
const HEADS = ['Желтоқсан', 'Яссауи'];
const across = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export async function createRails(scene, city) {
  const line = city.transit, { scene: file } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/transit.glb');
  const part = Object.fromEntries(file.children.map((n) => [n.name, fuse(n)]));
  const cuts = line.crossings(city.segments, city.joints.zebras), flush = (s) => cuts.find(([a, b]) => s > a && s < b);

  // ---------- путь ----------
  const chunks = [], steps = [];
  for (let s = 0; s < line.len; s += 8) steps.push(s);
  for (const cut of cuts) steps.push(...cut);
  steps.push(line.len);
  steps.sort((a, b) => a - b);
  const wireMaterial = new THREE.LineBasicMaterial({ color: 0x14161b });
  const tone = new THREE.Color();
  for (let from = 0; from < line.len; from += CHUNK) {
    const till = Math.min(line.len, from + CHUNK), mine = [from, ...steps.filter((s) => s > from + 0.05 && s < till - 0.05), till], mid = line.on((from + till) / 2);
    const pos = [], nor = [], col = [], extra = [], wires = [], a = {}, b = {};
    // полоса от o1 до o2 между двумя отметками; y1, y2 — высота краёв
    const band = (s0, s1, o1, o2, y1, y2, color) => {
      tone.setHex(color);
      const p = [[s0, o1, y1], [s0, o2, y2], [s1, o2, y2], [s1, o1, y1]].map(([s, o, y]) => (line.on(s, o, a), [a.x - mid.x, y, a.z - mid.z]));
      const flat = Math.abs(o2 - o1) > 1e-3, h = line.on(s0, 0, b).h, side = Math.sign(y2 - y1) || 1, n = flat ? [0, 1, 0] : [Math.cos(h) * side, 0, -Math.sin(h) * side];
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...p[i]);
        nor.push(...n);
        col.push(tone.r, tone.g, tone.b);
        extra.push(color === SNOW ? -8 : 0, 0, 0, 0); // без снега между рельсами серый щебень
      }
    };
    for (let i = 0; i + 1 < mine.length; i++) {
      const s0 = mine[i], s1 = mine[i + 1], low = flush((s0 + s1) / 2);
      if (!low) {
        for (const k of [-1, 1]) {
          const e = [k * HALF, k * (HALF - 0.22)].sort((p, q) => p - q);
          band(s0, s1, e[0], e[1], 0.16, 0.16, CURB);
          if (k > 0) band(s0, s1, HALF, HALF, 0.16, 0, CURB);
          else band(s0, s1, -HALF, -HALF, 0, 0.16, CURB);
        }
        const marks = [-HALF + 0.22, ...[-1, 1].flatMap((t) => [-1, 1].flatMap((r) => [t * TRACK + r * GAUGE - 0.2, t * TRACK + r * GAUGE + 0.2])), HALF - 0.22];
        for (let m = 0; m + 1 < marks.length; m++) band(s0, s1, marks[m], marks[m + 1], 0.1, 0.1, m % 2 ? WET : SNOW);
      }
      const y = low ? 0.096 : 0.125;
      for (const t of [-1, 1]) for (const r of [-1, 1]) {
        const o = t * TRACK + r * GAUGE;
        if (low) band(s0, s1, o - 0.13, o + 0.13, 0.092, 0.092, DARK);
        band(s0, s1, o - 0.035, o + 0.035, y, y, STEEL);
      }
      for (const t of [-TRACK, TRACK]) for (const s of [s0, s1]) wires.push(line.on(s, t, a).x - mid.x, 5.6, a.z - mid.z);
    }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('extra', new THREE.Float32BufferAttribute(extra, 4));
    const track = new THREE.Mesh(geo, stockMaterial), wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)), wireMaterial);
    track.receiveShadow = true;
    for (const o of [track, wire]) {
      o.position.set(mid.x, 0, mid.z);
      o.updateMatrixWorld(true);
      o.matrixAutoUpdate = false;
      o.visible = false;
      scene.add(o);
    }
    chunks.push({ x: mid.x, z: mid.z, track, wire });
  }
  // опоры посередине, не на перекрёстках
  const poles = [];
  for (let s = 12; s < line.len - 8; s += 34) {
    const cut = flush(s);
    let at = s;
    if (cut) at = s - cut[0] < cut[1] - s ? cut[0] - 1.2 : cut[1] + 1.2;
    if (at > 4 && at < line.len - 4 && (!poles.length || at - poles.at(-1).s > 12)) poles.push({ s: at, ...line.on(at) });
  }

  // ---------- остановки ----------
  const spots = line.stops.flatMap((stop) => [0, 1].map((dir) => {
    const p = line.on(stop.s, (dir ? -1 : 1) * (PLATFORM.inner + PLATFORM.width / 2));
    return { stop, dir, x: p.x, z: p.z, h: p.h + (dir ? 0 : Math.PI), key: '' };
  }));
  const many = (geometry, n, shadow = true) => {
    const mesh = new THREE.InstancedMesh(geometry, stockMaterial, n);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  // входы в метро: стоят всегда, их одиннадцать на весь город
  const gates = city.transit.metro.map(([name, , , x, z, h], i) => ({ i, name, x, z, h }));
  const TRAMS = 8;
  const mesh = { stop: many(part.tram_stop, 8), pole: many(part.tram_pole, 48), head: many(part.tram_head, TRAMS * 2), mid: many(part.tram_mid, TRAMS), leaf: many(part.tram_leaf, TRAMS * 16, false), gate: many(part.metro_entry, 3) };
  const arm = new THREE.Object3D();
  const set = (m, i, x, y, z, h) => {
    arm.position.set(x, y, z);
    arm.rotation.y = h;
    arm.updateMatrix();
    m.setMatrixAt(i, arm.matrix);
  };
  // названия на навесах: одна картинка и один кусок на всю линию
  const sheet = Object.assign(document.createElement('canvas'), { width: 1024, height: 17 * 72 }), pen = sheet.getContext('2d');
  pen.fillStyle = '#0d4c55';
  pen.fillRect(0, 0, 1024, sheet.height);
  pen.textBaseline = 'middle';
  line.stops.forEach((stop, i) => {
    pen.fillStyle = '#dfb058';
    pen.fillRect(0, i * 72 + 66, 1024, 6);
    pen.fillStyle = '#fff';
    pen.font = '700 44px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.fillText(stop.name, 540, i * 72 + 34, 860);
    pen.fillStyle = '#19a0a8';
    pen.fillRect(14, i * 72 + 8, 78, 50);
    pen.fillStyle = '#fff';
    pen.font = '800 30px system-ui, sans-serif';
    pen.fillText('ЛРТ', 53, i * 72 + 34);
  });
  const names = new THREE.CanvasTexture(sheet);
  names.colorSpace = THREE.SRGBColorSpace;
  names.anisotropy = 4;
  const signs = { pos: [], uv: [] };
  for (const p of spots) for (const c of [-6.2, 6.2]) for (const face of [-1, 1]) {
    const v0 = 1 - (p.stop.i + 1) / 17, v1 = 1 - p.stop.i / 17, cos = Math.cos(p.h), sin = Math.sin(p.h);
    const corner = (z, y) => { // доска висит под краем навеса, лицом к путям и к перрону
      const x = -0.86 + face * 0.02;
      return [p.x + cos * x + sin * z, y, p.z - sin * x + cos * z];
    };
    const w = 2.35, q = [corner(c - face * w, 2.62), corner(c + face * w, 2.62), corner(c + face * w, 2.95), corner(c - face * w, 2.95)];
    for (const i of [1, 0, 3, 1, 3, 2]) {
      signs.pos.push(...q[i]);
      signs.uv.push(i === 0 || i === 3 ? 1 : 0, i > 1 ? v1 : v0);
    }
  }
  const signMaterial = new THREE.MeshBasicMaterial({ map: names }), board = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(signs.pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2)), signMaterial);
  board.frustumCulled = false;
  scene.add(board);
  // табло прибытия на четырёх ближайших перронах
  const clocks = Array.from({ length: 4 }, () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 384 }), map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const group = new THREE.Group(), material = new THREE.MeshBasicMaterial({ map });
    for (const s of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.5), material);
      face.position.set(0.41 + s * 0.068, 1.98, 0);
      face.rotation.y = (s * Math.PI) / 2;
      group.add(face);
    }
    group.visible = false;
    scene.add(group);
    return { canvas, map, group, text: '' };
  });
  function clockFace(c, p, time) {
    const wait = line.due(p.stop.i, p.dir, time), here = wait > line.gap - 15.5, first = here ? 'стоит' : wait < 25 ? 'сейчас' : across(wait), then = across(wait + line.gap), text = `${p.stop.i}${p.dir}${first}`;
    if (c.text === text) return;
    c.text = text;
    const g = c.canvas.getContext('2d'), last = p.stop.i === (p.dir ? 0 : line.stops.length - 1);
    g.fillStyle = '#071417';
    g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#19a0a8';
    g.fillRect(0, 0, 256, 62);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.font = '700 28px system-ui, sans-serif';
    g.fillText(p.stop.name, 128, 32, 240);
    g.fillStyle = '#8fd4d8';
    g.font = '500 22px system-ui, sans-serif';
    g.fillText(last ? 'конечная' : `до «${HEADS[p.dir]}»`, 128, 96, 240);
    g.fillStyle = '#ffb545';
    g.font = `800 ${first.length > 4 ? 58 : 84}px ui-monospace, monospace`;
    g.fillText(first, 128, 180);
    g.fillStyle = '#8fd4d8';
    g.font = '500 22px system-ui, sans-serif';
    g.fillText('следующий', 128, 270);
    g.fillStyle = '#ffd28a';
    g.font = '700 44px ui-monospace, monospace';
    g.fillText(then, 128, 324);
    c.map.needsUpdate = true;
  }
  // маршрут на лбу трамвая
  const routes = HEADS.map((name) => {
    const c = Object.assign(document.createElement('canvas'), { width: 384, height: 72 }), g = c.getContext('2d');
    g.fillStyle = '#0a0b0d';
    g.fillRect(0, 0, 384, 72);
    g.fillStyle = '#ffb02e';
    g.font = '700 46px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`Т1 ${name}`, 192, 38, 368);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.42, 0.27).translate(0, 2.71, 4.52), new THREE.MeshBasicMaterial({ map }), TRAMS * 2);
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  });

  let trams = [], shown = [], moved = null, seen = 0;
  const near = { stops: [] };
  function around(x, z) {
    moved = { x, z };
    for (const c of chunks) c.track.visible = c.wire.visible = Math.hypot(c.x - x, c.z - z) < SEEN;
    const by = (list, r, n) => list.map((p) => [Math.hypot(p.x - x, p.z - z), p]).filter((v) => v[0] < r).sort((a, b) => a[0] - b[0]).slice(0, n).map((v) => v[1]);
    near.stops = by(spots, SEEN, 8);
    near.stops.forEach((p, i) => set(mesh.stop, i, p.x, 0, p.z, p.h));
    mesh.stop.count = near.stops.length;
    const g = by(gates, 700, 3);
    g.forEach((q, i) => set(mesh.gate, i, q.x, 0.13, q.z, q.h));
    mesh.gate.count = g.length;
    mesh.gate.instanceMatrix.needsUpdate = true;
    const p = by(poles, 420, 48);
    p.forEach((q, i) => set(mesh.pole, i, q.x, 0, q.z, q.h));
    mesh.pole.count = p.length;
    near.poles = p.slice(0, 6);
    mesh.stop.instanceMatrix.needsUpdate = mesh.pole.instanceMatrix.needsUpdate = true;
  }
  const last = line.stops.length - 1;
  return {
    line,
    get trams() { return trams; }, // рядом: { …tram, bodies: [{x, z, h}] }
    // time — общее время, most — сколько трамваев рисовать, далеко — не считаем
    update(time, x, z, most = TRAMS) {
      if (!moved || Math.hypot(moved.x - x, moved.z - z) > 30) around(x, z);
      const at = line.off(x, z, 900);
      trams = [];
      if (at) {
        shown = line.trams(time).map((t) => [Math.abs(t.s - at.s), t]).filter((v) => v[0] < 520).sort((a, b) => a[0] - b[0]).slice(0, Math.min(most, TRAMS));
        trams = shown.map(([, t]) => Object.assign(t, { bodies: line.bodies(t) }));
      }
      let heads = 0, leaves = 0;
      const boards = [0, 0];
      trams.forEach((t, i) => {
        t.bodies.forEach((b, k) => {
          if (k === 1) return set(mesh.mid, i, b.x, 0, b.z, b.h);
          set(mesh.head, heads++, b.x, 0, b.z, k ? b.h : b.h + Math.PI);
          routes[t.dir].setMatrixAt(boards[t.dir]++, arm.matrix);
        });
        for (const [k, along] of DOORS) {
          const b = t.bodies[k + 1], sin = Math.sin(b.h), cos = Math.cos(b.h);
          for (const side of [-1, 1]) for (const half of [-1, 1]) {
            const gate = (t.dir ? 1 : -1) === side ? t.gate : 0, a = side * (1.285 + 0.075 * Math.min(1, gate * 4)), d = along + half * (0.345 + 0.66 * gate);
            set(mesh.leaf, leaves++, b.x + cos * a + sin * d, 0.32, b.z - sin * a + cos * d, side > 0 ? b.h : b.h + Math.PI);
          }
        }
      });
      Object.assign(mesh.mid, { count: trams.length });
      Object.assign(mesh.head, { count: heads });
      Object.assign(mesh.leaf, { count: leaves });
      for (const m of [mesh.mid, mesh.head, mesh.leaf]) m.instanceMatrix.needsUpdate = true;
      routes.forEach((m, i) => {
        m.count = boards[i];
        m.instanceMatrix.needsUpdate = true;
      });
      if (Math.abs(time - seen) > 0.45) {
        seen = time;
        clocks.forEach((c, i) => {
          const p = near.stops[i];
          c.group.visible = !!p && Math.hypot(p.x - x, p.z - z) < 90;
          if (!c.group.visible) return;
          c.group.position.set(p.x, 0, p.z);
          c.group.rotation.y = p.h;
          clockFace(c, p, time);
        });
      }
    },
    night(k) { signMaterial.color.setScalar(0.62 + k * 0.38); },
    // высота перрона с пандусами на концах и пола трамвая
    floor(x, z) {
      const p = line.platformAt(x, z, 0.05);
      if (p) return PLATFORM.high * Math.max(0, Math.min(1, (PLATFORM.half - Math.abs(p.s - p.stop.s)) / 2.2));
      for (const t of trams) for (const b of t.bodies) {
        const dx = x - b.x, dz = z - b.z, a = dx * Math.cos(b.h) - dz * Math.sin(b.h), c = dx * Math.sin(b.h) + dz * Math.cos(b.h);
        if (Math.abs(a) < 1.3 && Math.abs(c) < 5.3) return FLOOR;
      }
      return 0;
    },
    // перрон не пускает машину, пешехода — только ограда у проезжей части
    push(x, z, foot = false) {
      const p = line.platformAt(x, z);
      if (!p) return null;
      const d = Math.abs(p.side), out = PLATFORM.inner + PLATFORM.width, s = p.s - p.stop.s, h = line.on(p.s).h, right = [-Math.cos(h), Math.sin(h)], k = Math.sign(p.side);
      if (foot) {
        if (d < out - 0.28 || Math.abs(s) > 14.1) return null;
        const inward = d < out - 0.06 ? -1 : 1, depth = inward < 0 ? d - out + 0.28 : out + 0.1 - d;
        return { depth: Math.max(0.01, depth), x: right[0] * k * inward, z: right[1] * k * inward };
      }
      const wide = Math.min(out - d, d - PLATFORM.inner), long = PLATFORM.half - Math.abs(s);
      if (long < wide) return { depth: Math.max(0.01, long), x: Math.sin(h) * Math.sign(s), z: Math.cos(h) * Math.sign(s) };
      const inward = out - d < d - PLATFORM.inner ? 1 : -1;
      return { depth: Math.max(0.01, wide), x: right[0] * k * inward, z: right[1] * k * inward };
    },
    posts: (x, z) => (near.poles ?? []).filter((p) => Math.hypot(p.x - x, p.z - z) < 8).map((p) => ({ x: p.x, z: p.z, r: 0.22 })),
    // вход в метро рядом: пешком у самых ступеней, на машине — с дороги
    gateAt(p, foot, time) {
      for (const g of gates) {
        const dx = p.x - g.x, dz = p.z - g.z, along = dx * Math.sin(g.h) + dz * Math.cos(g.h), side = dx * Math.cos(g.h) - dz * Math.sin(g.h);
        if (foot ? Math.abs(side) > 3.2 || along < 4 || along > 9.5 : Math.hypot(dx, dz) > 24) continue;
        const soon = Math.ceil(Math.min(...[0, 1].filter((d) => g.i !== (d ? 0 : gates.length - 1)).map((d) => (trainAt(d, g.i, time).here ? 0 : metroWait(d, g.i, time)))));
        return { id: 'metro', metro: g.i, title: `Метро «${g.name}»`, about: soon ? `поезд через ${soon} с` : 'поезд на платформе' };
      }
      return null;
    },
    // точки трамваев для ботов: перед ними стоят
    points: () => trams.flatMap((t) => t.bodies.flatMap((b) => [-3.6, 0, 3.6].map((d) => ({ x: b.x + Math.sin(b.h) * d, z: b.z + Math.cos(b.h) * d, y: 0 })))),
    // человек на перроне: какая остановка и что с трамваем
    waiting(p, time) {
      const at = line.platformAt(p.x, p.z, 0.4);
      if (!at) return null;
      const { stop, dir } = at, end = stop.i === (dir ? 0 : last), tram = trams.find((t) => t.stop === stop.i && t.dir === dir), wait = line.due(stop.i, dir, time);
      return { rail: true, stop, dir, end, tram: tram?.open && tram.left > 2.6 ? tram : null, wait, title: `ЛРТ «${stop.name}»`, about: end ? 'конечная, посадка на другой стороне' : tram ? (tram.open ? `трамвай до «${HEADS[dir]}» стоит` : 'двери закрываются') : `до «${HEADS[dir]}» через ${wait < 60 ? `${Math.ceil(wait)} с` : across(wait)}` };
    },
    // место пассажира в трамвае n: seat — [влево, вперёд] в средней секции
    seat(n, time, [a, d], out = {}) {
      const t = line.tram(n, time), b = line.bodies(t)[1];
      return Object.assign(out, { t, x: b.x + Math.cos(b.h) * a + Math.sin(b.h) * d, z: b.z - Math.sin(b.h) * a + Math.cos(b.h) * d, y: FLOOR, h: b.h + (t.dir ? Math.PI : 0) });
    },
    // куда выйти из трамвая
    exit(t) {
      const side = t.dir ? -1 : 1, p = line.on(t.s + 5.5, side * (PLATFORM.inner + 0.7));
      return { x: p.x, z: p.z, y: PLATFORM.high, heading: p.h + (t.dir ? Math.PI : 0) };
    },
    warm: () => Object.values(mesh),
  };
}

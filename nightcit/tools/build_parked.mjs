// Припаркованные машины: те же кузова из Blender, что ездят в потоке, только проще и с колёсами на месте.
// node tools/build_parked.mjs [public/models/cars] [public/models/parked.glb]; пакеты как у pack_models.mjs плюс three
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [, , from = 'public/models/cars', to = 'public/models/parked.glb'] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
// модель, сдвиг колёс вбок, перед, зад и размер колеса — как FIT в public/js/drive/carmodel.js
const CARS = { parked_a: ['korolla', 0.76, 1.354, -1.354, 0.935], parked_b: ['kruzak', 0.773, 1.408, -1.408, 1.107], parked_c: ['kobalt', 0.728, 1.358, -1.358, 0.913], parked_d: ['sorokovka', 0.774, 1.377, -1.377, 1.047], parked_e: ['zhiga', 0.696, 1.214, -1.214, 0.81], parked_f: ['rafik', 0.78, 1.344, -1.344, 1.059, 3900] }; // у «Рафика» кузов из множества мелких кусков: общего предела ему мало
const kits = new Map();
for (const file of ['patrol', ...Object.values(CARS).map(([car]) => `flow/${car}`)]) for (const n of (await io.read(`${from}/${file}.glb`)).getRoot().getDefaultScene().listChildren()) kits.set(n.getName(), n);
const kit = (name) => kits.get(name);
const BODY = 2100, WHEEL = 130;

// узел → список вершин и треугольников в осях игры; name решает, чем станет кусок
function flat(node, sort) {
  const out = { pos: [], nor: [], col: [], kind: [], index: [] };
  node.traverse((n) => {
    const mesh = n.getMesh(), m = n.getWorldMatrix();
    for (const p of mesh?.listPrimitives() ?? []) {
      const mat = p.getMaterial(), kind = sort(mat.getName(), mat.getRoughnessFactor());
      if (kind === null) continue;
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), C = p.getAttribute('COLOR_0'), base = out.pos.length / 3, tone = mat.getBaseColorFactor(), v = [], q = [], c = [];
      for (let i = 0; i < P.getCount(); i++) {
        P.getElement(i, v);
        N.getElement(i, q);
        C ? C.getElement(i, c) : c.splice(0, 9, 1, 1, 1);
        out.pos.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
        const w = [m[0] * q[0] + m[4] * q[1] + m[8] * q[2], m[1] * q[0] + m[5] * q[1] + m[9] * q[2], m[2] * q[0] + m[6] * q[1] + m[10] * q[2]], len = Math.hypot(...w) || 1;
        out.nor.push(...w.map((k) => k / len));
        out.col.push(...(kind === 'tint_gloss' ? c.slice(0, 3) : [0, 1, 2].map((k) => tone[k] * c[k])));
        out.kind.push(kind);
      }
      out.index.push(...[...p.getIndices().getArray()].map((i) => i + base));
    }
  });
  return out;
}
function thin(part, most, error) { // стёкла не упрощаем: от них остаются осколки
  const n = part.pos.length / 3, look = new Float32Array(n * 6), pos = new Float32Array(part.pos), kinds = [...new Set(part.kind)];
  for (let i = 0; i < n; i++) look.set([...part.col.slice(i * 3, i * 3 + 3), ...part.nor.slice(i * 3, i * 3 + 3)], i * 6);
  // каждый вид материала упрощаем сам по себе, края кусков остаются на месте
  const out = { ...part, index: [] }, whole = part.index.length;
  for (const kind of kinds) {
    const own = [];
    for (let t = 0; t < whole; t += 3) if (part.kind[part.index[t]] === kind) own.push(part.index[t], part.index[t + 1], part.index[t + 2]);
    if (kind === 'gloss_pane') {
      out.index.push(...own);
      continue;
    }
    const share = Math.max(12, Math.floor((own.length / whole) * most * (kind === 'tint_gloss' ? 1.35 : 0.9))) * 3;
    const [list] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(own), pos, 3, look, 6, [0.6, 0.6, 0.6, 0.5, 0.5, 0.5], null, Math.min(own.length, share), error, ['Prune', 'Permissive']);
    out.index.push(...list);
  }
  return out;
}

// игра не рисует изнанку, а часть стёкол и деталей в моделях смотрит внутрь: добавляем им вторую сторону
function lined(part, all) {
  const n = part.pos.length / 3, back = new Map(), out = { pos: [...part.pos], nor: [...part.nor], col: [...part.col], kind: [...part.kind], index: [...part.index] };
  const twin = (i) => {
    if (!back.has(i)) {
      back.set(i, n + back.size);
      out.pos.push(...part.pos.slice(i * 3, i * 3 + 3));
      out.nor.push(...part.nor.slice(i * 3, i * 3 + 3).map((v) => -v));
      out.col.push(...part.col.slice(i * 3, i * 3 + 3));
      out.kind.push(part.kind[i]);
    }
    return back.get(i);
  };
  for (let t = 0; t < part.index.length; t += 3) {
    const [a, b, c] = part.index.slice(t, t + 3), inward = part.nor[a * 3] * part.pos[a * 3] + part.nor[a * 3 + 1] * (part.pos[a * 3 + 1] - 0.8) + part.nor[a * 3 + 2] * part.pos[a * 3 + 2] * 0.4 < 0;
    if (inward && (all || part.kind[a] === 'gloss_pane')) out.index.push(twin(c), twin(b), twin(a));
  }
  return out;
}

const doc = new Document(), scene = doc.createScene(), buffer = doc.createBuffer(), mats = new Map();
doc.createExtension(KHRMeshQuantization).setRequired(true);
const material = (name) => mats.get(name) ?? mats.set(name, doc.createMaterial(name).setRoughnessFactor({ matte: 0.7, gloss_trim: 0.12, gloss_pane: 0.05 }[name] ?? 0.1)).get(name);
const sort = (name, rough) => (/^(lens|plate_)/.test(name) ? null : name === 'paint' ? 'tint_gloss' : name === 'car_glass' ? 'gloss_pane' : rough < 0.3 ? 'gloss_trim' : 'matte');
const wheel = thin(flat(kit('wheel_lo'), () => 'matte'), WHEEL, 0.25);
for (const [name, [car, x, front, rear, size, most = BODY]] of Object.entries(CARS)) {
  const body = lined(thin(flat(kit(`car_${car}_lo`), sort), most, 0.05), most > BODY), mesh = doc.createMesh(name), groups = new Map();
  const add = (part, i, put) => {
    const kind = part.kind[i];
    if (!groups.has(kind)) groups.set(kind, { pos: [], nor: [], col: [], index: [], seen: new Map() });
    const g = groups.get(kind), key = `${put?.id ?? ''}:${i}`;
    if (!g.seen.has(key)) {
      g.seen.set(key, g.pos.length / 3);
      const p = part.pos.slice(i * 3, i * 3 + 3), q = part.nor.slice(i * 3, i * 3 + 3);
      if (put) {
        g.pos.push(p[0] * put.k * put.s + put.x, p[1] * put.k + put.y, p[2] * put.k * put.s + put.z);
        g.nor.push(q[0] * put.s, q[1], q[2] * put.s);
      } else {
        g.pos.push(...p);
        g.nor.push(...q);
      }
      g.col.push(...part.col.slice(i * 3, i * 3 + 3));
    }
    g.index.push(g.seen.get(key));
  };
  for (const i of body.index) add(body, i);
  for (const s of [1, -1]) for (const z of [front, rear]) for (const i of wheel.index) add(wheel, i, { id: `${s}${z}`, s, k: size, x: s * x, y: 0.352 * size, z });
  let faces = 0;
  for (const [kind, g] of groups) {
    const put = (type, list) => doc.createAccessor().setType(type).setArray(list).setBuffer(buffer);
    mesh.addPrimitive(doc.createPrimitive().setMaterial(material(kind)).setAttribute('POSITION', put('VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', put('VEC3', new Float32Array(g.nor)))
      .setAttribute('COLOR_0', put('VEC3', new Float32Array(g.col.map((v) => Math.min(1, v))))).setIndices(put('SCALAR', new Uint16Array(g.index))));
    faces += g.index.length / 3;
  }
  scene.addChild(doc.createNode(name).setMesh(mesh));
  console.log(name, car, faces);
}
await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
await io.write(to, doc);

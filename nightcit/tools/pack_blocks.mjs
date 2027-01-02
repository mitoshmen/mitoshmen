// Участки из tools/build_blocks.py → public/almaty/blocks/N.glb (вид издали и средний) и N-near.glb (подробный)
// node tools/pack_blocks.mjs папка_участков папка_назначения [остаток от деления] [на сколько] — можно запускать частями сразу
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const [from, to, part = 0, parts = 1] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const LEVELS = { near: 0.07, mid: 0.35, far: 1.5 }; // на сколько метров можно упростить
mkdirSync(to, { recursive: true });
const total = {};
for (const file of readdirSync(from).filter((f) => /^b\d+\.json$/.test(f)).filter((f) => parseInt(f.slice(1)) % parts === +part)) {
  const id = file.slice(1, -5), head = JSON.parse(readFileSync(`${from}/${file}`)), raw = readFileSync(`${from}/b${id}.bin`), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const out = Object.fromEntries(Object.keys(LEVELS).map((k) => [k, { p: [], c: [], i: [] }]));
  let at = 0;
  for (const [n, r, g, b, use] of head) {
    const f = all.subarray(at, (at += n * 9)), ids = new Map(), p = [], index = new Uint32Array(n * 3);
    for (let v = 0; v < n * 3; v++) {
      const k = `${Math.round(f[v * 3] * 100)},${Math.round(f[v * 3 + 1] * 100)},${Math.round(f[v * 3 + 2] * 100)}`;
      let i = ids.get(k);
      if (i === undefined) {
        ids.set(k, (i = p.length / 3));
        p.push(f[v * 3], f[v * 3 + 1], f[v * 3 + 2]);
      }
      index[v] = i;
    }
    const pos = new Float32Array(p), scale = MeshoptSimplifier.getScale(pos, 3) || 1;
    for (const [level, error] of Object.entries(LEVELS)) {
      const [tris] = MeshoptSimplifier.simplify(index, pos, 3, 0, error / scale, ['Prune']), o = out[level], used = new Map();
      for (const v of tris) {
        let i = used.get(v);
        if (i === undefined) {
          used.set(v, (i = o.p.length / 3));
          o.p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          o.c.push(r, g, b, use * 40);
        }
        o.i.push(i);
      }
    }
  }
  for (const [name, levels] of [[id, ['mid', 'far']], [`${id}-near`, ['near']]]) {
    const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene();
    for (const level of levels) {
      const o = out[level];
      total[level] = (total[level] ?? 0) + o.i.length / 3;
      if (!o.i.length) continue;
      const prim = doc.createPrimitive().setMaterial(doc.createMaterial('blocks')).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(o.i)).setBuffer(buffer))
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(o.p)).setBuffer(buffer))
        .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(new Uint8Array(o.c)).setNormalized(true).setBuffer(buffer));
      scene.addChild(doc.createNode(level).setMesh(doc.createMesh(level).addPrimitive(prim)));
    }
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeColor: 8 }));
    await io.write(`${to}/${name}.glb`, doc);
  }
}
console.log(JSON.stringify(total));

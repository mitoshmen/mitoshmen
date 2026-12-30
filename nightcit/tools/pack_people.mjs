// Сжатие персонажей (кости, движения и развёртка остаются): node tools/pack_people.mjs папка папка [имена: wear_male wear_female]
// Пакеты те же, что у pack_models.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [from, to] = process.argv.slice(2);
for (const name of process.argv.slice(4).length ? process.argv.slice(4) : ['male', 'female']) {
  const doc = await io.read(`${from}/${name}.glb`);
  await doc.transform(resample(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 10, quantizeTexcoord: 14 }), prune({ keepAttributes: true, keepLeaves: true }), unpartition());
  await io.write(`${to}/${name}.glb`, doc);
}

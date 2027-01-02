// Сжатие лошади, мотоцикла и вертолёта: кости, движения и развёртка остаются, картинки — webp.
// node tools/pack_mounts.mjs папка папка. Пакеты те же, что у pack_models.mjs, и sharp
import { readdirSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [from, to] = process.argv.slice(2);
for (const name of readdirSync(from).filter((f) => f.endsWith('.glb'))) {
  const doc = await io.read(`${from}/${name}`);
  for (const m of doc.getRoot().listMaterials()) m.setExtension('KHR_materials_specular', null).setExtension('KHR_materials_ior', null);
  await doc.transform(resample(), dedup(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [256, 256] }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 12 }), prune({ keepAttributes: false, keepLeaves: true }), unpartition());
  await io.write(`${to}/${name}`, doc);
}

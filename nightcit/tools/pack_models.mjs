// Сжатие моделей для сети: node tools/pack_models.mjs вход.glb выход.glb
// Нужны пакеты (в саму игру они не входят): npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, quantize, unpartition, weld } from '@gltf-transform/functions';

const [source, target] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(source);
// развёртка нужна только номерам и окнам
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const name = p.getMaterial()?.getName() ?? '';
  if (!/^(plate_|lm_window|lm_curtain|lm_bronze)/.test(name)) p.setAttribute('TEXCOORD_0', null);
}
await doc.transform(weld(), quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 12, quantizeColor: 8 }), prune({ keepAttributes: true }), unpartition());
await io.write(target, doc);

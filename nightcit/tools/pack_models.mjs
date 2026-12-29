// Сжатие моделей для сети: node tools/pack_models.mjs вход.glb [ещё.glb …] выход.glb (несколько входных склеиваются)
// node tools/pack_models.mjs --each папка папка — каждый файл отдельно
// Нужны пакеты (в саму игру они не входят): npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
import { mkdirSync, readdirSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, meshopt, prune, quantize, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const args = process.argv.slice(2), target = args.pop();
if (args[0] === '--each') {
  mkdirSync(target, { recursive: true });
  for (const f of readdirSync(args[1])) if (f.endsWith('.glb')) await pack([`${args[1]}/${f}`], `${target}/${f}`, true); // здания грузятся в пути: сжимаем сильнее
} else await pack(args, target);

async function pack(files, target, tight = false) {
  const doc = await io.read(files.shift());
  const [main] = doc.getRoot().listScenes(), have = new Set(main.listChildren().map((n) => n.getName()));
  for (const file of files) {
    mergeDocuments(doc, await io.read(file));
    for (const scene of doc.getRoot().listScenes().slice(1)) {
      for (const node of scene.listChildren()) if (!have.has(node.getName())) {
        have.add(node.getName());
        main.addChild(node);
      }
      scene.dispose();
    }
  }
  // развёртка нужна только номерам, окнам и тому, что рисует игра
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const name = p.getMaterial()?.getName() ?? '';
    if (!/^(plate_|lm_window|lm_curtain|lm_bronze|lm_skin|lm_shop|screen_|map_|mirror_glass)/.test(name)) p.setAttribute('TEXCOORD_0', null);
  }
  await doc.transform(dedup(), weld(), tight ? meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 8, quantizeTexcoord: 14 }) : quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 14, quantizeColor: 8 }), prune({ keepAttributes: true }), unpartition());
  await io.write(target, doc);
}

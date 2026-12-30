// Сжатие залов для сети: node tools/pack_halls.mjs папка_после_build_halls public
// Развёртки и картинки остаются (стены — с картой света). Нужны пакеты: @gltf-transform/{core,extensions,functions} meshoptimizer sharp
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [, , from, to] = process.argv, out = `${to}/models/halls`;
mkdirSync(out, { recursive: true });
for (const f of readdirSync(from)) {
  const id = f.replace(/(-light|-env)?\.\w+$/, '');
  if (f.endsWith('.glb')) {
    const doc = await io.read(`${from}/${f}`);
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial()?.getName() ?? '';
      if (!p.getMaterial()?.getBaseColorTexture() && !/^(screen_|mirror)/.test(m)) p.setAttribute('TEXCOORD_0', null); // одноцветному развёртка не нужна
      if (mesh.getName() !== 'arch' && !mesh.listParents().some((n) => n.getName?.() === 'arch')) p.setAttribute('TEXCOORD_1', null);
      if (/^(screen_|mirror|glass)/.test(m) || p.getAttribute('TEXCOORD_1')) for (const a of ['NORMAL', 'COLOR_0']) if (m !== 'mirror') p.setAttribute(a, null);
    }
    await doc.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }), weld(), prune({ keepAttributes: true, keepLeaves: true }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [1024, 1024], pattern: /^(?!.*atlas)/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8 }));
    await io.write(`${out}/${f}`, doc);
  } else if (/-(light|env)\.png$/.test(f)) await sharp(`${from}/${f}`).webp({ quality: f.includes('light') ? 90 : 80 }).toFile(`${out}/${f.replace('.png', '.webp')}`);
  else if (f.endsWith('.json')) writeFileSync(`${out}/${f}`, readFileSync(`${from}/${f}`));
  else continue;
  console.log(id, f);
}

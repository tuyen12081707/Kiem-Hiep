/** Nén GLB do Blender xuất: gộp đỉnh trùng, lượng tử hóa mọi thứ trừ vị trí, rồi nén Meshopt. Chạy: node tools/blender/pack.mjs <thư mục nguồn> <thư mục đích> */
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
mkdirSync(out, { recursive: true });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const f of readdirSync(src).filter((x) => x.endsWith('.glb'))) {
  const doc = await io.read(join(src, f));
  // Vị trí giữ float 32 bit nhưng làm tròn tới 0,05 mm để nén tốt mà không lệch xương
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const t of [p, ...p.listTargets()]) {
    const a = t.getAttribute('POSITION')?.getArray();
    if (a) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 16384) / 16384;
  }
  await doc.transform(dedup(), weld(), quantize({ pattern: /^(?!POSITION)/, patternTargets: /^$/, quantizeNormal: 8, quantizeColor: 8, quantizeWeight: 8, quantizeTexcoord: 14 }), reorder({ encoder: MeshoptEncoder }), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(join(out, f), doc);
  console.log(f, `${(statSync(join(src, f)).size / 1024) | 0} KB -> ${(statSync(join(out, f)).size / 1024) | 0} KB`);
}

/**
 * Phase 0 pipeline script: optimize the Blender-exported BodyParts3D appendix-region GLB
 * with EXT_meshopt_compression using the repo's existing @gltf-transform/core + meshoptimizer.
 *
 * Run:
 *   node frontend/scripts/prepare-appendix-spike.mjs /tmp/appendix-region-raw.glb
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rawInput = process.argv[2] ?? '/tmp/appendix-region-raw.glb';
const outPath = resolve(frontend, 'public/models/appendix-region-spike.glb');

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

const rawBytes = readFileSync(rawInput).byteLength;
const doc = await io.read(rawInput);
const root = doc.getRoot();
const scene = root.getDefaultScene() ?? root.listScenes()[0];

const meshes = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  let tris = 0;
  let hasUV = false;
  for (const prim of mesh.listPrimitives()) {
    const idx = prim.getIndices();
    const pos = prim.getAttribute('POSITION');
    tris += idx ? idx.getCount() / 3 : pos ? pos.getCount() / 3 : 0;
    if (prim.getAttribute('TEXCOORD_0')) hasUV = true;
  }
  meshes.push({ name: node.getName(), triangles: Math.round(tris), hasUV });
}

doc
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });

const glb = Buffer.from(await io.writeBinary(doc));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, glb);

const bounds = getBounds(scene);
const round = (v) => v.map((n) => +n.toFixed(4));
const sha256 = createHash('sha256').update(glb).digest('hex');

console.info(
  JSON.stringify(
    {
      output: 'public/models/appendix-region-spike.glb',
      rawBytes,
      compressedBytes: glb.byteLength,
      savingsPct: +((1 - glb.byteLength / rawBytes) * 100).toFixed(1),
      sha256,
      bounds: { min: round(bounds.min), max: round(bounds.max) },
      meshes,
    },
    null,
    2,
  ),
);

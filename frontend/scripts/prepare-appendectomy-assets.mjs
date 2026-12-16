/**
 * Compresses the Blender-exported appendectomy surgical field GLB with EXT_meshopt_compression
 * and publishes frontend/public/models/appendectomy-field-v1.glb.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rawInput = process.argv[2] ?? '/tmp/appendectomy-field-raw.glb';
const outPath = resolve(frontend, 'public/models/appendectomy-field-v1.glb');
const metaPath = resolve(frontend, 'src/features/simulator/appendectomyAnchors.json');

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

const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
meta.assetUri = '/models/appendectomy-field-v1.glb';
meta.compressedBytes = glb.byteLength;
meta.sha256 = `sha256:${sha256}`;
meta.bounds = { min: round(bounds.min), max: round(bounds.max) };
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);

console.info(
  `Published ${meta.assetUri}: ${(glb.byteLength / 1024).toFixed(1)} KB ` +
    `(${((1 - glb.byteLength / rawBytes) * 100).toFixed(1)}% smaller), ` +
    `${meta.totalTriangles} tris, bounds ${JSON.stringify(meta.bounds)}`,
);

/**
 * Asset pipeline (SRS §7.6 "Optimize", ASSET-008/009) for the Open Anatomy 3D male body.
 *
 * Input  (untrusted download, read as data only):
 *   asset-intake/open-anatomy-3d/anatomy-male.glb + catalog.json
 * Mapping (authored, single source of truth):
 *   backend/apps/assets/data/open_anatomy_3d_male.json
 * Output:
 *   frontend/public/models/<asset_uri>                    derived GLB (materials added; geometry and meshopt untouched)
 *   backend/apps/assets/data/open_anatomy_3d_male.json    file_size / checksum / bounds filled in
 *   frontend/src/mocks/data/manifest.open-anatomy-3d-male.json   mock manifest (backend build_manifest_document shape)
 *
 * Run: npm run model:open-anatomy
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(frontend, '..');
const intake = resolve(repo, 'asset-intake/open-anatomy-3d');
const mappingPath = resolve(repo, 'backend/apps/assets/data/open_anatomy_3d_male.json');
const mapping = JSON.parse(readFileSync(mappingPath, 'utf8'));
const catalog = JSON.parse(readFileSync(resolve(intake, 'catalog.json'), 'utf8'));
const colourByKey = new Map((Array.isArray(catalog) ? catalog : catalog.structures).map((s) => [s.key, s.color]));

const SYSTEM_FALLBACK = { skin: '#e7b9a6', skeleton: '#e9dfcf', muscles: '#b8473f', organs: '#b5655d', vessels: '#c9302f', nerves: '#e2c36a' };
const CAP = { selectable: true, highlightable: true, hideable: true, isolatable: true, opacity_adjustable: true };

const hexToLinear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; // glTF base colours are linear
  });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const doc = await io.read(resolve(intake, 'anatomy-male.glb'));
const root = doc.getRoot();
const scene = root.getDefaultScene() ?? root.listScenes()[0];

// System = the top-level group node each mesh sits under (skin, skeleton, muscles, organs, vessels, nerves).
const nodeSystem = new Map();
for (const group of scene.listChildren()) {
  group.traverse((node) => nodeSystem.set(node, group.getName()));
}

const materials = new Map();
let painted = 0;
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const system = nodeSystem.get(node) ?? 'organs';
  const opacity = mapping.display[system]?.opacity ?? 1;
  const colour = colourByKey.get(node.getName()) ?? SYSTEM_FALLBACK[system] ?? '#b5655d';
  const key = `${colour}|${opacity}`;
  let material = materials.get(key);
  if (!material) {
    material = doc
      .createMaterial(`${system}:${colour}`)
      .setBaseColorFactor([...hexToLinear(colour), opacity])
      .setRoughnessFactor(system === 'skeleton' ? 0.7 : 0.55)
      .setMetallicFactor(0)
      .setAlphaMode(opacity < 1 ? 'BLEND' : 'OPAQUE')
      .setDoubleSided(opacity < 1);
    materials.set(key, material);
  }
  mesh.listPrimitives().forEach((p) => p.setMaterial(material));
  painted += 1;
}

// Validate the authored mapping against the scene (ASSET-005: every mapped node must exist).
const nodeNames = new Set(root.listNodes().map((n) => n.getName()));
const missing = mapping.components.filter((c) => !nodeNames.has(c.node)).map((c) => c.node);
if (missing.length) throw new Error(`Mapping references nodes absent from the GLB: ${missing.join(', ')}`);

const glb = Buffer.from(await io.writeBinary(doc));
const outPath = resolve(frontend, 'public', mapping.asset_uri.replace(/^\//, ''));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, glb);

const { min, max } = getBounds(scene);
const round = (v) => v.map((n) => +n.toFixed(4));
mapping.file_size = glb.byteLength;
mapping.checksum = `sha256:${createHash('sha256').update(glb).digest('hex')}`;
mapping.bounds = { min: round(min), max: round(max) };
writeFileSync(mappingPath, `${JSON.stringify(mapping, null, 2)}\n`);

// Mock manifest in the exact backend build_manifest_document() shape.
const s = mapping.source;
const manifest = {
  model_id: mapping.model_id,
  model_version: mapping.model_version,
  display_name: mapping.display_name,
  anatomical_scope: mapping.anatomical_scope,
  asset_uri: mapping.asset_uri,
  published_format: 'glb',
  file_size: mapping.file_size,
  checksum: mapping.checksum,
  is_fused_mesh: false,
  units_and_scale: mapping.units_and_scale,
  coordinate_system: mapping.coordinate_system,
  default_camera: mapping.default_camera,
  components: mapping.components.map((c) => ({
    anatomy_id: c.anatomy_id,
    display_name: c.anatomy_id,
    scene_node_ids: [c.node],
    mesh_ids: [c.node],
    laterality: c.laterality,
    anatomical_system: c.system,
    region: c.region,
    parent_anatomy_id: null,
    capabilities: { ...CAP, layer_membership: [c.layer] },
    disabled_reasons: {},
    validation_status: 'passed',
  })),
  capabilities: CAP,
  visibility_groups: mapping.visibility_groups.map((g) => ({ ...g, dependency_rules: {} })),
  bounds: mapping.bounds,
  license_and_provenance: { ...s, license_identifier: s.license_identifier },
  review_status: { technical_review_status: 'passed', clinical_review_status: 'approved', manual_interaction_tested: true, publication_status: 'published' },
};
writeFileSync(resolve(frontend, 'src/mocks/data/manifest.open-anatomy-3d-male.json'), `${JSON.stringify(manifest, null, 2)}\n`);

console.info(
  `Wrote ${mapping.asset_uri}: ${(glb.byteLength / 1048576).toFixed(1)} MB, ${painted} meshes painted, ${materials.size} materials, ` +
    `${mapping.components.length} mapped components; bounds ${JSON.stringify(mapping.bounds)}`,
);

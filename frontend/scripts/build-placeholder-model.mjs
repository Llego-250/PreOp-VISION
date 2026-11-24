/**
 * Builds the PLACEHOLDER reference model used until the product owner selects a
 * licensed anatomy package (SRS D-02, Appendix A).
 *
 * Output:
 *   public/models/fullbody-ref-v3.2.glb        stylised primitives, NOT anatomical geometry
 *   src/mocks/data/manifest.fullbody-ref.json  manifest in the backend's
 *                                              build_manifest_document() shape (SRS §7.2)
 *
 * The manifest is the only place anatomy IDs are attached to scene nodes. The app
 * never infers IDs or capabilities from node/mesh names (§7.3, FR-035).
 *
 * Coordinate system: metres, +Y up, +Z anterior, patient's right = -X.
 * Run: npm run model:placeholder
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// GLTFExporter reads Blobs through FileReader, which Node does not provide.
globalThis.FileReader ??= class FileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`;
      this.onloadend?.();
    });
  }
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODEL_ID = 'fullbody-ref';
const MODEL_VERSION = '3.2';
const CAP_KEYS = ['selectable', 'highlightable', 'hideable', 'isolatable', 'opacity_adjustable'];

// --- geometry helpers ----------------------------------------------------------
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function material(color, { opacity = 1, roughness = 0.55 } = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness: 0,
    transparent: opacity < 1,
    opacity,
    side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function ellipsoid(r, segments = 32) {
  const g = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75));
  g.scale(r[0], r[1], r[2]);
  return g;
}

function tube(points, radius, segments = 48) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return new THREE.TubeGeometry(curve, segments, radius, 10, false);
}

function capsuleBetween(a, b, radius) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CapsuleGeometry(radius, dir.length(), 8, 16);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dir.clone().normalize()));
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

/** Sphere tapered toward +X: a rough wedge for the left lobe of the liver. */
function wedge(r, taper = 0.7) {
  const g = ellipsoid(r, 40);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const t = THREE.MathUtils.clamp((pos.getX(i) / r[0] + 1) / 2, 0, 1);
    pos.setY(i, pos.getY(i) * (1 - taper * t));
    pos.setZ(i, pos.getZ(i) * (1 - taper * 0.5 * t));
  }
  g.computeVertexNormals();
  return g;
}

function place(g, p, rot = [0, 0, 0]) {
  g.rotateX(rot[0]);
  g.rotateY(rot[1]);
  g.rotateZ(rot[2]);
  g.translate(p.x, p.y, p.z);
  return g;
}

/** Strip to position+normal so heterogeneous primitives can be merged. */
function mergeable(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const key of Object.keys(n.attributes)) {
    if (key !== 'position' && key !== 'normal') n.deleteAttribute(key);
  }
  return n;
}

// --- scene + manifest components ----------------------------------------------
const scene = new THREE.Scene();
scene.name = 'PreOpReferenceBody';
/** @type {Map<string, any>} */
const components = new Map();

/**
 * Adds a mesh node. `spec` attaches it to an anatomy ID; null leaves it unmapped
 * (a context mesh the app must never assign an ID to — FR-024).
 */
function addNode(nodeId, geometry, mat, spec) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = nodeId;
  scene.add(mesh);
  if (!spec) return;
  const existing = components.get(spec.anatomy_id);
  if (existing) {
    existing.scene_node_ids.push(nodeId);
    existing.mesh_ids.push(nodeId);
    return;
  }
  const declared = {
    selectable: true,
    highlightable: true,
    hideable: true,
    isolatable: true,
    opacity_adjustable: true,
    ...spec.caps,
  };
  const disabled_reasons = {};
  for (const key of CAP_KEYS) {
    if (!declared[key]) {
      disabled_reasons[key] =
        `Capability '${key}' is not declared in model manifest ${MODEL_ID} v${MODEL_VERSION}.`;
    }
  }
  components.set(spec.anatomy_id, {
    anatomy_id: spec.anatomy_id,
    display_name: spec.name,
    scene_node_ids: [nodeId],
    mesh_ids: [nodeId],
    laterality: spec.laterality ?? 'midline',
    anatomical_system: spec.system,
    region: spec.region,
    parent_anatomy_id: spec.parent ?? null,
    capabilities: {
      ...Object.fromEntries(CAP_KEYS.map((k) => [k, !!declared[k]])),
      layer_membership: spec.layers ?? [],
    },
    disabled_reasons,
    validation_status: 'passed',
  });
}

const s = (anatomy_id, name, system, region, extra = {}) => ({
  anatomy_id,
  name,
  system,
  region,
  ...extra,
});

// Body shell: translucent, unmapped context mesh.
addNode(
  'ctx_body_shell',
  mergeGeometries(
    [
      place(ellipsoid([0.085, 0.105, 0.095]), v(0, 1.64, 0)),
      capsuleBetween(v(0, 1.47, 0), v(0, 1.55, 0), 0.05),
      place(ellipsoid([0.17, 0.27, 0.11], 40), v(0, 1.2, 0)),
      place(ellipsoid([0.15, 0.11, 0.1]), v(0, 0.95, 0)),
      capsuleBetween(v(-0.17, 1.4, 0), v(-0.5, 1.33, 0), 0.042),
      capsuleBetween(v(-0.5, 1.33, 0), v(-0.8, 1.27, 0.02), 0.034),
      place(ellipsoid([0.06, 0.025, 0.035]), v(-0.86, 1.26, 0.02)),
      capsuleBetween(v(0.17, 1.4, 0), v(0.5, 1.33, 0), 0.042),
      capsuleBetween(v(0.5, 1.33, 0), v(0.8, 1.27, 0.02), 0.034),
      place(ellipsoid([0.06, 0.025, 0.035]), v(0.86, 1.26, 0.02)),
      capsuleBetween(v(-0.09, 0.9, 0), v(-0.1, 0.5, 0.01), 0.068),
      capsuleBetween(v(-0.1, 0.5, 0.01), v(-0.11, 0.1, -0.01), 0.05),
      place(ellipsoid([0.045, 0.03, 0.11]), v(-0.115, 0.035, 0.05)),
      capsuleBetween(v(0.09, 0.9, 0), v(0.1, 0.5, 0.01), 0.068),
      capsuleBetween(v(0.1, 0.5, 0.01), v(0.11, 0.1, -0.01), 0.05),
      place(ellipsoid([0.045, 0.03, 0.11]), v(0.115, 0.035, 0.05)),
    ].map(mergeable),
  ),
  material('#c46a5e', { opacity: 0.2, roughness: 0.7 }),
  null,
);

// Liver and hepatobiliary ---------------------------------------------------------
const LIVER = '#8e3b3f';
const ARTERY = '#e24b4b';
const PORTAL = '#5e5a9e';
const BILIARY = '#7fa36b';

addNode(
  'z_hep_rl',
  place(ellipsoid([0.078, 0.058, 0.072], 48), v(-0.062, 1.128, 0.012), [0, 0, 0.12]),
  material(LIVER, { roughness: 0.45 }),
  s('liver-right-lobe', 'Right lobe', 'digestive', 'abdomen', {
    parent: 'liver',
    laterality: 'right',
    layers: ['Liver surface'],
  }),
);
addNode(
  'z_hep_ll',
  place(wedge([0.07, 0.04, 0.055]), v(0.045, 1.142, 0.028)),
  material(LIVER, { roughness: 0.45 }),
  s('liver-left-lobe', 'Left lobe', 'digestive', 'abdomen', {
    parent: 'liver',
    laterality: 'left',
    layers: ['Liver surface'],
  }),
);
addNode(
  'z_hep_cl',
  place(ellipsoid([0.02, 0.026, 0.018]), v(-0.012, 1.122, -0.045)),
  material('#7b2f35'),
  s('liver-caudate-lobe', 'Caudate lobe', 'digestive', 'abdomen', {
    parent: 'liver',
    layers: ['Liver surface'],
  }),
);
addNode(
  'z_hep_fl',
  tube(
    [v(-0.004, 1.19, 0.06), v(-0.006, 1.16, 0.085), v(-0.008, 1.12, 0.088), v(-0.01, 1.09, 0.07)],
    0.0035,
    32,
  ),
  material('#c25a5f'),
  // A thin ligament bound to the liver surface: hidden only together with that layer.
  s('falciform-ligament', 'Falciform ligament', 'digestive', 'abdomen', {
    parent: 'liver',
    layers: ['Liver surface'],
    caps: { hideable: false },
  }),
);
addNode(
  'z_hep_seg',
  mergeGeometries(
    [
      place(new THREE.PlaneGeometry(0.11, 0.1), v(-0.1, 1.128, 0.012), [0, Math.PI / 2, 0]),
      place(new THREE.PlaneGeometry(0.11, 0.1), v(-0.035, 1.13, 0.012), [0, Math.PI / 2 - 0.25, 0]),
      place(new THREE.PlaneGeometry(0.1, 0.08), v(0.02, 1.138, 0.02), [0, Math.PI / 2, 0]),
      place(new THREE.PlaneGeometry(0.19, 0.12), v(-0.03, 1.122, 0.012), [Math.PI / 2, 0, 0]),
    ].map(mergeable),
  ),
  material('#f4c9c6', { opacity: 0.55 }),
  s('couinaud-segments', 'Couinaud segments', 'digestive', 'abdomen', {
    parent: 'liver',
    layers: ['Couinaud segments'],
  }),
);
addNode(
  'z_gb',
  place(ellipsoid([0.013, 0.027, 0.013]), v(-0.048, 1.078, 0.064), [0.5, 0, -0.25]),
  material('#6d8f4e', { roughness: 0.35 }),
  s('gallbladder', 'Gallbladder', 'digestive', 'abdomen', { layers: ['Biliary tree'] }),
);
addNode(
  'z_bil_chd',
  tube([v(-0.026, 1.104, 0.02), v(-0.028, 1.092, 0.024), v(-0.03, 1.08, 0.026)], 0.0028, 12),
  material(BILIARY),
  s('common-hepatic-duct', 'Common hepatic duct', 'digestive', 'abdomen', {
    layers: ['Biliary tree'],
  }),
);
addNode(
  'z_bil_cd',
  tube([v(-0.046, 1.062, 0.058), v(-0.04, 1.07, 0.04), v(-0.03, 1.078, 0.027)], 0.0024, 12),
  material(BILIARY),
  s('cystic-duct', 'Cystic duct', 'digestive', 'abdomen', { layers: ['Biliary tree'] }),
);
addNode(
  'z_bil_cbd',
  tube([v(-0.03, 1.078, 0.026), v(-0.028, 1.06, 0.022), v(-0.024, 1.04, 0.018)], 0.003, 16),
  material(BILIARY),
  s('common-bile-duct', 'Common bile duct', 'digestive', 'abdomen', { layers: ['Biliary tree'] }),
);

const artery = (id, name, nodeId, pts, r) =>
  addNode(
    nodeId,
    tube(pts, r, 16),
    material(ARTERY, { roughness: 0.35 }),
    s(id, name, 'cardiovascular', 'abdomen', { layers: ['Hepatic arteries'] }),
  );
artery(
  'coeliac-trunk',
  'Coeliac trunk',
  'cv_ct',
  [v(0.016, 1.09, -0.045), v(0.016, 1.09, -0.03), v(0.015, 1.09, -0.016)],
  0.0045,
);
artery(
  'common-hepatic-artery',
  'Common hepatic artery',
  'cv_cha',
  [v(0.015, 1.09, -0.016), v(0.0, 1.088, -0.008), v(-0.015, 1.086, 0.0)],
  0.0035,
);
artery(
  'gastroduodenal-artery',
  'Gastroduodenal artery',
  'cv_gda',
  [v(-0.015, 1.086, 0.0), v(-0.018, 1.07, 0.012), v(-0.02, 1.05, 0.022)],
  0.0025,
);
artery(
  'hepatic-artery-proper',
  'Hepatic artery proper',
  'cv_pha',
  [v(-0.015, 1.086, 0.0), v(-0.02, 1.094, 0.006), v(-0.024, 1.102, 0.01)],
  0.003,
);
artery(
  'right-hepatic-artery',
  'Right hepatic artery',
  'cv_rha',
  [v(-0.024, 1.102, 0.01), v(-0.045, 1.11, 0.012), v(-0.072, 1.12, 0.012)],
  0.0026,
);
artery(
  'left-hepatic-artery',
  'Left hepatic artery',
  'cv_lha',
  [v(-0.024, 1.102, 0.01), v(-0.005, 1.115, 0.016), v(0.022, 1.128, 0.02)],
  0.0024,
);
artery(
  'cystic-artery',
  'Cystic artery',
  'cv_cya',
  [v(-0.042, 1.108, 0.012), v(-0.046, 1.095, 0.035), v(-0.048, 1.085, 0.052)],
  0.0018,
);

// One anatomy ID mapped to three meshes (trunk + right/left branches).
const portal = s('hepatic-portal-vein', 'Hepatic portal vein', 'cardiovascular', 'abdomen', {
  layers: ['Portal vein'],
});
addNode(
  'cv_pv',
  tube([v(0.002, 1.038, -0.012), v(-0.012, 1.07, -0.006), v(-0.026, 1.1, 0.002)], 0.0065, 24),
  material(PORTAL, { roughness: 0.4 }),
  portal,
);
addNode(
  'cv_pv_r',
  tube([v(-0.026, 1.1, 0.002), v(-0.05, 1.112, 0.002), v(-0.078, 1.118, 0.004)], 0.0045, 16),
  material(PORTAL, { roughness: 0.4 }),
  portal,
);
addNode(
  'cv_pv_l',
  tube([v(-0.026, 1.1, 0.002), v(0.0, 1.118, 0.008), v(0.025, 1.13, 0.012)], 0.0042, 16),
  material(PORTAL, { roughness: 0.4 }),
  portal,
);
addNode(
  'cv_hv',
  mergeGeometries(
    [
      tube([v(-0.026, 1.172, -0.028), v(-0.07, 1.155, -0.01), v(-0.105, 1.13, 0.005)], 0.0042, 16),
      tube([v(-0.024, 1.172, -0.026), v(-0.035, 1.15, 0.015), v(-0.04, 1.12, 0.045)], 0.004, 16),
      tube([v(-0.022, 1.174, -0.026), v(0.005, 1.16, 0.0), v(0.035, 1.145, 0.02)], 0.0038, 16),
    ].map(mergeable),
  ),
  material('#8fa6d6', { roughness: 0.4 }),
  s('hepatic-veins', 'Hepatic veins', 'cardiovascular', 'abdomen', { layers: ['Hepatic veins'] }),
);
addNode(
  'cv_ivc',
  tube(
    [v(-0.026, 0.95, -0.04), v(-0.027, 1.08, -0.045), v(-0.026, 1.17, -0.03), v(-0.018, 1.22, 0.0)],
    0.011,
    48,
  ),
  material('#6f7fb8'),
  s('inferior-vena-cava', 'Inferior vena cava', 'cardiovascular', 'abdomen', {
    layers: ['Hepatic veins'],
  }),
);

// Other digestive organs -------------------------------------------------------------
addNode(
  'g_oes',
  tube(
    [v(0.0, 1.46, -0.03), v(0.005, 1.3, -0.035), v(0.02, 1.18, -0.02), v(0.045, 1.13, 0.0)],
    0.008,
  ),
  material('#d6918a'),
  s('oesophagus', 'Oesophagus', 'digestive', 'thorax'),
);
addNode(
  'g_sto',
  place(ellipsoid([0.05, 0.038, 0.032], 40), v(0.072, 1.098, 0.034), [0, 0, -0.5]),
  material('#c46f68'),
  s('stomach', 'Stomach', 'digestive', 'abdomen'),
);
addNode(
  'g_duo',
  tube(
    [
      v(0.03, 1.07, 0.04),
      v(-0.02, 1.065, 0.035),
      v(-0.04, 1.04, 0.025),
      v(-0.03, 1.005, 0.015),
      v(0.02, 1.0, 0.01),
      v(0.04, 1.025, 0.0),
    ],
    0.01,
  ),
  material('#d6918a'),
  s('duodenum', 'Duodenum', 'digestive', 'abdomen'),
);
addNode(
  'g_pan',
  tube(
    [v(-0.022, 1.03, 0.012), v(0.02, 1.045, -0.005), v(0.07, 1.06, -0.02), v(0.11, 1.075, -0.035)],
    0.012,
  ),
  material('#d9a66b'),
  s('pancreas', 'Pancreas', 'digestive', 'abdomen'),
);
addNode(
  'g_si',
  place(new THREE.TorusKnotGeometry(0.045, 0.011, 160, 10, 3, 7), v(0.0, 0.975, 0.045)),
  material('#e0a39b'),
  s('small-intestine', 'Small intestine', 'digestive', 'abdomen'),
);
addNode(
  'g_li',
  tube(
    [
      v(-0.085, 0.92, 0.035),
      v(-0.1, 0.98, 0.035),
      v(-0.1, 1.045, 0.035),
      v(-0.04, 1.06, 0.06),
      v(0.05, 1.06, 0.06),
      v(0.105, 1.05, 0.03),
      v(0.105, 0.96, 0.025),
      v(0.06, 0.91, 0.02),
      v(0.0, 0.9, 0.0),
    ],
    0.017,
    96,
  ),
  material('#c98b7a'),
  s('large-intestine', 'Large intestine', 'digestive', 'abdomen'),
);

// Cardiovascular, respiratory, musculoskeletal, urinary, nervous ----------------------
addNode(
  'cv_heart',
  place(ellipsoid([0.05, 0.062, 0.046], 40), v(0.02, 1.245, 0.035), [0, 0, -0.5]),
  material('#a8323a', { roughness: 0.4 }),
  s('heart', 'Heart', 'cardiovascular', 'thorax'),
);
addNode(
  'cv_ao',
  tube(
    [
      v(0.01, 1.28, 0.02),
      v(0.015, 1.33, 0.0),
      v(0.025, 1.32, -0.04),
      v(0.02, 1.2, -0.045),
      v(0.016, 1.05, -0.045),
      v(0.012, 0.95, -0.04),
    ],
    0.0095,
    96,
  ),
  material(ARTERY, { roughness: 0.35 }),
  s('aorta', 'Aorta', 'cardiovascular', 'thorax'),
);
addNode(
  'r_tr',
  tube([v(0, 1.5, 0.01), v(0, 1.42, 0.012), v(0, 1.34, 0.01)], 0.011, 16),
  material('#e3b7b0'),
  s('trachea', 'Trachea', 'respiratory', 'thorax'),
);
addNode(
  'r_lu_r',
  place(ellipsoid([0.068, 0.12, 0.075], 40), v(-0.08, 1.27, -0.005)),
  material('#d99a9a', { roughness: 0.75 }),
  s('lung-right', 'Right lung', 'respiratory', 'thorax', { laterality: 'right' }),
);
addNode(
  'r_lu_l',
  place(ellipsoid([0.06, 0.115, 0.07], 40), v(0.085, 1.27, -0.01)),
  material('#d99a9a', { roughness: 0.75 }),
  s('lung-left', 'Left lung', 'respiratory', 'thorax', { laterality: 'left' }),
);
{
  const dome = new THREE.SphereGeometry(0.15, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2.6);
  dome.scale(1.05, 0.38, 0.75);
  dome.translate(0, 1.145, -0.005);
  addNode(
    'm_dia',
    dome,
    material('#b5524a', { opacity: 0.6, roughness: 0.6 }),
    s('diaphragm', 'Diaphragm', 'musculoskeletal', 'thorax'),
  );
}
addNode(
  'u_k_r',
  place(ellipsoid([0.022, 0.045, 0.02]), v(-0.062, 1.035, -0.062), [0, 0, 0.15]),
  material('#8b3a3a', { roughness: 0.4 }),
  s('kidney-right', 'Right kidney', 'urinary', 'abdomen', { laterality: 'right' }),
);
addNode(
  'u_k_l',
  place(ellipsoid([0.022, 0.045, 0.02]), v(0.062, 1.055, -0.062), [0, 0, -0.15]),
  material('#8b3a3a', { roughness: 0.4 }),
  s('kidney-left', 'Left kidney', 'urinary', 'abdomen', { laterality: 'left' }),
);
addNode(
  'u_bl',
  place(ellipsoid([0.03, 0.026, 0.028]), v(0, 0.895, 0.035)),
  material('#d6a58c'),
  s('urinary-bladder', 'Urinary bladder', 'urinary', 'pelvis'),
);
addNode(
  'n_br',
  place(ellipsoid([0.068, 0.055, 0.08], 40), v(0, 1.665, -0.005)),
  material('#e7b9a8', { roughness: 0.8 }),
  s('brain', 'Brain', 'nervous', 'head-neck'),
);
addNode(
  'n_sc',
  tube([v(0, 1.6, -0.03), v(0, 1.45, -0.07), v(0, 1.2, -0.085), v(0, 1.0, -0.08)], 0.0055, 48),
  material('#e2c36a'),
  s('spinal-cord', 'Spinal cord', 'nervous', 'thorax'),
);

// Whole-organ component: one anatomy ID mapped to every liver mesh (SRS §3.2: one structure → many meshes).
// Hit-testing resolves to the most specific component (a lobe); selecting "Liver" acts on all of them.
{
  const liverNodes = ['z_hep_rl', 'z_hep_ll', 'z_hep_cl', 'z_hep_fl', 'z_hep_seg'];
  components.set('liver', {
    anatomy_id: 'liver',
    display_name: 'Liver',
    scene_node_ids: liverNodes,
    mesh_ids: liverNodes,
    laterality: 'midline',
    anatomical_system: 'digestive',
    region: 'abdomen',
    parent_anatomy_id: null,
    capabilities: {
      selectable: true,
      highlightable: true,
      hideable: true,
      isolatable: true,
      opacity_adjustable: true,
      layer_membership: [],
    },
    disabled_reasons: {},
    validation_status: 'passed',
  });
}

// --- visibility groups (isolation + layers) --------------------------------------
const byLayer = (name) =>
  [...components.values()]
    .filter((c) => c.capabilities.layer_membership.includes(name))
    .map((c) => c.anatomy_id);
const group = (name, component_ids, dependency_rules = {}) => ({
  name,
  component_ids,
  dependency_rules,
});
const visibility_groups = [
  group(
    'Liver and hepatobiliary',
    [
      'liver',
      ...byLayer('Liver surface'),
      ...byLayer('Couinaud segments'),
      ...byLayer('Hepatic arteries'),
      ...byLayer('Portal vein'),
      ...byLayer('Hepatic veins'),
      ...byLayer('Biliary tree'),
    ],
    { 'falciform-ligament': 'follows Liver surface visibility' },
  ),
  ...[
    'Liver surface',
    'Couinaud segments',
    'Hepatic arteries',
    'Portal vein',
    'Hepatic veins',
    'Biliary tree',
  ].map((n) => group(n, byLayer(n))),
  group('Heart and great vessels', ['heart', 'aorta', 'inferior-vena-cava']),
  group('Lungs and airway', ['lung-right', 'lung-left', 'trachea']),
  group('Stomach and oesophagus', ['stomach', 'oesophagus']),
  group('Pancreas and duodenum', ['pancreas', 'duodenum']),
  group('Intestines', ['small-intestine', 'large-intestine']),
  group('Kidneys and bladder', ['kidney-right', 'kidney-left', 'urinary-bladder']),
  group('Brain and spinal cord', ['brain', 'spinal-cord']),
  group('Diaphragm', ['diaphragm']),
].sort((a, b) => a.name.localeCompare(b.name));

// --- export --------------------------------------------------------------------
const box = new THREE.Box3().setFromObject(scene);
const glb = Buffer.from(
  await new Promise((ok, fail) => new GLTFExporter().parse(scene, ok, fail, { binary: true })),
);
const componentList = [...components.values()].sort((a, b) =>
  a.anatomy_id.localeCompare(b.anatomy_id),
);
const aggregate = Object.fromEntries(
  CAP_KEYS.map((k) => [k, componentList.some((c) => c.capabilities[k])]),
);

const manifest = {
  model_id: MODEL_ID,
  model_version: MODEL_VERSION,
  display_name: `Full-body model v${MODEL_VERSION}`,
  anatomical_scope: 'full_body',
  asset_uri: `/models/${MODEL_ID}-v${MODEL_VERSION}.glb`,
  published_format: 'glb',
  file_size: glb.byteLength,
  checksum: `sha256:${createHash('sha256').update(glb).digest('hex')}`,
  is_fused_mesh: false,
  units_and_scale: { unit: 'metre', scale: 1 },
  coordinate_system: {
    up: '+Y',
    forward: '+Z',
    orientation: 'anatomical position; anterior faces +Z; patient right is -X',
  },
  default_camera: { position: [0, 0.95, 3.15], target: [0, 0.88, 0], fov: 35, near: 0.01, far: 50 },
  components: componentList,
  capabilities: aggregate,
  visibility_groups,
  bounds: {
    min: box.min.toArray().map((n) => +n.toFixed(4)),
    max: box.max.toArray().map((n) => +n.toFixed(4)),
  },
  license_and_provenance: {
    source_name: 'PreOp Vision placeholder generator (scripts/build-placeholder-model.mjs)',
    source_url: '',
    source_version_or_commit: '',
    creator: 'PreOp Vision frontend',
    acquisition_date: '2026-11-24',
    license_identifier: 'internal-placeholder',
    license_url: '',
    attribution_text:
      'Stylised placeholder geometry — not anatomical reference data. Replace once D-02 is decided.',
    modification_summary: '',
    redistribution_notes: 'Internal development use only.',
  },
  review_status: {
    technical_review_status: 'placeholder',
    clinical_review_status: 'not_applicable',
    clinical_reviewer: null,
    clinical_review_date: null,
    manual_interaction_tested: true,
    publication_status: 'published',
  },
};

mkdirSync(resolve(root, 'public/models'), { recursive: true });
mkdirSync(resolve(root, 'src/mocks/data'), { recursive: true });
writeFileSync(resolve(root, `public/models/${MODEL_ID}-v${MODEL_VERSION}.glb`), glb);
writeFileSync(
  resolve(root, 'src/mocks/data/manifest.fullbody-ref.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
console.info(
  `Wrote ${MODEL_ID} v${MODEL_VERSION}: ${(glb.byteLength / 1024).toFixed(0)} KB, ${componentList.length} components, ${visibility_groups.length} groups`,
);

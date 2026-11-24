import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { buildCapabilityIndex } from './capabilities';
import { ModelAssetAdapter } from './ModelAssetAdapter';
import type { ModelManifest } from '@/api/schemas';

const caps = {
  selectable: true,
  highlightable: true,
  hideable: true,
  isolatable: true,
  opacityAdjustable: true,
  layerMembership: [],
};
const manifest: ModelManifest = {
  modelId: 'm',
  modelVersion: '1',
  displayName: 'Test',
  anatomicalScope: '',
  assetUri: '/m.glb',
  publishedFormat: 'glb',
  fileSize: 1,
  checksum: '',
  isFusedMesh: false,
  unitsAndScale: {},
  coordinateSystem: {},
  defaultCamera: { position: [0, 0, 3], target: [0, 0, 0] },
  components: [
    {
      anatomyId: 'liver',
      displayName: 'Liver',
      sceneNodeIds: ['n_liver_a', 'n_liver_b'],
      meshIds: [],
      laterality: 'midline',
      anatomicalSystem: 'digestive',
      region: '',
      parentAnatomyId: null,
      capabilities: caps,
      disabledReasons: {},
      validationStatus: 'passed',
    },
    {
      anatomyId: 'heart',
      displayName: 'Heart',
      sceneNodeIds: ['n_heart'],
      meshIds: [],
      laterality: 'midline',
      anatomicalSystem: 'cardiovascular',
      region: '',
      parentAnatomyId: null,
      capabilities: caps,
      disabledReasons: {},
      validationStatus: 'passed',
    },
  ],
  capabilities: {},
  visibilityGroups: [{ name: 'Liver', componentIds: ['liver'] }],
  bounds: {},
  licenseAndProvenance: {},
  reviewStatus: {},
};

function scene() {
  const root = new Group();
  const make = (name: string, opts: { transparent?: boolean; opacity?: number } = {}) => {
    const mesh = new Mesh(
      new BoxGeometry(),
      new MeshStandardMaterial({
        transparent: opts.transparent ?? false,
        opacity: opts.opacity ?? 1,
      }),
    );
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };
  return {
    root,
    liverA: make('n_liver_a'),
    liverB: make('n_liver_b'),
    heart: make('n_heart'),
    shell: make('ctx_shell', { transparent: true, opacity: 0.2 }),
    wall: make('ctx_wall'),
  };
}

describe('ModelAssetAdapter', () => {
  it('maps one anatomy ID to several meshes from the manifest only', () => {
    const s = scene();
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(manifest));
    expect(adapter.meshes('liver')).toEqual([s.liverA, s.liverB]);
    expect(adapter.resolve(s.liverB)).toBe('liver');
    expect(adapter.resolve(s.wall)).toBeNull();
  });

  it('clicks through translucent unmapped meshes but never assigns an ID to an opaque unmapped one (FR-024 / TC-09)', () => {
    const s = scene();
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(manifest));
    expect(adapter.pick([{ object: s.shell }, { object: s.heart }])).toEqual({
      kind: 'hit',
      anatomyId: 'heart',
    });
    expect(adapter.pick([{ object: s.wall }, { object: s.heart }])).toEqual({ kind: 'blocked' });
    expect(adapter.pick([])).toEqual({ kind: 'none' });
  });

  it('applies hide, isolation, opacity and highlight to every mapped mesh, without touching others', () => {
    const s = scene();
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(manifest));
    adapter.apply({
      selectedId: 'liver',
      emphasisIds: [],
      hiddenIds: ['heart'],
      visibleSet: null,
      opacity: { liver: 0.5 },
    });
    expect(s.heart.visible).toBe(false);
    expect(s.liverA.visible && s.liverB.visible).toBe(true);
    const mat = s.liverB.material as MeshStandardMaterial;
    expect(mat.opacity).toBe(0.5);
    expect(mat.transparent).toBe(true);
    expect(mat.emissiveIntensity).toBeGreaterThan(0);
    expect((s.heart.material as MeshStandardMaterial).opacity).toBe(1);

    adapter.apply({
      selectedId: null,
      emphasisIds: [],
      hiddenIds: [],
      visibleSet: ['heart'],
      opacity: {},
    });
    expect(s.liverA.visible).toBe(false);
    expect(s.heart.visible).toBe(true);
    expect(s.shell.visible).toBe(false); // context meshes hidden during isolation
    expect((s.liverB.material as MeshStandardMaterial).emissive.getHex()).toBe(0x000000); // highlight removed
  });

  it('resolves shared meshes to the most specific part, and acts on the whole organ when it is selected', () => {
    const withPart: ModelManifest = {
      ...manifest,
      components: [
        ...manifest.components,
        {
          ...manifest.components[0]!,
          anatomyId: 'liver-part',
          displayName: 'Part',
          sceneNodeIds: ['n_liver_b'],
        },
      ],
    };
    const s = scene();
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(withPart));
    expect(adapter.resolve(s.liverB)).toBe('liver-part');
    expect(adapter.resolve(s.liverA)).toBe('liver');
    adapter.apply({
      selectedId: 'liver',
      emphasisIds: [],
      hiddenIds: [],
      visibleSet: ['liver-part'],
      opacity: {},
    });
    expect(s.liverB.visible).toBe(true); // in the isolated set via its part ID
    expect(s.liverA.visible).toBe(false);
    expect((s.liverB.material as MeshStandardMaterial).emissive.getHex()).not.toBe(0); // highlighted as part of the selected organ
    adapter.apply({
      selectedId: null,
      emphasisIds: [],
      hiddenIds: ['liver'],
      visibleSet: null,
      opacity: {},
    });
    expect(s.liverA.visible || s.liverB.visible).toBe(false); // hiding the organ hides its parts
  });

  it('skips hidden meshes when picking', () => {
    const s = scene();
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(manifest));
    adapter.apply({
      selectedId: null,
      emphasisIds: [],
      hiddenIds: ['heart'],
      visibleSet: null,
      opacity: {},
    });
    expect(adapter.pick([{ object: s.heart }, { object: s.liverA }])).toEqual({
      kind: 'hit',
      anatomyId: 'liver',
    });
  });

  it('restores loader materials and disposes clones (R-08)', () => {
    const s = scene();
    const original = s.liverA.material;
    const adapter = new ModelAssetAdapter(s.root, buildCapabilityIndex(manifest));
    expect(s.liverA.material).not.toBe(original);
    adapter.dispose();
    expect(s.liverA.material).toBe(original);
  });
});

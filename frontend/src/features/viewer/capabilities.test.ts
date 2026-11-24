import { describe, expect, it } from 'vitest';
import { ModelManifestSchema } from '@/api/schemas';
import { camelizeKeys } from '@/api/case';
import manifestJson from '@/mocks/data/manifest.fullbody-ref.json';
import {
  buildCapabilityIndex,
  checkCapability,
  checkGroupCapability,
  clampOpacity,
  isolationGroupFor,
  resolveNode,
} from './capabilities';

const manifest = ModelManifestSchema.parse(camelizeKeys(manifestJson));
const index = buildCapabilityIndex(manifest);

describe('capability gating (05-capability-gating.md)', () => {
  it('maps at least 20 structures for AC-02', () => {
    expect(Object.keys(index.components).length).toBeGreaterThanOrEqual(20);
  });

  it('resolves a mesh only through the manifest and never guesses (FR-023, FR-024 / TC-09)', () => {
    expect(resolveNode(index, 'z_hep_rl')).toBe('liver-right-lobe');
    expect(resolveNode(index, 'cv_pv_r')).toBe('hepatic-portal-vein'); // one ID → many meshes
    expect(resolveNode(index, 'ctx_body_shell')).toBeNull(); // unmapped context mesh
    expect(resolveNode(index, 'liver')).toBeNull(); // an anatomy-looking name is not a mapping
  });

  it('disables every 3D action for text-only structures with a reason (TC-13)', () => {
    for (const op of ['select', 'hide', 'isolate', 'opacity'] as const) {
      expect(checkCapability(index, 'hepatic-plexus', op)).toEqual({
        allowed: false,
        reason: 'text-only',
      });
    }
  });

  it('uses the manifest-declared reason when a capability is not declared (FR-034)', () => {
    const check = checkCapability(index, 'falciform-ligament', 'hide');
    expect(check.allowed).toBe(false);
    expect(check).toMatchObject({ reason: 'not-declared' });
    expect((check as { message?: string }).message).toMatch(/hideable/);
    expect(checkCapability(index, 'falciform-ligament', 'select').allowed).toBe(true);
  });

  it('disables everything on a fused mesh (§7.3 hard limitation)', () => {
    const fused = { ...index, isFusedMesh: true };
    expect(checkCapability(fused, 'liver-right-lobe', 'select')).toEqual({
      allowed: false,
      reason: 'fused-mesh',
    });
  });

  it('isolates using the smallest declared visibility group (FR-030)', () => {
    expect(isolationGroupFor(index, 'hepatic-portal-vein')).toBe('Portal vein');
    expect(isolationGroupFor(index, 'heart')).toBe('Heart and great vessels');
    expect(isolationGroupFor(index, 'hepatic-plexus')).toBeNull();
  });

  it('allows hiding a layer that contains a follow-the-layer ligament', () => {
    expect(checkGroupCapability(index, 'Liver surface', 'hide').allowed).toBe(true);
    expect(checkGroupCapability(index, 'Not a group', 'hide').allowed).toBe(false);
  });

  it('clamps opacity to 10–100 % in 10 % steps (FR-033 / TC-12)', () => {
    expect(clampOpacity(0)).toBe(0.1);
    expect(clampOpacity(0.04)).toBe(0.1);
    expect(clampOpacity(0.56)).toBe(0.6);
    expect(clampOpacity(1.4)).toBe(1);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { ModelManifestSchema } from '@/api/schemas';
import { camelizeKeys } from '@/api/case';
import manifestJson from '@/mocks/data/manifest.open-anatomy-3d-male.json';
import { liverPresets } from '@/mocks/data/profiles';
import { buildCapabilityIndex } from '@/features/viewer/capabilities';
import { isComponentVisible, useAnatomyStore } from './anatomyStore';
import { useStudyStore } from './studyStore';

const manifest = ModelManifestSchema.parse(camelizeKeys(manifestJson));
const portalTriad = liverPresets.find((p) => p.id === 'liver-portal-triad')!;
const anterior = liverPresets.find((p) => p.id === 'liver-anterior')!;

beforeEach(() => {
  useAnatomyStore.setState({
    selectedId: 'liver',
    hiddenIds: [],
    isolatedGroup: null,
    visibleSet: null,
    opacity: {},
    camera: { position: [0, 1, 2.5], target: [0, 0.9, 0] },
    capabilities: buildCapabilityIndex(manifest),
  });
  useStudyStore.setState({ preStudySnapshot: null, appliedPresetId: null, tour: null });
});

describe('AnatomyStore', () => {
  it('hides only the target and restores on toggle (FR-029 / TC-11)', () => {
    const s = useAnatomyStore.getState();
    expect(s.toggleHidden('inferior-vena-cava')).toBe(true);
    const state = useAnatomyStore.getState();
    expect(isComponentVisible(state, 'inferior-vena-cava')).toBe(false);
    expect(isComponentVisible(state, 'liver')).toBe(true);
    useAnatomyStore.getState().toggleHidden('inferior-vena-cava');
    expect(isComponentVisible(useAnatomyStore.getState(), 'inferior-vena-cava')).toBe(true);
  });

  it('refuses to hide a text-only or non-hideable structure (FR-034)', () => {
    expect(useAnatomyStore.getState().toggleHidden('hepatic-plexus')).toBe(false);
    // A component whose manifest does not declare `hideable` cannot be hidden on its own.
    const locked = {
      ...manifest,
      components: manifest.components.map((c) =>
        c.anatomyId === 'liver' ? { ...c, capabilities: { ...c.capabilities, hideable: false } } : c,
      ),
    };
    useAnatomyStore.setState({ capabilities: buildCapabilityIndex(locked) });
    expect(useAnatomyStore.getState().toggleHidden('liver')).toBe(false);
    expect(useAnatomyStore.getState().hiddenIds).toEqual([]);
  });

  it('isolation keeps prior hidden state and exiting restores it (FR-031)', () => {
    const s = useAnatomyStore.getState();
    s.toggleHidden('gallbladder');
    s.setSelected('inferior-vena-cava', 'tree');
    expect(useAnatomyStore.getState().isolateSelected()).toBe(true);
    expect(isComponentVisible(useAnatomyStore.getState(), 'heart')).toBe(false);
    useAnatomyStore.getState().exitIsolation();
    const after = useAnatomyStore.getState();
    expect(isComponentVisible(after, 'heart')).toBe(true);
    expect(isComponentVisible(after, 'gallbladder')).toBe(false);
  });

  it('Restore Full Body clears isolation, hiding and opacity (FR-025 / AC-14)', () => {
    const s = useAnatomyStore.getState();
    s.toggleHidden('gallbladder');
    s.setOpacity(['liver'], 0.3);
    s.isolate('Hepatobiliary');
    useAnatomyStore.getState().restoreFullBody();
    const after = useAnatomyStore.getState();
    expect(after).toMatchObject({
      hiddenIds: [],
      isolatedGroup: null,
      visibleSet: null,
      opacity: {},
    });
  });

  it('changes opacity only for the given component (FR-032)', () => {
    useAnatomyStore.getState().setOpacity(['liver'], 0.45);
    expect(useAnatomyStore.getState().opacity).toEqual({ liver: 0.5 });
    useAnatomyStore.getState().setOpacity(['liver'], 1);
    expect(useAnatomyStore.getState().opacity).toEqual({});
  });
});

describe('StudyStore presets and tours (FR-040–042)', () => {
  it('applies a preset in one action and reverts exactly in one action (TC-16)', () => {
    const before = useAnatomyStore.getState().snapshot();
    useStudyStore.getState().applyPreset(portalTriad);
    const applied = useAnatomyStore.getState();
    expect(applied.selectedId).toBe('gallbladder');
    expect(applied.isolatedGroup).toBe('Upper abdominal organs');
    expect(isComponentVisible(applied, 'heart')).toBe(false);
    expect(applied.opacity.liver).toBe(0.4); // 0.35 authored, clamped to a 10 % step (FR-033)

    useStudyStore.getState().revertPreset();
    const restored = useAnatomyStore.getState().snapshot();
    expect(restored).toEqual({ ...before, camera: before.camera });
  });

  it('keeps the first snapshot when presets are chained', () => {
    const before = useAnatomyStore.getState().snapshot();
    useStudyStore.getState().applyPreset(anterior);
    useStudyStore.getState().applyPreset(portalTriad);
    useStudyStore.getState().revertPreset();
    expect(useAnatomyStore.getState().selectedId).toBe(before.selectedId);
    expect(useAnatomyStore.getState().visibleSet).toBeNull();
  });

  it('exiting a tour mid-way restores selection and visibility (TC-17)', () => {
    useAnatomyStore.getState().toggleHidden('gallbladder');
    const before = useAnatomyStore.getState().snapshot();
    useStudyStore.getState().startTour('tour-liver', 8);
    useStudyStore.getState().goToStep(3);
    useAnatomyStore.getState().applyPreset(portalTriad);
    expect(useStudyStore.getState().tour?.stepIndex).toBe(3);
    useStudyStore.getState().exitTour();
    expect(useAnatomyStore.getState().snapshot()).toEqual(before);
    expect(useStudyStore.getState().tour).toBeNull();
  });

  it('clamps tour steps to the authored range', () => {
    useStudyStore.getState().startTour('tour-liver', 8);
    useStudyStore.getState().goToStep(20);
    expect(useStudyStore.getState().tour?.stepIndex).toBe(7);
    useStudyStore.getState().goToStep(-3);
    expect(useStudyStore.getState().tour?.stepIndex).toBe(0);
  });
});

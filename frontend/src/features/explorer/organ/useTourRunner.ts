import { useEffect } from 'react';
import type { GuidedTour, ViewPreset } from '@/api/schemas';
import { isMapped } from '@/features/viewer/capabilities';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useStudyStore } from '@/stores/studyStore';

/**
 * GuidedTourRunner state machine (06-state-machines.md 6b): each step sets text,
 * target IDs and camera. Targets that aren't mapped in the loaded model keep their
 * text and are reported as not separately modelled (StepDisabled3D); the step's
 * authored preset still frames the region so the learner keeps anatomical context.
 * With an incompatible model version nothing is applied (FR-047). Never scored.
 */
export function useTourRunner(
  tour: GuidedTour | undefined,
  extraPresets: ViewPreset[],
  compatible: boolean,
) {
  const run = useStudyStore((s) => s.tour);
  const stepIndex = run && tour && run.tourId === tour.id ? run.stepIndex : null;
  const step = stepIndex !== null ? tour?.steps[stepIndex] : undefined;
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const mappedTargets = step ? step.targetIds.filter((id) => isMapped(capabilities, id)) : [];
  const disabled3d = Boolean(step) && (!compatible || mappedTargets.length === 0);

  useEffect(() => {
    if (!step || !tour || !compatible) return;
    const store = useAnatomyStore.getState();
    const preset = [...tour.presets, ...extraPresets].find((p) => p.id === step.viewPresetId);
    if (preset) store.applyPreset(preset);
    else if (mappedTargets.length) store.sendCamera({ kind: 'frame', ids: mappedTargets });
    // Only manifest-mapped targets are highlighted or selected (FR-023/024).
    store.setEmphasis(mappedTargets);
    if (mappedTargets.length) store.setSelected(mappedTargets[0] ?? null, 'tour');
    // mappedTargets is derived from step; re-run only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, tour, compatible]);

  return { step, stepIndex, disabled3d, running: stepIndex !== null };
}

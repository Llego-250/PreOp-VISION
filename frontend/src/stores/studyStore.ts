/**
 * StudyStore — open profile, active section, applied preset, tour step and the
 * pre-study viewer snapshot (SRS §9.3, FR-040–042, 06-state-machines.md 6b).
 * Reviewed sections live in the server cache (TanStack Query), not here.
 */
import { create } from 'zustand';
import type { ViewPreset } from '@/api/schemas';
import { useAnatomyStore, type ViewerSnapshot } from './anatomyStore';

export type TourStatus = 'idle' | 'running';

interface StudyState {
  profileId: string | null;
  profileVersion: number | null;
  activeSectionId: string | null;
  appliedPresetId: string | null;
  preStudySnapshot: ViewerSnapshot | null;
  tour: { tourId: string; stepIndex: number; stepCount: number } | null;

  openProfile: (profileId: string, version: number) => void;
  setActiveSection: (sectionId: string | null) => void;
  applyPreset: (preset: ViewPreset) => void;
  revertPreset: () => void;
  startTour: (tourId: string, stepCount: number) => void;
  goToStep: (index: number) => void;
  exitTour: () => void;
}

function takeSnapshotOnce(current: ViewerSnapshot | null): ViewerSnapshot {
  // Keep the FIRST snapshot: chaining presets or a tour must still restore the original view.
  return current ?? useAnatomyStore.getState().snapshot();
}

export const useStudyStore = create<StudyState>()((set, get) => ({
  profileId: null,
  profileVersion: null,
  activeSectionId: null,
  appliedPresetId: null,
  preStudySnapshot: null,
  tour: null,

  openProfile: (profileId, version) => {
    if (get().profileId === profileId && get().profileVersion === version) return;
    set({ profileId, profileVersion: version, activeSectionId: null });
  },

  setActiveSection: (activeSectionId) => set({ activeSectionId }),

  applyPreset: (preset) => {
    const snapshot = takeSnapshotOnce(get().preStudySnapshot);
    useAnatomyStore.getState().applyPreset(preset);
    set({ preStudySnapshot: snapshot, appliedPresetId: preset.id });
  },

  revertPreset: () => {
    const { preStudySnapshot, tour } = get();
    if (!preStudySnapshot || tour) return;
    useAnatomyStore.getState().restore(preStudySnapshot);
    set({ preStudySnapshot: null, appliedPresetId: null });
  },

  startTour: (tourId, stepCount) => {
    const snapshot = takeSnapshotOnce(get().preStudySnapshot);
    set({
      preStudySnapshot: snapshot,
      tour: { tourId, stepIndex: 0, stepCount },
      appliedPresetId: null,
    });
  },

  goToStep: (index) => {
    const { tour } = get();
    if (!tour) return;
    set({ tour: { ...tour, stepIndex: Math.min(Math.max(index, 0), tour.stepCount - 1) } });
  },

  // FR-042 / AC-09: exit (from any step, including a disabled-3D step) restores the snapshot exactly.
  exitTour: () => {
    const { preStudySnapshot } = get();
    if (preStudySnapshot) useAnatomyStore.getState().restore(preStudySnapshot);
    set({ tour: null, preStudySnapshot: null, appliedPresetId: null });
  },
}));

/**
 * AnatomyStore — viewer and selection state (SRS §9.3, 04-frontend-state.md).
 *
 * - `selectedId` is the single source of truth for every panel, the viewer,
 *   the study guide and the status notch. All selection goes through `setSelected`.
 * - Only serialisable data lives here. Three.js objects stay in ModelAssetAdapter.
 * - Camera changes flow one way: UI → `cameraCommand` → viewer; the viewer
 *   commits the resting pose back with `commitCamera` (not every frame).
 */
import { create } from 'zustand';
import type { CameraConfig, ViewPreset } from '@/api/schemas';
import {
  checkCapability,
  checkGroupCapability,
  clampOpacity,
  isolationGroupFor,
  type CapabilityIndex,
} from '@/features/viewer/capabilities';

export type LoadState =
  'idle' | 'unsupported' | 'fetching-manifest' | 'loading' | 'ready' | 'error';
export type SelectionSource =
  'tree' | 'search' | 'viewer' | 'panel' | 'guide' | 'tour' | 'preset' | 'url' | 'system';
export type ViewLabel = 'anterior' | 'posterior' | 'left' | 'right' | 'superior' | 'inferior';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export type CameraCommand =
  | { seq: number; kind: 'reset' }
  | { seq: number; kind: 'pose'; pose: CameraPose; animate: boolean }
  | { seq: number; kind: 'zoom'; direction: 1 | -1 }
  | { seq: number; kind: 'frame'; ids: string[] };

export interface ViewerSnapshot {
  selectedId: string | null;
  camera: CameraPose | null;
  hiddenIds: string[];
  isolatedGroup: string | null;
  visibleSet: string[] | null;
  opacity: Record<string, number>;
}

interface AnatomyState {
  selectedId: string | null;
  selectionSource: SelectionSource | null;
  selectedAt: number;

  model: { modelId: string; modelVersion: string; displayName: string } | null;
  capabilities: CapabilityIndex | null;
  loadState: LoadState;
  loadProgress: number | null;

  hiddenIds: string[];
  isolatedGroup: string | null;
  /** When set, only these components are visible (isolation or preset). */
  visibleSet: string[] | null;
  opacity: Record<string, number>;

  camera: CameraPose | null;
  defaultCamera: CameraConfig | null;
  cameraCommand: CameraCommand | null;
  viewLabel: ViewLabel;
  interactionMode: 'orbit' | 'pan';
  /** Extra highlighted IDs (e.g. every target of a tour step); cleared on restore. */
  emphasisIds: string[];

  setSelected: (id: string | null, source: SelectionSource) => void;
  setModel: (
    model: AnatomyState['model'],
    capabilities: CapabilityIndex | null,
    defaultCamera: CameraConfig | null,
  ) => void;
  setLoadState: (state: LoadState, progress?: number | null) => void;

  toggleHidden: (id: string) => boolean;
  setGroupHidden: (groupName: string, hidden: boolean) => boolean;
  isolate: (groupName: string) => boolean;
  isolateSelected: () => boolean;
  exitIsolation: () => void;
  restoreFullBody: () => void;
  setOpacity: (ids: string[], value: number) => void;

  commitCamera: (pose: CameraPose, label: ViewLabel) => void;
  sendCamera: (command: DistributiveOmit<CameraCommand, 'seq'>) => void;
  setInteractionMode: (mode: 'orbit' | 'pan') => void;
  setEmphasis: (ids: string[]) => void;

  snapshot: () => ViewerSnapshot;
  restore: (snapshot: ViewerSnapshot) => void;
  applyPreset: (preset: ViewPreset, options?: { animate?: boolean }) => void;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

let seq = 0;

export const useAnatomyStore = create<AnatomyState>()((set, get) => ({
  selectedId: null,
  selectionSource: null,
  selectedAt: 0,
  model: null,
  capabilities: null,
  loadState: 'idle',
  loadProgress: null,
  hiddenIds: [],
  isolatedGroup: null,
  visibleSet: null,
  opacity: {},
  camera: null,
  defaultCamera: null,
  cameraCommand: null,
  viewLabel: 'anterior',
  interactionMode: 'orbit',
  emphasisIds: [],

  setSelected: (id, source) => {
    if (get().selectedId === id) return;
    set({ selectedId: id, selectionSource: source, selectedAt: performance.now() });
  },

  setModel: (model, capabilities, defaultCamera) => set({ model, capabilities, defaultCamera }),
  setLoadState: (loadState, progress = null) => set({ loadState, loadProgress: progress }),

  toggleHidden: (id) => {
    if (!checkCapability(get().capabilities, id, 'hide').allowed) return false;
    set((s) => ({
      hiddenIds: s.hiddenIds.includes(id)
        ? s.hiddenIds.filter((x) => x !== id)
        : [...s.hiddenIds, id],
    }));
    return true;
  },

  setGroupHidden: (groupName, hidden) => {
    const { capabilities } = get();
    if (!checkGroupCapability(capabilities, groupName, 'hide').allowed) return false;
    const ids = capabilities?.groups[groupName] ?? [];
    set((s) => ({
      hiddenIds: hidden
        ? [...new Set([...s.hiddenIds, ...ids])]
        : s.hiddenIds.filter((x) => !ids.includes(x)),
    }));
    return true;
  },

  isolate: (groupName) => {
    const ids = get().capabilities?.groups[groupName];
    if (!ids || ids.length === 0) return false;
    set({ isolatedGroup: groupName, visibleSet: [...ids] });
    return true;
  },

  isolateSelected: () => {
    const { selectedId, capabilities } = get();
    if (!checkCapability(capabilities, selectedId, 'isolate').allowed || !selectedId) return false;
    const group = isolationGroupFor(capabilities, selectedId);
    return group ? get().isolate(group) : false;
  },

  // FR-031: leaving isolation restores the previous visibility (hidden set untouched).
  exitIsolation: () => set({ isolatedGroup: null, visibleSet: null }),

  // FR-025 / AC-14: clears isolation and restores default component visibility and opacity.
  restoreFullBody: () => set({ isolatedGroup: null, visibleSet: null, hiddenIds: [], opacity: {} }),

  setOpacity: (ids, value) => {
    const { capabilities } = get();
    const allowed = ids.filter((id) => checkCapability(capabilities, id, 'opacity').allowed);
    if (allowed.length === 0) return;
    const v = clampOpacity(value);
    set((s) => {
      const next = { ...s.opacity };
      for (const id of allowed) {
        if (v >= 1) delete next[id];
        else next[id] = v;
      }
      return { opacity: next };
    });
  },

  commitCamera: (pose, label) => set({ camera: pose, viewLabel: label }),
  sendCamera: (command) => set({ cameraCommand: { ...command, seq: (seq += 1) } as CameraCommand }),
  setInteractionMode: (interactionMode) => set({ interactionMode }),
  setEmphasis: (emphasisIds) => set({ emphasisIds }),

  snapshot: () => {
    const s = get();
    return {
      selectedId: s.selectedId,
      camera: s.camera,
      hiddenIds: [...s.hiddenIds],
      isolatedGroup: s.isolatedGroup,
      visibleSet: s.visibleSet ? [...s.visibleSet] : null,
      opacity: { ...s.opacity },
    };
  },

  restore: (snap) => {
    set({
      selectedId: snap.selectedId,
      selectionSource: 'system',
      selectedAt: performance.now(),
      hiddenIds: [...snap.hiddenIds],
      isolatedGroup: snap.isolatedGroup,
      visibleSet: snap.visibleSet ? [...snap.visibleSet] : null,
      opacity: { ...snap.opacity },
      emphasisIds: [],
    });
    if (snap.camera) get().sendCamera({ kind: 'pose', pose: snap.camera, animate: true });
    else get().sendCamera({ kind: 'reset' });
  },

  applyPreset: (preset, options = {}) => {
    const { capabilities } = get();
    const groupIds = preset.isolatedGroup
      ? (capabilities?.groups[preset.isolatedGroup] ?? null)
      : null;
    let visibleSet: string[] | null = groupIds ? [...groupIds] : null;
    if (preset.visibleIds)
      visibleSet = visibleSet
        ? visibleSet.filter((id) => preset.visibleIds?.includes(id))
        : [...preset.visibleIds];
    const opacity: Record<string, number> = {};
    for (const entry of preset.opacity) {
      if (checkCapability(capabilities, entry.anatomyId, 'opacity').allowed)
        opacity[entry.anatomyId] = clampOpacity(entry.opacity);
    }
    set({
      isolatedGroup: preset.isolatedGroup,
      visibleSet,
      hiddenIds: [],
      opacity,
      ...(preset.selectedId
        ? {
            selectedId: preset.selectedId,
            selectionSource: 'preset' as const,
            selectedAt: performance.now(),
          }
        : {}),
    });
    get().sendCamera({
      kind: 'pose',
      pose: { position: preset.camera.position, target: preset.camera.target },
      animate: options.animate ?? true,
    });
  },
}));

/** Pure visibility rule shared by the adapter and the UI. */
export function isComponentVisible(
  state: Pick<AnatomyState, 'hiddenIds' | 'visibleSet'>,
  anatomyId: string,
): boolean {
  if (state.hiddenIds.includes(anatomyId)) return false;
  return !state.visibleSet || state.visibleSet.includes(anatomyId);
}

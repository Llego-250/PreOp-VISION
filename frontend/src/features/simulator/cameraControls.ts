export type CameraViewPreset = 'wound' | 'room' | 'top' | 'sideLeft' | 'sideRight';
export type CameraControlMode = 'operate' | 'fix' | 'move' | 'rotate';
export type CameraStepAction =
  | 'rotateLeft'
  | 'rotateRight'
  | 'tiltUp'
  | 'tiltDown'
  | 'zoomIn'
  | 'zoomOut';

export type CameraCommand =
  | { id: number; kind: 'preset'; preset: CameraViewPreset }
  | { id: number; kind: 'step'; action: CameraStepAction };

export const CAMERA_MODE_META: Record<
  CameraControlMode,
  {
    label: string;
    shortBadge: string;
    caption: string;
    pillText: string;
    hint: string;
    description: string;
  }
> = {
  fix: {
    label: 'Fix',
    shortBadge: 'Fixed',
    caption: 'Stable',
    pillText: 'Camera: Fixed (Stable)',
    hint: 'Camera fixed (stable) · Drag on tissue to operate · Use Controls for side angles · Keys 1–8 switch tools',
    description: 'Lock camera steady (stable view) so accidental drags never shift the field',
  },
  move: {
    label: 'Move',
    shortBadge: 'Move',
    caption: 'Pan',
    pillText: 'Camera: Move (Pan)',
    hint: 'Move (pan) mode · Left-drag to move view · Right-drag to rotate · Switch to Operate or Fix to use tools',
    description: 'Left-drag to move (pan) across the surgical field without cutting tissue',
  },
  rotate: {
    label: 'Rotate',
    shortBadge: 'Rotate',
    caption: 'Orbit',
    pillText: 'Camera: Rotate',
    hint: 'Rotate mode · Left-drag to orbit view · Right-drag to pan · Switch to Operate or Fix to use tools',
    description: 'Left-drag to rotate (orbit) around the surgical field without cutting tissue',
  },
  operate: {
    label: 'Operate',
    shortBadge: 'Operate',
    caption: 'Surgical',
    pillText: 'Camera: Operate',
    hint: 'Drag on tissue to operate · Right-drag or scroll to inspect OR · Keys 1–8 switch tools',
    description: 'Left-drag operates with the active surgical instrument; right-drag inspects OR',
  },
};

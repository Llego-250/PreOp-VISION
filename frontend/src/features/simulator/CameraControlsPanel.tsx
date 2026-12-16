import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  Lock,
  Move,
  RefreshCw,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import clsx from 'clsx';
import {
  CAMERA_MODE_META,
  type CameraControlMode,
  type CameraStepAction,
  type CameraViewPreset,
} from './cameraControls';
import styles from './Simulator.module.css';

const MODE_OPTIONS: Array<{
  id: CameraControlMode;
  icon: typeof Lock;
}> = [
  { id: 'fix', icon: Lock },
  { id: 'move', icon: Move },
  { id: 'rotate', icon: RotateCw },
  { id: 'operate', icon: Crosshair },
];

const SIDE_ANGLE_PRESETS: Array<{
  id: Exclude<CameraViewPreset, 'room'>;
  label: string;
  title: string;
}> = [
  { id: 'sideLeft', label: 'Left Side', title: 'View surgical field from the left side' },
  { id: 'wound', label: 'Front', title: 'Standard front close-up McBurney view' },
  { id: 'top', label: 'Top', title: 'Overhead top-down surgical view' },
  { id: 'sideRight', label: 'Right Side', title: 'View surgical field from the right side' },
];

interface CameraControlsPanelProps {
  cameraMode: CameraControlMode;
  activePreset: CameraViewPreset | null;
  onModeChange: (mode: CameraControlMode) => void;
  onStepAction: (action: CameraStepAction) => void;
  onPresetSelect: (preset: CameraViewPreset) => void;
  onResetView: () => void;
  onClose: () => void;
}

/**
 * Floating camera & view control popover docked inside the 3D surgical stage.
 * Houses interaction modes (Fix/Stable, Move/Pan, Rotate/Orbit, Operate),
 * incremental side rotation buttons, quick side-angle views, and zoom/reset.
 */
export function CameraControlsPanel({
  cameraMode,
  activePreset,
  onModeChange,
  onStepAction,
  onPresetSelect,
  onResetView,
  onClose,
}: CameraControlsPanelProps) {
  return (
    <div
      id="sim-camera-controls"
      className={styles.controlsPanel}
      role="region"
      aria-label="Camera and view controls"
    >
      <div className={styles.controlsPanelHeader}>
        <span className={styles.controlsPanelTitle}>Camera Controls</span>
        <button
          type="button"
          className={styles.controlsCloseBtn}
          aria-label="Close camera controls"
          onClick={onClose}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      {/* Camera / Interaction Mode */}
      <div className={styles.controlsSection}>
        <span className={styles.controlsSectionLabel} id="sim-camera-mode-label">
          Mode
        </span>
        <div
          className={styles.controlsModeGrid}
          role="group"
          aria-labelledby="sim-camera-mode-label"
        >
          {MODE_OPTIONS.map(({ id, icon: Icon }) => {
            const meta = CAMERA_MODE_META[id];
            const active = cameraMode === id;
            return (
              <button
                key={id}
                type="button"
                className={clsx(styles.controlsModeBtn, active && styles.controlsActionBtnActive)}
                aria-pressed={active}
                title={meta.description}
                onClick={() => onModeChange(id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span className={styles.controlsModeText}>
                  <span className={styles.controlsModePrimary}>{meta.label}</span>
                  <span className={styles.controlsModeCaption}>{meta.caption}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Side Rotation & Tilt Steps */}
      <div className={styles.controlsSection}>
        <span className={styles.controlsSectionLabel} id="sim-side-rotation-label">
          Side Rotation
        </span>
        <div
          className={styles.controlsStepGrid}
          role="group"
          aria-labelledby="sim-side-rotation-label"
        >
          <button
            type="button"
            className={styles.controlsActionBtn}
            aria-label="Rotate left"
            title="Rotate camera 30° left"
            onClick={() => onStepAction('rotateLeft')}
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Left</span>
          </button>
          <button
            type="button"
            className={styles.controlsActionBtn}
            aria-label="Rotate right"
            title="Rotate camera 30° right"
            onClick={() => onStepAction('rotateRight')}
          >
            <RotateCw size={13} aria-hidden="true" />
            <span>Right</span>
          </button>
          <button
            type="button"
            className={styles.controlsActionBtn}
            aria-label="Tilt up"
            title="Tilt camera upward toward overhead view"
            onClick={() => onStepAction('tiltUp')}
          >
            <ArrowUp size={13} aria-hidden="true" />
            <span>Tilt Up</span>
          </button>
          <button
            type="button"
            className={styles.controlsActionBtn}
            aria-label="Tilt down"
            title="Tilt camera downward toward side profile"
            onClick={() => onStepAction('tiltDown')}
          >
            <ArrowDown size={13} aria-hidden="true" />
            <span>Tilt Down</span>
          </button>
        </div>

        <div className={styles.controlsPresetRow} role="group" aria-label="Side view angles">
          {SIDE_ANGLE_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={clsx(styles.controlsPresetBtn, active && styles.controlsActionBtnActive)}
                aria-pressed={active}
                title={preset.title}
                onClick={() => onPresetSelect(preset.id)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Zoom & Reset */}
      <div className={styles.controlsSection}>
        <span className={styles.controlsSectionLabel} id="sim-zoom-reset-label">
          Zoom &amp; Reset
        </span>
        <div
          className={styles.controlsUtilityRow}
          role="group"
          aria-labelledby="sim-zoom-reset-label"
        >
          <button
            type="button"
            className={styles.controlsActionBtn}
            title="Zoom closer to surgical field"
            onClick={() => onStepAction('zoomIn')}
          >
            <ZoomIn size={13} aria-hidden="true" />
            <span>Zoom In</span>
          </button>
          <button
            type="button"
            className={styles.controlsActionBtn}
            title="Zoom away from surgical field"
            onClick={() => onStepAction('zoomOut')}
          >
            <ZoomOut size={13} aria-hidden="true" />
            <span>Zoom Out</span>
          </button>
          <button
            type="button"
            className={styles.controlsActionBtn}
            title="Reset camera to default McBurney wound view"
            onClick={onResetView}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import { MathUtils, Vector3 } from 'three';
import type { CameraConfig } from '@/api/schemas';
import { useAnatomyStore, type ViewLabel } from '@/stores/anatomyStore';
import type { ModelAssetAdapter } from './ModelAssetAdapter';

const { ACTION } = CameraControlsImpl;

/** Name the current view from the camera's spherical angles (orbit indicator in the notch). */
export function viewLabelFor(azimuth: number, polar: number): ViewLabel {
  const polarDeg = MathUtils.radToDeg(polar);
  if (polarDeg < 30) return 'superior';
  if (polarDeg > 150) return 'inferior';
  const az = MathUtils.euclideanModulo(MathUtils.radToDeg(azimuth) + 180, 360) - 180; // -180..180
  if (Math.abs(az) <= 45) return 'anterior';
  if (Math.abs(az) >= 135) return 'posterior';
  // +X is the patient's left (anatomical position facing +Z).
  return az > 0 ? 'left' : 'right';
}

/**
 * Camera controller. Consumes `cameraCommand` from the store and commits the
 * resting pose back (never per frame). Orbit: drag · Pan: Shift + drag or pan mode · Zoom: wheel/pinch/buttons.
 */
export function CameraRig({
  defaultCamera,
  reduceMotion,
  getAdapter,
}: {
  defaultCamera: CameraConfig;
  reduceMotion: boolean;
  getAdapter: () => ModelAssetAdapter | null;
}) {
  const ref = useRef<CameraControlsImpl>(null);
  const mode = useAnatomyStore((s) => s.interactionMode);

  // Initial pose: restore the committed camera (selection and camera survive remounts — FR-026) or the manifest default.
  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    const committed = useAnatomyStore.getState().camera;
    const pose = committed ?? { position: defaultCamera.position, target: defaultCamera.target };
    void controls.setLookAt(...pose.position, ...pose.target, false);
  }, [defaultCamera]);

  // Pan mode toggle + Shift modifier (FR-019).
  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    const setLeft = (pan: boolean) => {
      controls.mouseButtons.left = pan ? ACTION.TRUCK : ACTION.ROTATE;
      controls.touches.one = pan ? ACTION.TOUCH_TRUCK : ACTION.TOUCH_ROTATE;
    };
    setLeft(mode === 'pan');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Shift') setLeft(event.type === 'keydown' || mode === 'pan');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [mode]);

  // Commit the resting pose.
  useEffect(() => {
    const controls = ref.current;
    if (!controls) return;
    const commit = () => {
      const p = controls.getPosition(new Vector3());
      const t = controls.getTarget(new Vector3());
      useAnatomyStore
        .getState()
        .commitCamera(
          { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] },
          viewLabelFor(controls.azimuthAngle, controls.polarAngle),
        );
    };
    controls.addEventListener('rest', commit);
    controls.addEventListener('controlend', commit);
    return () => {
      controls.removeEventListener('rest', commit);
      controls.removeEventListener('controlend', commit);
    };
  }, []);

  // Execute camera commands.
  useEffect(() => {
    const animate = !reduceMotion;
    return useAnatomyStore.subscribe((state, prev) => {
      const command = state.cameraCommand;
      const controls = ref.current;
      if (!command || command === prev.cameraCommand || !controls) return;
      switch (command.kind) {
        case 'reset':
          void controls.setLookAt(...defaultCamera.position, ...defaultCamera.target, animate);
          break;
        case 'pose':
          void controls.setLookAt(
            ...command.pose.position,
            ...command.pose.target,
            animate && command.animate,
          );
          break;
        case 'zoom':
          void controls.dolly(command.direction * controls.distance * 0.25, animate);
          break;
        case 'frame': {
          const box = getAdapter()?.box(command.ids);
          if (box)
            void controls.fitToBox(box, animate, {
              paddingTop: 0.05,
              paddingBottom: 0.05,
              paddingLeft: 0.05,
              paddingRight: 0.05,
            });
          break;
        }
      }
    });
  }, [defaultCamera, reduceMotion, getAdapter]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={0.12}
      maxDistance={7}
      smoothTime={reduceMotion ? 0.001 : 0.25}
      dollyToCursor
    />
  );
}

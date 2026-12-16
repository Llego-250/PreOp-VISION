import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { SimulatorSceneAdapter } from './SimulatorSceneAdapter';

/**
 * Lets the Playwright tests aim the real mouse at anatomy and see where the instrument is
 * (e2e/simulator.spec.ts). Development builds only: production builds drop it.
 */
export interface SimulatorTestHooks {
  /** Page coordinates (px) of a point in the surgical field. */
  toScreen(point: readonly [number, number, number]): { x: number; y: number };
  /** Where the instrument tip currently is, in the surgical field. */
  toolPosition(): [number, number, number];
}

declare global {
  interface Window {
    __pvSimulatorTest?: SimulatorTestHooks;
  }
}

export function useSimulatorTestHooks(adapter: SimulatorSceneAdapter | null): void {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);

  useEffect(() => {
    if (!import.meta.env.DEV || !adapter) return;
    const v = new Vector3();
    window.__pvSimulatorTest = {
      toScreen([x, y, z]) {
        v.set(x, y, z).project(camera);
        const r = canvas.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
      toolPosition() {
        const p = adapter.toolPosition;
        return [p.x, p.y, p.z];
      },
    };
    return () => {
      delete window.__pvSimulatorTest;
    };
  }, [adapter, camera, canvas]);
}

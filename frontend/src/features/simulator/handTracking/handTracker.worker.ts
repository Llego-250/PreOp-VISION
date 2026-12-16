/**
 * Web Worker that runs MediaPipe Hand Landmarker off the main thread (SRS v2.1 SIM-004),
 * so hand inference never blocks the Three.js render loop. All logic lives in
 * workerCore.ts; this file only connects it to the worker scope and the real model.
 */
import { FilesetResolver, HandLandmarker, type WasmFileset } from '@mediapipe/tasks-vision';
import type { FromWorker, ToWorker } from './protocol';
import { createHandTrackerWorkerCore } from './workerCore';

interface WorkerScope {
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  postMessage(message: FromWorker): void;
  ModuleFactory?: unknown;
}
const scope = self as unknown as WorkerScope;

let fileset: WasmFileset | null = null;
let moduleFactory: unknown;

/**
 * A module worker cannot use importScripts, so MediaPipe loads its ES-module wasm build
 * with import(). MediaPipe clears self.ModuleFactory after each model it creates, and an
 * already-imported module does not run again, so keep the factory and put it back before
 * every attempt; otherwise the GPU-to-CPU fallback would fail with "ModuleFactory not set".
 */
async function loadFileset(wasmBasePath: string): Promise<WasmFileset> {
  fileset ??= await FilesetResolver.forVisionTasks(wasmBasePath, true);
  if (moduleFactory === undefined) {
    const loader = (await import(/* @vite-ignore */ fileset.wasmLoaderPath)) as {
      default: unknown;
    };
    moduleFactory = loader.default;
  }
  scope.ModuleFactory = moduleFactory;
  return fileset;
}

const core = createHandTrackerWorkerCore({
  async createLandmarker(init, delegate) {
    const landmarker = await HandLandmarker.createFromOptions(
      await loadFileset(init.wasmBasePath),
      {
        baseOptions: { modelAssetPath: init.modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      },
    );
    return {
      detectForVideo: (frame, timestampMs) =>
        landmarker.detectForVideo(frame as ImageBitmap, timestampMs),
      close: () => landmarker.close(),
    };
  },
  post: (message) => scope.postMessage(message),
  now: () => performance.now(),
});

// Handle messages strictly in order: a frame must not overtake the async init.
let queue: Promise<void> = Promise.resolve();
scope.onmessage = (event) => {
  queue = queue.then(() => core.handle(event.data));
};

/**
 * The hand-tracking worker's logic, kept free of `self` and of MediaPipe itself so it can
 * be unit-tested. handTracker.worker.ts connects it to the real worker scope and model.
 */
import {
  toHandResultMessage,
  type CloseableFrame,
  type Delegate,
  type FromWorker,
  type HandLandmarkerResultLike,
  type InitMessage,
  type ToWorker,
} from './protocol';

export interface HandLandmarkerLike {
  detectForVideo(frame: CloseableFrame, timestampMs: number): HandLandmarkerResultLike;
  close(): void;
}

export interface WorkerCoreDeps {
  createLandmarker(init: InitMessage, delegate: Delegate): Promise<HandLandmarkerLike>;
  post(message: FromWorker): void;
  now(): number;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function createHandTrackerWorkerCore(deps: WorkerCoreDeps) {
  let landmarker: HandLandmarkerLike | null = null;
  let lastTimestampMs = Number.NEGATIVE_INFINITY;

  async function init(msg: InitMessage): Promise<void> {
    const order: Delegate[] = msg.preferredDelegate === 'GPU' ? ['GPU', 'CPU'] : ['CPU'];
    let lastError: unknown;
    for (const delegate of order) {
      try {
        landmarker = await deps.createLandmarker(msg, delegate);
        deps.post({ type: 'ready', delegate });
        return;
      } catch (err) {
        lastError = err;
      }
    }
    deps.post({ type: 'error', message: errorText(lastError), fatal: true });
  }

  function detect(frame: CloseableFrame, requestedMs: number): void {
    if (!landmarker) {
      frame.close();
      deps.post({ type: 'frame_skipped', timestampMs: requestedMs });
      return;
    }
    // MediaPipe's video mode rejects a timestamp that is not larger than the last one.
    const timestampMs = Math.max(requestedMs, lastTimestampMs + 1);
    lastTimestampMs = timestampMs;
    try {
      const t0 = deps.now();
      const result = landmarker.detectForVideo(frame, timestampMs);
      const inferMs = Math.round((deps.now() - t0) * 10) / 10;
      deps.post(toHandResultMessage(result, requestedMs, inferMs));
    } catch (err) {
      deps.post({ type: 'error', message: errorText(err), fatal: false });
    } finally {
      frame.close();
    }
  }

  return {
    async handle(msg: ToWorker): Promise<void> {
      switch (msg.type) {
        case 'init':
          await init(msg);
          break;
        case 'frame':
          detect(msg.frame, msg.timestampMs);
          break;
        case 'close':
          landmarker?.close();
          landmarker = null;
          break;
      }
    },
  };
}

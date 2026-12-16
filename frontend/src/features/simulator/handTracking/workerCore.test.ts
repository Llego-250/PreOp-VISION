import { describe, expect, it, vi } from 'vitest';
import type { FromWorker, InitMessage } from './protocol';
import { createHandTrackerWorkerCore, type HandLandmarkerLike } from './workerCore';

const INIT: InitMessage = {
  type: 'init',
  wasmBasePath: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/hand_landmarker.task',
  preferredDelegate: 'GPU',
};

const hand = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));

function fakeLandmarker(): HandLandmarkerLike & { timestamps: number[]; closed: boolean } {
  const timestamps: number[] = [];
  return {
    timestamps,
    closed: false,
    detectForVideo(_frame, timestampMs) {
      timestamps.push(timestampMs);
      return {
        landmarks: [hand],
        worldLandmarks: [hand],
        handednesses: [[{ categoryName: 'Left' }]],
      };
    },
    close() {
      this.closed = true;
    },
  };
}

function frame() {
  return { close: vi.fn() };
}

function setup(createLandmarker: (delegate: 'GPU' | 'CPU') => Promise<HandLandmarkerLike>) {
  const posted: FromWorker[] = [];
  let clock = 0;
  const core = createHandTrackerWorkerCore({
    createLandmarker: (_init, delegate) => createLandmarker(delegate),
    post: (msg) => posted.push(msg),
    now: () => (clock += 7),
  });
  return { core, posted };
}

describe('hand tracker worker core', () => {
  it('starts on the preferred delegate and says so', async () => {
    const lm = fakeLandmarker();
    const { core, posted } = setup(async () => lm);

    await core.handle(INIT);

    expect(posted).toEqual([{ type: 'ready', delegate: 'GPU' }]);
  });

  it('falls back to the CPU when the GPU delegate cannot start', async () => {
    const created: string[] = [];
    const { core, posted } = setup(async (delegate) => {
      created.push(delegate);
      if (delegate === 'GPU') throw new Error('no WebGL2 in worker');
      return fakeLandmarker();
    });

    await core.handle(INIT);

    expect(created).toEqual(['GPU', 'CPU']);
    expect(posted).toEqual([{ type: 'ready', delegate: 'CPU' }]);
  });

  it('reports a fatal error when no delegate can start', async () => {
    const { core, posted } = setup(async () => {
      throw new Error('model missing');
    });

    await core.handle(INIT);

    expect(posted).toEqual([{ type: 'error', message: 'model missing', fatal: true }]);
  });

  it('detects a frame, frees it, and posts the hand with the time inference took', async () => {
    const lm = fakeLandmarker();
    const { core, posted } = setup(async () => lm);
    await core.handle(INIT);
    const f = frame();

    await core.handle({ type: 'frame', frame: f, timestampMs: 100 });

    expect(lm.timestamps).toEqual([100]);
    expect(f.close).toHaveBeenCalledOnce();
    expect(posted.at(-1)).toMatchObject({
      type: 'result',
      timestampMs: 100,
      inferMs: 7,
      handedness: 'Left',
    });
  });

  it('keeps timestamps strictly increasing, as MediaPipe video mode requires', async () => {
    const lm = fakeLandmarker();
    const { core } = setup(async () => lm);
    await core.handle(INIT);

    await core.handle({ type: 'frame', frame: frame(), timestampMs: 100 });
    await core.handle({ type: 'frame', frame: frame(), timestampMs: 100 });
    await core.handle({ type: 'frame', frame: frame(), timestampMs: 90 });

    expect(lm.timestamps).toEqual([100, 101, 102]);
  });

  it('answers a frame that arrives before the model is ready, so the sender is not stuck', async () => {
    const { core, posted } = setup(async () => fakeLandmarker());
    const f = frame();

    await core.handle({ type: 'frame', frame: f, timestampMs: 5 });

    expect(f.close).toHaveBeenCalledOnce();
    expect(posted).toEqual([{ type: 'frame_skipped', timestampMs: 5 }]);
  });

  it('frees the frame and reports a non-fatal error when detection throws', async () => {
    const lm = fakeLandmarker();
    lm.detectForVideo = () => {
      throw new Error('graph error');
    };
    const { core, posted } = setup(async () => lm);
    await core.handle(INIT);
    const f = frame();

    await core.handle({ type: 'frame', frame: f, timestampMs: 5 });

    expect(f.close).toHaveBeenCalledOnce();
    expect(posted.at(-1)).toEqual({ type: 'error', message: 'graph error', fatal: false });
  });

  it('closes the landmarker on close', async () => {
    const lm = fakeLandmarker();
    const { core } = setup(async () => lm);
    await core.handle(INIT);

    await core.handle({ type: 'close' });

    expect(lm.closed).toBe(true);
  });
});

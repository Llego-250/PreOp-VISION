/**
 * Phase 0 Vision Worker — runs off the browser main thread so webcam preprocessing
 * and hand-landmark inference cadence (15 Hz on UHD 620 vs 30 Hz stress) do not block
 * React Three Fiber's animation loop.
 */
export type VisionWorkerIn =
  | { type: 'start'; fps: number; width: number; height: number; mode: 'synthetic' | 'webcam' }
  | { type: 'stop' }
  | { type: 'frame'; bitmap: ImageBitmap; timestamp: number };

export interface VisionWorkerOut {
  type: 'telemetry';
  /** Smoothed normalized tool coordinates in [-1, 1]. */
  x: number;
  y: number;
  pinch: boolean;
  actualHz: number;
  computeMs: number;
}

let timerId: ReturnType<typeof setInterval> | null = null;
let targetWidth = 320;
let targetHeight = 240;
let mode: 'synthetic' | 'webcam' = 'synthetic';
let phase = 0;
let frameTimes: number[] = [];
let smoothX = 0;
let smoothY = 0;

let scratchPixels: Uint8ClampedArray | null = null;
let offscreen: OffscreenCanvas | null = null;
let offCtx: OffscreenCanvasRenderingContext2D | null = null;

function ensureScratch(w: number, h: number) {
  const needed = w * h * 4;
  if (!scratchPixels || scratchPixels.length !== needed) {
    scratchPixels = new Uint8ClampedArray(needed);
    for (let i = 0; i < needed; i += 4) {
      scratchPixels[i] = (i * 13) & 255;
      scratchPixels[i + 1] = (i * 7) & 255;
      scratchPixels[i + 2] = (i * 3) & 255;
      scratchPixels[i + 3] = 255;
    }
  }
}

/**
 * Deterministic fixed-cost image/landmark workload roughly matching lightweight
 * quantized feature extraction + 21-landmark smoothing at the configured resolution.
 */
function runVisionWorkload(pixels: Uint8ClampedArray, w: number, h: number): { x: number; y: number } {
  let sumX = 0;
  let sumY = 0;
  let weight = 0;
  // Stride-2 convolution + skin-chroma filter across frame
  for (let y = 1; y < h - 1; y += 2) {
    const row = y * w * 4;
    for (let x = 1; x < w - 1; x += 2) {
      const i = row + x * 4;
      const r = pixels[i] ?? 0;
      const g = pixels[i + 1] ?? 0;
      const b = pixels[i + 2] ?? 0;
      const lum = (r * 77 + g * 150 + b * 29) >> 8;
      const edge = Math.abs(lum - (pixels[i - 4] ?? 0));
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && edge > 12) {
        sumX += x;
        sumY += y;
        weight += 1;
      }
    }
  }
  if (weight > 20) {
    return {
      x: (sumX / weight / w) * 2 - 1,
      y: -((sumY / weight / h) * 2 - 1),
    };
  }
  phase += 0.09;
  return {
    x: Math.sin(phase) * 0.55,
    y: Math.cos(phase * 0.7) * 0.35,
  };
}

function recordAndEmit(rawX: number, rawY: number, computeMs: number) {
  const now = performance.now();
  frameTimes.push(now);
  while (frameTimes.length > 1 && now - (frameTimes[0] ?? now) > 1000) {
    frameTimes.shift();
  }
  const actualHz =
    frameTimes.length > 1
      ? ((frameTimes.length - 1) * 1000) / Math.max(1, now - (frameTimes[0] ?? now))
      : 0;

  // Exponential smoothing (reduces 2D webcam jitter)
  const alpha = 0.35;
  smoothX += (rawX - smoothX) * alpha;
  smoothY += (rawY - smoothY) * alpha;

  const msg: VisionWorkerOut = {
    type: 'telemetry',
    x: smoothX,
    y: smoothY,
    pinch: Math.sin(phase * 0.5) > 0,
    actualHz: +actualHz.toFixed(1),
    computeMs: +computeMs.toFixed(2),
  };
  self.postMessage(msg);
}

function stopLoop() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  frameTimes = [];
}

self.onmessage = (event: MessageEvent<VisionWorkerIn>) => {
  const msg = event.data;
  if (msg.type === 'stop') {
    stopLoop();
    return;
  }

  if (msg.type === 'start') {
    stopLoop();
    targetWidth = msg.width;
    targetHeight = msg.height;
    mode = msg.mode;
    ensureScratch(targetWidth, targetHeight);

    if (mode === 'synthetic') {
      const intervalMs = Math.max(16, Math.round(1000 / Math.max(1, msg.fps)));
      timerId = setInterval(() => {
        if (!scratchPixels) return;
        const t0 = performance.now();
        const pt = runVisionWorkload(scratchPixels, targetWidth, targetHeight);
        recordAndEmit(pt.x, pt.y, performance.now() - t0);
      }, intervalMs);
    }
    return;
  }

  if (msg.type === 'frame') {
    const t0 = performance.now();
    try {
      if (typeof OffscreenCanvas !== 'undefined') {
        if (!offscreen || offscreen.width !== targetWidth || offscreen.height !== targetHeight) {
          offscreen = new OffscreenCanvas(targetWidth, targetHeight);
          offCtx = offscreen.getContext('2d', { willReadFrequently: true });
        }
        if (offCtx) {
          offCtx.drawImage(msg.bitmap, 0, 0, targetWidth, targetHeight);
          const data = offCtx.getImageData(0, 0, targetWidth, targetHeight).data;
          const pt = runVisionWorkload(data, targetWidth, targetHeight);
          recordAndEmit(pt.x, pt.y, performance.now() - t0);
        }
      }
    } finally {
      msg.bitmap.close();
    }
  }
};

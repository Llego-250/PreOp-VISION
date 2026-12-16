/**
 * Pure scheduling and measurement for webcam hand tracking (no DOM, unit-testable).
 */

const HAVE_CURRENT_DATA = 2;

/**
 * Decides when the page may send the next camera frame to the worker: never while one
 * is still being processed, no faster than the target rate, and never the same video
 * frame twice. Backpressure means a slow model lowers the rate instead of queueing.
 */
export class FrameGate {
  private readonly minIntervalMs: number;
  private inFlight = false;
  private lastSentMs = Number.NEGATIVE_INFINITY;
  private lastVideoTime = -1;

  constructor(targetFps: number) {
    this.minIntervalMs = Math.round(1000 / Math.max(1, targetFps));
  }

  shouldSend(nowMs: number, videoTime: number, readyState: number): boolean {
    if (this.inFlight) return false;
    if (readyState < HAVE_CURRENT_DATA) return false;
    if (videoTime === this.lastVideoTime) return false;
    return nowMs - this.lastSentMs >= this.minIntervalMs;
  }

  markSent(nowMs: number, videoTime: number): void {
    this.inFlight = true;
    this.lastSentMs = nowMs;
    this.lastVideoTime = videoTime;
  }

  /** Call when the worker answers the frame in any way (result, skip or error). */
  markAnswered(): void {
    this.inFlight = false;
  }
}

export interface InferenceSummary {
  samples: number;
  medianInferMs: number;
  p95InferMs: number;
  medianRoundTripMs: number;
  resultsPerSecond: number;
}

function percentile(sorted: readonly number[], p: number): number {
  const index = Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1);
  return sorted[Math.max(0, index)] ?? 0;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Rolling inference timing, shown in the simulator status so SIM-004 can be measured. */
export class InferenceStats {
  private readonly samples: { inferMs: number; roundTripMs: number; atMs: number }[] = [];

  constructor(private readonly windowSize = 60) {}

  record(inferMs: number, roundTripMs: number, atMs: number): void {
    this.samples.push({ inferMs, roundTripMs, atMs });
    if (this.samples.length > this.windowSize) this.samples.shift();
  }

  summary(): InferenceSummary | null {
    const n = this.samples.length;
    if (n === 0) return null;
    const infer = this.samples.map((s) => s.inferMs).sort((a, b) => a - b);
    const roundTrip = this.samples.map((s) => s.roundTripMs).sort((a, b) => a - b);
    const spanMs = this.samples[n - 1]!.atMs - this.samples[0]!.atMs;
    return {
      samples: n,
      medianInferMs: round1(percentile(infer, 0.5)),
      p95InferMs: round1(percentile(infer, 0.95)),
      medianRoundTripMs: round1(percentile(roundTrip, 0.5)),
      resultsPerSecond: spanMs > 0 ? round1(((n - 1) * 1000) / spanMs) : 0,
    };
  }
}

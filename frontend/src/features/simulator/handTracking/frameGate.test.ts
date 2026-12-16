import { describe, expect, it } from 'vitest';
import { FrameGate, InferenceStats } from './frameGate';

const READY = 4; // HTMLMediaElement.HAVE_ENOUGH_DATA

describe('FrameGate', () => {
  it('lets the first frame through once the video has data', () => {
    const gate = new FrameGate(15);

    expect(gate.shouldSend(0, 0.1, 1)).toBe(false);
    expect(gate.shouldSend(0, 0.1, READY)).toBe(true);
  });

  it('keeps one frame in flight: no new frame until the worker answers', () => {
    const gate = new FrameGate(15);
    gate.markSent(0, 0.1);

    expect(gate.shouldSend(500, 0.6, READY)).toBe(false);
    gate.markAnswered();
    expect(gate.shouldSend(500, 0.6, READY)).toBe(true);
  });

  it('sends at most the target rate', () => {
    const gate = new FrameGate(15); // one frame every 67 ms
    gate.markSent(1000, 0.1);
    gate.markAnswered();

    expect(gate.shouldSend(1050, 0.2, READY)).toBe(false);
    expect(gate.shouldSend(1067, 0.2, READY)).toBe(true);
  });

  it('skips a video frame it has already sent', () => {
    const gate = new FrameGate(30);
    gate.markSent(0, 0.5);
    gate.markAnswered();

    expect(gate.shouldSend(1000, 0.5, READY)).toBe(false);
  });
});

describe('InferenceStats', () => {
  it('has nothing to report before the first result', () => {
    expect(new InferenceStats().summary()).toBeNull();
  });

  it('reports median and 95th-percentile (nearest rank) timing and the result rate', () => {
    const stats = new InferenceStats();
    // 20 results, one every 100 ms, inference 10..29 ms, round trip 5 ms more.
    // Nearest rank: the median is the 10th value, the 95th percentile the 19th.
    for (let i = 0; i < 20; i++) stats.record(10 + i, 15 + i, i * 100);

    expect(stats.summary()).toEqual({
      samples: 20,
      medianInferMs: 19,
      p95InferMs: 28,
      medianRoundTripMs: 24,
      resultsPerSecond: 10,
    });
  });

  it('only keeps the most recent window of samples', () => {
    const stats = new InferenceStats(3);
    stats.record(100, 100, 0);
    stats.record(1, 2, 100);
    stats.record(1, 2, 200);
    stats.record(1, 2, 300);

    expect(stats.summary()).toMatchObject({ samples: 3, medianInferMs: 1, p95InferMs: 1 });
  });
});

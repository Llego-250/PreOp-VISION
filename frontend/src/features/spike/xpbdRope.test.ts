import { describe, expect, it } from 'vitest';
import { XpbdRope } from './xpbdRope';

describe('XpbdRope', () => {
  it('keeps the base pinned and preserves total segment length within tolerance', () => {
    const rope = new XpbdRope(24, 0.072, [0.01, 0.02, 0.03]);
    for (let i = 0; i < 60; i += 1) {
      rope.step(1 / 60);
    }
    expect(rope.positions[0]).toBeCloseTo(0.01, 5);
    expect(rope.positions[1]).toBeCloseTo(0.02, 5);
    expect(rope.positions[2]).toBeCloseTo(0.03, 5);

    let totalLen = 0;
    for (let i = 0; i < rope.count - 1; i += 1) {
      const a = i * 3;
      const b = (i + 1) * 3;
      totalLen += Math.hypot(
        (rope.positions[b] ?? 0) - (rope.positions[a] ?? 0),
        (rope.positions[b + 1] ?? 0) - (rope.positions[a + 1] ?? 0),
        (rope.positions[b + 2] ?? 0) - (rope.positions[a + 2] ?? 0),
      );
    }
    expect(totalLen).toBeGreaterThan(0.068);
    expect(totalLen).toBeLessThan(0.078);
  });

  it('moves tip to grabbed target without producing NaN', () => {
    const rope = new XpbdRope(20, 0.08, [0, 0, 0]);
    rope.setTipGrab(true, 0.04, 0.03, 0.01);
    rope.step(1 / 60);
    const tip = (rope.count - 1) * 3;
    expect(rope.positions[tip]).toBeCloseTo(0.04, 4);
    expect(rope.positions[tip + 1]).toBeCloseTo(0.03, 4);
    expect(Number.isNaN(rope.positions[tip + 2])).toBe(false);
  });
});

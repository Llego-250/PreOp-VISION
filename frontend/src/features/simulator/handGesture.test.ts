import { describe, expect, it } from 'vitest';
import { HandGestureProcessor, type Landmark3D } from './handGesture';

function makeOpenHand(cx = 0.5, cy = 0.5, pinchGap = 0.14): Landmark3D[] {
  const lms: Landmark3D[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  lms[0] = { x: cx, y: cy + 0.18, z: 0 }; // wrist
  lms[1] = { x: cx - 0.05, y: cy + 0.13, z: 0 };
  lms[2] = { x: cx - 0.08, y: cy + 0.08, z: 0 };
  lms[3] = { x: cx - 0.07, y: cy + 0.03, z: 0 };
  lms[4] = { x: cx - pinchGap / 2, y: cy, z: 0 }; // thumb tip
  lms[5] = { x: cx - 0.03, y: cy + 0.06, z: 0 };
  lms[6] = { x: cx - 0.02, y: cy + 0.03, z: 0 };
  lms[7] = { x: cx - 0.01, y: cy + 0.01, z: 0 };
  lms[8] = { x: cx + pinchGap / 2, y: cy, z: 0 }; // index tip
  lms[9] = { x: cx, y: cy + 0.04, z: 0 }; // middle MCP (palmSize = 0.14)
  lms[10] = { x: cx, y: cy - 0.01, z: 0 };
  lms[11] = { x: cx, y: cy - 0.05, z: 0 };
  lms[12] = { x: cx, y: cy - 0.09, z: 0 };
  lms[13] = { x: cx + 0.03, y: cy + 0.05, z: 0 };
  lms[14] = { x: cx + 0.03, y: cy, z: 0 };
  lms[15] = { x: cx + 0.03, y: cy - 0.04, z: 0 };
  lms[16] = { x: cx + 0.03, y: cy - 0.08, z: 0 };
  lms[17] = { x: cx + 0.06, y: cy + 0.07, z: 0 };
  lms[18] = { x: cx + 0.06, y: cy + 0.03, z: 0 };
  lms[19] = { x: cx + 0.06, y: cy, z: 0 };
  lms[20] = { x: cx + 0.06, y: cy - 0.03, z: 0 };
  return lms;
}

describe('HandGestureProcessor', () => {
  it('detects pinch with hysteresis and mirrors horizontal aim naturally', () => {
    const proc = new HandGestureProcessor();
    // Open hand on user's right (raw webcam x=0.3 -> mirrored x=0.7 -> positive aimX)
    const open = proc.process(makeOpenHand(0.3, 0.5, 0.14), undefined, 'Right');
    expect(open.detected).toBe(true);
    expect(open.pinching).toBe(false);
    expect(open.aimX).toBeGreaterThan(0.3);

    // Pinch thumb + index together (gap 0.02 / palm 0.14 = 0.14 < 0.36)
    const pinched = proc.process(makeOpenHand(0.3, 0.5, 0.02), undefined, 'Right');
    expect(pinched.pinching).toBe(true);
    expect(pinched.pinchStrength).toBeGreaterThan(0.4);

    // Slight jitter inside hysteresis band (gap 0.06 / 0.14 = 0.42 < 0.48) keeps pinch steady
    const held = proc.process(makeOpenHand(0.3, 0.5, 0.06), undefined, 'Right');
    expect(held.pinching).toBe(true);

    // Wide open releases pinch
    const released = proc.process(makeOpenHand(0.3, 0.5, 0.12), undefined, 'Right');
    expect(released.pinching).toBe(false);
  });

  it('clears pinch cleanly when no hand is detected', () => {
    const proc = new HandGestureProcessor();
    proc.process(makeOpenHand(0.5, 0.5, 0.02), undefined);
    const lost = proc.process(undefined, undefined);
    expect(lost.detected).toBe(false);
    expect(lost.pinching).toBe(false);
  });
});

/**
 * Pure MediaPipe 21-landmark gesture & smoothing math (unit-testable, zero DOM/Three.js deps).
 * Converts raw webcam landmarks into mirrored surgical-field coordinates, hysteresis-debounced
 * pinch state (thumb tip #4 to index tip #8), and per-finger flexion angles.
 */

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export interface FingerCurls {
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
}

export interface TrackedHandFrame {
  detected: boolean;
  handedness: 'Left' | 'Right';
  /** Mirrored normalized tool aim in [-1, 1] (x right, y up). */
  aimX: number;
  aimY: number;
  /** Pinch gesture active (thumb #4 touching index #8, with hysteresis). */
  pinching: boolean;
  /** Continuous squeeze in [0, 1] for hinged surgical tool jaws. */
  pinchStrength: number;
  /** Normalized image landmarks (21) for PiP skeleton overlay. */
  landmarks: Landmark3D[];
  /** World-space 3D landmarks in metres (21) for 25-joint 3D hand posing. */
  worldLandmarks: Landmark3D[];
  /** Per-finger flexion [0 = straight, 1 = curled]. */
  curls: FingerCurls;
  /** Wrist yaw/roll angle (rad) derived from palm orientation. */
  wristYaw: number;
  wristPitch: number;
}

function dist3(a: Landmark3D, b: Landmark3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dist2(a: Landmark3D, b: Landmark3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Measures finger curl in [0, 1] from base→mid vs mid→tip bone vector dot product. */
function fingerCurl(mcp: Landmark3D, pip: Landmark3D, dip: Landmark3D, tip: Landmark3D): number {
  const v1x = pip.x - mcp.x;
  const v1y = pip.y - mcp.y;
  const v1z = pip.z - mcp.z;
  const v2x = tip.x - dip.x;
  const v2y = tip.y - dip.y;
  const v2z = tip.z - dip.z;
  const l1 = Math.hypot(v1x, v1y, v1z);
  const l2 = Math.hypot(v2x, v2y, v2z);
  if (l1 < 1e-5 || l2 < 1e-5) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2)));
  // Straight finger: cos ≈ +1 -> curl 0; curled finger: cos ≈ -0.6..0 -> curl 1
  return Math.max(0, Math.min(1, (1 - cos) / 1.45));
}

export function computeFingerCurls(lms: readonly Landmark3D[]): FingerCurls {
  if (lms.length < 21) {
    return { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 };
  }
  return {
    thumb: fingerCurl(lms[1]!, lms[2]!, lms[3]!, lms[4]!),
    index: fingerCurl(lms[5]!, lms[6]!, lms[7]!, lms[8]!),
    middle: fingerCurl(lms[9]!, lms[10]!, lms[11]!, lms[12]!),
    ring: fingerCurl(lms[13]!, lms[14]!, lms[15]!, lms[16]!),
    pinky: fingerCurl(lms[17]!, lms[18]!, lms[19]!, lms[20]!),
  };
}

/**
 * Stateful smoother + hysteresis pinch detector for jitter-free webcam surgical aiming.
 */
export class HandGestureProcessor {
  private smoothX = 0;
  private smoothY = 0;
  private smoothPinch = 0;
  private smoothYaw = 0;
  private smoothPitch = 0;
  private pinching = false;
  private hasFix = false;

  reset(): void {
    this.smoothX = 0;
    this.smoothY = 0;
    this.smoothPinch = 0;
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    this.pinching = false;
    this.hasFix = false;
  }

  process(
    landmarks: Landmark3D[] | undefined,
    worldLandmarks: Landmark3D[] | undefined,
    rawHandedness: 'Left' | 'Right' = 'Right',
  ): TrackedHandFrame {
    if (!landmarks || landmarks.length < 21) {
      this.pinching = false;
      return {
        detected: false,
        handedness: rawHandedness,
        aimX: this.smoothX,
        aimY: this.smoothY,
        pinching: false,
        pinchStrength: 0,
        landmarks: [],
        worldLandmarks: [],
        curls: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 },
        wristYaw: this.smoothYaw,
        wristPitch: this.smoothPitch,
      };
    }

    const wrist = landmarks[0]!;
    const thumbTip = landmarks[4]!;
    const indexMcp = landmarks[5]!;
    const indexTip = landmarks[8]!;
    const middleMcp = landmarks[9]!;
    const pinkyMcp = landmarks[17]!;

    // Mirror horizontally so moving your hand right moves the 3D hand right on screen
    const midX = 1 - (thumbTip.x * 0.45 + indexTip.x * 0.55);
    const midY = thumbTip.y * 0.45 + indexTip.y * 0.55;

    // Expand central 70% of camera frame to full [-1, 1] surgical field for comfortable reach
    const rawAimX = Math.max(-1, Math.min(1, (midX - 0.5) * 2.6));
    const rawAimY = Math.max(-1, Math.min(1, -(midY - 0.5) * 2.6));

    // Velocity-adaptive smoothing: steady when fine-cutting, snappy when moving across field
    if (!this.hasFix) {
      this.smoothX = rawAimX;
      this.smoothY = rawAimY;
      this.hasFix = true;
    } else {
      const delta = Math.hypot(rawAimX - this.smoothX, rawAimY - this.smoothY);
      const alpha = Math.min(0.65, Math.max(0.22, 0.22 + delta * 1.4));
      this.smoothX += (rawAimX - this.smoothX) * alpha;
      this.smoothY += (rawAimY - this.smoothY) * alpha;
    }

    // Distance-invariant pinch detection (normalized by wrist -> middle MCP palm length)
    const wLms = worldLandmarks && worldLandmarks.length >= 21 ? worldLandmarks : landmarks;
    const palmSize = Math.max(0.04, dist2(wrist, middleMcp));
    const pinchRatio = dist2(thumbTip, indexTip) / palmSize;

    // Also cross-check 3D world distance when available
    const worldPalm = Math.max(0.03, dist3(wLms[0]!, wLms[9]!));
    const worldPinchRatio = dist3(wLms[4]!, wLms[8]!) / worldPalm;
    const metric = Math.min(pinchRatio, worldPinchRatio);

    if (!this.pinching && metric < 0.36) {
      this.pinching = true;
    } else if (this.pinching && metric > 0.48) {
      this.pinching = false;
    }

    const rawStrength = Math.max(0, Math.min(1, (0.68 - metric) / 0.42));
    this.smoothPinch += (rawStrength - this.smoothPinch) * 0.45;

    // Palm orientation (mirrored) for natural wrist rotation
    const dx = (1 - middleMcp.x) - (1 - wrist.x);
    const dy = middleMcp.y - wrist.y;
    const rawYaw = Math.max(-0.7, Math.min(0.7, Math.atan2(dx, Math.max(0.05, -dy))));
    const palmTilt = (indexMcp.y - pinkyMcp.y) * 2.2;
    const rawPitch = Math.max(-0.5, Math.min(0.5, palmTilt));
    this.smoothYaw += (rawYaw - this.smoothYaw) * 0.3;
    this.smoothPitch += (rawPitch - this.smoothPitch) * 0.3;

    // Mirror handedness label because selfie camera is mirrored
    const displayHandedness: 'Left' | 'Right' = rawHandedness === 'Left' ? 'Right' : 'Left';

    return {
      detected: true,
      handedness: displayHandedness,
      aimX: this.smoothX,
      aimY: this.smoothY,
      pinching: this.pinching,
      pinchStrength: +this.smoothPinch.toFixed(3),
      landmarks,
      worldLandmarks: wLms,
      curls: computeFingerCurls(wLms),
      wristYaw: this.smoothYaw,
      wristPitch: this.smoothPitch,
    };
  }
}

/**
 * Messages between the simulator page and the hand-tracking Web Worker (SRS v2.1 SIM-004).
 * The page sends camera frames; the worker runs MediaPipe Hand Landmarker and answers
 * every frame exactly once (a result, a skip or an error), so the page can keep one
 * frame in flight at a time.
 */
import type { Landmark3D } from '../handGesture';

export type Delegate = 'GPU' | 'CPU';

/** A camera frame the worker must free after use (an ImageBitmap in the browser). */
export interface CloseableFrame {
  close(): void;
}

export interface InitMessage {
  type: 'init';
  wasmBasePath: string;
  modelAssetPath: string;
  preferredDelegate: Delegate;
}

export interface FrameMessage {
  type: 'frame';
  frame: CloseableFrame;
  timestampMs: number;
}

export type ToWorker = InitMessage | FrameMessage | { type: 'close' };

export interface HandResultMessage {
  type: 'result';
  timestampMs: number;
  /** Time spent inside MediaPipe for this frame, measured in the worker. */
  inferMs: number;
  /** The first hand's 21 image landmarks, or null when no hand was found. */
  landmarks: Landmark3D[] | null;
  worldLandmarks: Landmark3D[] | null;
  handedness: 'Left' | 'Right';
}

export type FromWorker =
  | { type: 'ready'; delegate: Delegate }
  | HandResultMessage
  | { type: 'frame_skipped'; timestampMs: number }
  | { type: 'error'; message: string; fatal: boolean };

/** The parts of a MediaPipe HandLandmarkerResult the simulator uses. */
export interface HandLandmarkerResultLike {
  landmarks?: readonly (readonly Landmark3D[])[];
  worldLandmarks?: readonly (readonly Landmark3D[])[];
  handednesses?: readonly (readonly { categoryName: string }[])[];
}

function firstHand(hands: HandLandmarkerResultLike['landmarks']): Landmark3D[] | null {
  const hand = hands?.[0];
  if (!hand || hand.length === 0) return null;
  // Plain points keep the message small (MediaPipe adds a visibility field).
  return hand.map(({ x, y, z }) => ({ x, y, z }));
}

export function toHandResultMessage(
  result: HandLandmarkerResultLike,
  timestampMs: number,
  inferMs: number,
): HandResultMessage {
  return {
    type: 'result',
    timestampMs,
    inferMs,
    landmarks: firstHand(result.landmarks),
    worldLandmarks: firstHand(result.worldLandmarks),
    handedness: result.handednesses?.[0]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
  };
}

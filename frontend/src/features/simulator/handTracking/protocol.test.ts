import { describe, expect, it } from 'vitest';
import { toHandResultMessage } from './protocol';

const hand = (offset: number) =>
  Array.from({ length: 21 }, (_, i) => ({ x: i / 21 + offset, y: 0.5, z: -0.01, visibility: 0 }));

describe('toHandResultMessage', () => {
  it('copies the first hand as plain x/y/z points and keeps the timing', () => {
    const msg = toHandResultMessage(
      {
        landmarks: [hand(0), hand(0.5)],
        worldLandmarks: [hand(0.1)],
        handednesses: [[{ categoryName: 'Left' }]],
      },
      1234,
      18.4,
    );

    expect(msg).toMatchObject({
      type: 'result',
      timestampMs: 1234,
      inferMs: 18.4,
      handedness: 'Left',
    });
    expect(msg.landmarks).toHaveLength(21);
    expect(msg.landmarks?.[1]).toEqual({ x: 1 / 21, y: 0.5, z: -0.01 });
    expect(msg.worldLandmarks?.[0]).toEqual({ x: 0.1, y: 0.5, z: -0.01 });
  });

  it('reports no hand as null landmarks', () => {
    const msg = toHandResultMessage({ landmarks: [], worldLandmarks: [], handednesses: [] }, 5, 9);

    expect(msg.landmarks).toBeNull();
    expect(msg.worldLandmarks).toBeNull();
    expect(msg.handedness).toBe('Right');
  });

  it('treats any label other than Left as the right hand', () => {
    const msg = toHandResultMessage(
      {
        landmarks: [hand(0)],
        worldLandmarks: [hand(0)],
        handednesses: [[{ categoryName: 'Right' }]],
      },
      1,
      1,
    );

    expect(msg.handedness).toBe('Right');
  });
});

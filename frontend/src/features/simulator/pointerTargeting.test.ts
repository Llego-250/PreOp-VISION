import { describe, expect, it } from 'vitest';
import { initialProcedureState, type ProcedureState } from './procedureRules';
import { resolvePointerTarget, shouldAct, type LandmarkId } from './pointerTargeting';

const open = (patch: Partial<ProcedureState> = {}): ProcedureState => ({
  ...initialProcedureState(),
  openedWallLayers: 5,
  retracted: true,
  ...patch,
});

/** Line-of-sight distances in metres; anything not listed is far away. */
const aim =
  (near: Partial<Record<LandmarkId, number>>) =>
  (id: LandmarkId): number =>
    near[id] ?? 1;

describe('resolvePointerTarget', () => {
  it('cuts the closed wall layer under the cursor', () => {
    const target = resolvePointerTarget({
      tool: 'scalpel',
      state: initialProcedureState(),
      directHit: { kind: 'wall', layerIndex: 0 },
      distanceTo: aim({}),
    });

    expect(target?.target).toEqual({ kind: 'wall', layerIndex: 0 });
  });

  it('acts on an organ that is directly under the cursor, so wrong-structure cuts still count', () => {
    const target = resolvePointerTarget({
      tool: 'scissors',
      state: open(),
      directHit: { kind: 'organ', organ: 'cecum' },
      distanceTo: aim({ mesoappendix: 0.001 }),
    });

    expect(target).toEqual({ target: { kind: 'organ', organ: 'cecum' }, landmark: null });
  });

  it('aims through the open wound edge at the landmark the line of sight passes closest to', () => {
    const target = resolvePointerTarget({
      tool: 'ligature',
      state: open({
        appendixDelivered: true,
        mesoappendixClamped: true,
        mesoappendixDivided: true,
      }),
      directHit: { kind: 'wall', layerIndex: 0 },
      // Both within reach, but the appendix base is closer: the old first-match picked the artery.
      distanceTo: aim({ artery: 0.015, appendixBase: 0.004 }),
    });

    expect(target).toEqual({
      target: { kind: 'organ', organ: 'appendix' },
      landmark: 'appendixBase',
    });
  });

  it('lets scissors divide a clamped mesoappendix seen past the wound edge', () => {
    const target = resolvePointerTarget({
      tool: 'scissors',
      state: open({ appendixDelivered: true, mesoappendixClamped: true }),
      directHit: { kind: 'wall', layerIndex: 0 },
      distanceTo: aim({ mesoappendix: 0.006 }),
    });

    expect(target?.target).toEqual({ kind: 'organ', organ: 'mesoappendix' });
  });

  it('never infers a cut into an unclamped mesoappendix from aim alone', () => {
    const target = resolvePointerTarget({
      tool: 'scissors',
      state: open({ appendixDelivered: true }),
      directHit: { kind: 'wall', layerIndex: 0 },
      distanceTo: aim({ mesoappendix: 0.002 }),
    });

    expect(target).toBeNull();
  });

  it('ignores landmarks that are out of reach', () => {
    const target = resolvePointerTarget({
      tool: 'forceps',
      state: open(),
      directHit: null,
      distanceTo: aim({ appendixTip: 0.05 }),
    });

    expect(target).toBeNull();
  });

  it('only aims at deep landmarks once every wall layer is open', () => {
    const target = resolvePointerTarget({
      tool: 'forceps',
      state: open({ openedWallLayers: 3 }),
      directHit: null,
      distanceTo: aim({ appendixTip: 0.001 }),
    });

    expect(target).toBeNull();
  });

  it('clamps a bleeding artery from anywhere in the wound', () => {
    const target = resolvePointerTarget({
      tool: 'clamp',
      state: open({ arteryBleeding: true }),
      directHit: { kind: 'wall', layerIndex: 0 },
      distanceTo: aim({ artery: 0.045, wound: 0.03 }),
    });

    expect(target?.target).toEqual({ kind: 'organ', organ: 'appendicular_artery' });
  });

  it('treats a suture placed on anatomy seen through the wound as closing the wound', () => {
    const target = resolvePointerTarget({
      tool: 'needle_holder',
      state: open({ appendixExcised: true }),
      directHit: { kind: 'organ', organ: 'terminal_ileum' },
      distanceTo: aim({ wound: 0.01 }),
    });

    expect(target?.target).toEqual({ kind: 'wound' });
  });

  it('applies gauze to the wound when the cursor is near it but on no tissue', () => {
    const target = resolvePointerTarget({
      tool: 'gauze',
      state: open(),
      directHit: null,
      distanceTo: aim({ wound: 0.03 }),
    });

    expect(target?.target).toEqual({ kind: 'wound' });
  });
});

describe('shouldAct', () => {
  it('acts once when the button is pressed, for every instrument', () => {
    expect(shouldAct('clamp', 'press', 0)).toBe(true);
    expect(shouldAct('scalpel', 'press', 0)).toBe(true);
  });

  it('does not repeat a one-shot instrument while the button is held', () => {
    for (const tool of ['clamp', 'forceps', 'ligature', 'retractor', 'needle_holder'] as const) {
      expect(shouldAct(tool, 'drag', 10)).toBe(false);
    }
  });

  it('keeps cutting while a blade is dragged, at a steady rate', () => {
    expect(shouldAct('scalpel', 'drag', 0.02)).toBe(false);
    expect(shouldAct('scalpel', 'drag', 0.06)).toBe(true);
    expect(shouldAct('scissors', 'drag', 0.1)).toBe(true);
    expect(shouldAct('gauze', 'drag', 0.1)).toBe(true);
  });
});

/**
 * Decides what a mouse or webcam action is aimed at, and when it fires (pure, unit-tested).
 *
 * From the operating camera, the deep anatomy sits below the edge of the open wound, so a
 * pointer ray often lands on the wound edge rather than on the organ the trainee is
 * aiming at. In that case the target is the landmark the line of sight passes closest to,
 * among those the instrument can act on now.
 */
import type { InstrumentId } from './procedureConfig';
import { WALL_LAYER_COUNT, type ProcedureState, type SurgicalTarget } from './procedureRules';

export type LandmarkId = 'wound' | 'appendixTip' | 'mesoappendix' | 'artery' | 'appendixBase';

/** Mouse or webcam input: aiming only, the moment of pressing, or holding while moving. */
export type PointerPhase = 'hover' | 'press' | 'drag';

/** How close (metres) the line of sight must pass to an organ landmark to act on it. */
export const LANDMARK_REACH_M = 0.022;
/** How close it must pass to the wound centre to count as "in the wound". */
export const WOUND_REACH_M = 0.06;

interface Candidate {
  landmark: LandmarkId;
  target: SurgicalTarget;
  reach: number;
}

const WOUND_TOOLS: readonly InstrumentId[] = ['retractor', 'needle_holder', 'gauze'];

function candidatesFor(tool: InstrumentId, s: ProcedureState): Candidate[] {
  const organ = (landmark: LandmarkId, o: SurgicalTarget & { kind: 'organ' }): Candidate => ({
    landmark,
    target: o,
    reach: LANDMARK_REACH_M,
  });
  const artery = { kind: 'organ', organ: 'appendicular_artery' } as const;
  const meso = { kind: 'organ', organ: 'mesoappendix' } as const;
  const appendix = { kind: 'organ', organ: 'appendix' } as const;

  switch (tool) {
    case 'forceps':
      return s.appendixDelivered ? [] : [organ('appendixTip', appendix)];
    case 'clamp':
      // A bleeding artery can be clamped from anywhere in the wound.
      if (s.arteryBleeding) return [{ landmark: 'wound', target: artery, reach: WOUND_REACH_M }];
      return [
        ...(s.mesoappendixDivided ? [] : [organ('mesoappendix', meso)]),
        ...(s.arteryLigated ? [] : [organ('artery', artery)]),
      ];
    case 'ligature':
      return [
        ...(s.arteryLigated ? [] : [organ('artery', artery)]),
        ...(s.baseLigated || s.appendixExcised ? [] : [organ('appendixBase', appendix)]),
      ];
    case 'scissors':
    case 'scalpel':
      // Only cuts that are safe at this point: aim alone never causes a penalised cut.
      return [
        ...(s.mesoappendixClamped && !s.mesoappendixDivided ? [organ('mesoappendix', meso)] : []),
        ...(s.baseLigated && !s.appendixExcised ? [organ('appendixBase', appendix)] : []),
      ];
    default:
      return [];
  }
}

export interface PointerAim {
  tool: InstrumentId;
  state: ProcedureState;
  /** The structure the ray actually touched first (holes in cut layers skipped), if any. */
  directHit: SurgicalTarget | null;
  /** Shortest distance (metres) between the line of sight and a landmark. */
  distanceTo: (landmark: LandmarkId) => number;
}

export interface AimResult {
  target: SurgicalTarget;
  /** The landmark aimed at along the line of sight, or null when the target was touched. */
  landmark: LandmarkId | null;
}

export function resolvePointerTarget({
  tool,
  state,
  directHit,
  distanceTo,
}: PointerAim): AimResult | null {
  const touched = (target: SurgicalTarget): AimResult => ({ target, landmark: null });

  // Wound instruments work on the wound wherever they touch it.
  if (WOUND_TOOLS.includes(tool)) {
    if (directHit) return touched(directHit.kind === 'organ' ? { kind: 'wound' } : directHit);
    return distanceTo('wound') <= WOUND_REACH_M
      ? { target: { kind: 'wound' }, landmark: 'wound' }
      : null;
  }

  const wallOpen = state.openedWallLayers >= WALL_LAYER_COUNT;
  // Real anatomy under the cursor wins, including the wrong structure.
  if (directHit?.kind === 'organ') return touched(directHit);
  if (directHit?.kind === 'wall' && !wallOpen) return touched(directHit);
  if (!wallOpen) return null;

  // On the open wound's edge, or off tissue: aim along the line of sight.
  let best: (AimResult & { distance: number }) | null = null;
  for (const c of candidatesFor(tool, state)) {
    const distance = distanceTo(c.landmark);
    if (distance <= c.reach && (!best || distance < best.distance)) {
      best = { target: c.target, landmark: c.landmark, distance };
    }
  }
  return best && { target: best.target, landmark: best.landmark };
}

const CONTINUOUS_TOOLS: readonly InstrumentId[] = ['scalpel', 'scissors', 'gauze'];
/** Minimum time between actions while a blade or gauze is dragged (as for the webcam pinch). */
export const DRAG_ACTION_INTERVAL_S = 0.06;

/**
 * Whether an input event should act: every instrument acts once when pressed; only blades
 * and gauze keep acting while dragged, at a steady rate that does not depend on how many
 * pointer events the browser sends.
 */
export function shouldAct(
  tool: InstrumentId,
  phase: Exclude<PointerPhase, 'hover'>,
  secondsSinceLastAction: number,
): boolean {
  if (phase === 'press') return true;
  return CONTINUOUS_TOOLS.includes(tool) && secondsSinceLastAction >= DRAG_ACTION_INTERVAL_S;
}

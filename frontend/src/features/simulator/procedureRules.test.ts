import { describe, expect, it } from 'vitest';
import {
  assistStep,
  initialProcedureState,
  resolveInteraction,
  type ProcedureEvent,
  type ProcedureState,
} from './procedureRules';

/** Abdomen fully open (all 5 wall layers incised), nothing else done yet. */
const openAbdomen: ProcedureState = {
  ...initialProcedureState(),
  openedWallLayers: 5,
  wallCutProgress: [1, 1, 1, 1, 1],
};

const errorCodes = (events: ProcedureEvent[]) =>
  events.flatMap((e) => (e.type === 'error' ? [e.error.code] : []));
const types = (events: ProcedureEvent[]) => events.map((e) => e.type);
const completedSteps = (events: ProcedureEvent[]) =>
  events.flatMap((e) => (e.type === 'step_completed' ? [e.stepId] : []));

describe('procedureRules — wrong-structure detection', () => {
  it('starts an arterial bleed and a critical error when the unligated artery is cut', () => {
    const { state, events } = resolveInteraction(openAbdomen, {
      tool: 'scalpel',
      target: { kind: 'organ', organ: 'appendicular_artery' },
    });
    expect(errorCodes(events)).toEqual(['unligated_artery_cut']);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'bleed_started', source: 'appendicular_artery', rateMlPerMin: 180 }),
    );
    expect(state.arteryBleeding).toBe(true);
  });

  it('allows dividing the artery once it is ligated', () => {
    const { events } = resolveInteraction(
      { ...openAbdomen, arteryLigated: true },
      { tool: 'scissors', target: { kind: 'organ', organ: 'appendicular_artery' } },
    );
    expect(errorCodes(events)).toEqual([]);
    expect(types(events)).not.toContain('bleed_started');
  });

  it('does not stack a second arterial bleed while the artery is already bleeding', () => {
    const { events } = resolveInteraction(
      { ...openAbdomen, arteryBleeding: true },
      { tool: 'scalpel', target: { kind: 'organ', organ: 'appendicular_artery' } },
    );
    expect(types(events)).not.toContain('bleed_started');
  });

  it('stops the arterial bleed when the artery is clamped', () => {
    const { state, events } = resolveInteraction(
      { ...openAbdomen, arteryBleeding: true },
      { tool: 'clamp', target: { kind: 'organ', organ: 'appendicular_artery' } },
    );
    expect(state).toMatchObject({ arteryClamped: true, arteryBleeding: false });
    expect(events).toContainEqual({ type: 'bleed_stopped', source: 'appendicular_artery' });
  });

  it('ligating the artery stops bleeding and completes the ligation step', () => {
    const { state, events } = resolveInteraction(
      { ...openAbdomen, arteryBleeding: true },
      { tool: 'ligature', target: { kind: 'organ', organ: 'appendicular_artery' } },
    );
    expect(state).toMatchObject({ arteryLigated: true, arteryBleeding: false });
    expect(completedSteps(events)).toEqual(['ligate_artery']);
  });

  it('flags dividing the mesoappendix before it is clamped', () => {
    const { state, events } = resolveInteraction(openAbdomen, {
      tool: 'scissors',
      target: { kind: 'organ', organ: 'mesoappendix' },
    });
    expect(errorCodes(events)).toEqual(['unclamped_mesoappendix_cut']);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'bleed_started', source: 'mesoappendix', rateMlPerMin: 45 }),
    );
    expect(state.mesoappendixDivided).toBe(true);
    expect(completedSteps(events)).toEqual(['clamp_divide_mesoappendix']);
  });

  it('divides a clamped mesoappendix without an error', () => {
    const { events } = resolveInteraction(
      { ...openAbdomen, mesoappendixClamped: true },
      { tool: 'scissors', target: { kind: 'organ', organ: 'mesoappendix' } },
    );
    expect(errorCodes(events)).toEqual([]);
    expect(types(events)).toContain('mesoappendix_divided');
  });

  it.each([
    ['cecum', 'cecal_injury', 30],
    ['terminal_ileum', 'ileal_injury', 25],
  ] as const)('flags a sharp cut on the %s as bowel injury', (organ, code, rate) => {
    const { events } = resolveInteraction(openAbdomen, {
      tool: 'scalpel',
      target: { kind: 'organ', organ },
    });
    expect(errorCodes(events)).toEqual([code]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'bleed_started', rateMlPerMin: rate }));
  });

  it('does not flag non-sharp contact with the cecum', () => {
    const { events } = resolveInteraction(openAbdomen, {
      tool: 'forceps',
      target: { kind: 'organ', organ: 'cecum' },
    });
    expect(events).toEqual([]);
  });

  it('flags excising the appendix before its base is ligated', () => {
    const { state, events } = resolveInteraction(
      { ...openAbdomen, appendixDelivered: true },
      { tool: 'scalpel', target: { kind: 'organ', organ: 'appendix' } },
    );
    expect(errorCodes(events)).toEqual(['missed_stump_ligation']);
    expect(state.appendixExcised).toBe(true);
    expect(completedSteps(events)).toEqual(['ligate_excise_base']);
  });

  it('excises a base-ligated appendix without an error', () => {
    const { events } = resolveInteraction(
      { ...openAbdomen, appendixDelivered: true, baseLigated: true },
      { tool: 'scissors', target: { kind: 'organ', organ: 'appendix' } },
    );
    expect(errorCodes(events)).toEqual([]);
    expect(types(events)).toContain('appendix_excised');
  });

  it('delivers the appendix with forceps', () => {
    const { state, events } = resolveInteraction(openAbdomen, {
      tool: 'forceps',
      target: { kind: 'organ', organ: 'appendix' },
    });
    expect(state.appendixDelivered).toBe(true);
    expect(completedSteps(events)).toEqual(['deliver_appendix']);
  });

  it('ignores deep structures until every wall layer is open', () => {
    const closed = { ...openAbdomen, openedWallLayers: 4, wallCutProgress: [1, 1, 1, 1, 0] };
    const { state, events } = resolveInteraction(closed, {
      tool: 'scalpel',
      target: { kind: 'organ', organ: 'appendicular_artery' },
    });
    expect(types(events)).toEqual(['hint']);
    expect(state).toEqual(closed);
  });
});

describe('procedureRules — repeated actions', () => {
  it.each([
    ['clamp', 'mesoappendix', { mesoappendixClamped: true }],
    ['ligature', 'appendix', { baseLigated: true }],
    ['ligature', 'appendicular_artery', { arteryLigated: true }],
    ['clamp', 'appendicular_artery', { arteryClamped: true }],
  ] as const)('does nothing when %s is applied again to an already-secured %s', (tool, organ, done) => {
    const { events } = resolveInteraction(
      { ...openAbdomen, appendixDelivered: true, ...done },
      { tool, target: { kind: 'organ', organ } },
    );

    expect(events).toEqual([]);
  });

  it('still lets a clamp stop a bleeding artery that was clamped before', () => {
    const { state, events } = resolveInteraction(
      { ...openAbdomen, arteryClamped: true, arteryBleeding: true },
      { tool: 'clamp', target: { kind: 'organ', organ: 'appendicular_artery' } },
    );

    expect(types(events)).toContain('bleed_stopped');
    expect(state.arteryBleeding).toBe(false);
  });
});

describe('procedureRules — abdominal wall', () => {
  it('needs 6 scalpel strokes on the skin to open it and complete the incision step', () => {
    let state = initialProcedureState();
    let last: ProcedureEvent[] = [];
    for (let i = 0; i < 5; i += 1) {
      ({ state, events: last } = resolveInteraction(state, {
        tool: 'scalpel',
        target: { kind: 'wall', layerIndex: 0 },
        uv: { x: 0.5, y: 0.5 },
      }));
    }
    expect(state.openedWallLayers).toBe(0);
    expect(completedSteps(last)).toEqual([]);

    ({ state, events: last } = resolveInteraction(state, {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 0 },
      uv: { x: 0.5, y: 0.5 },
    }));
    expect(state.openedWallLayers).toBe(1);
    expect(types(last)).toContain('wall_layer_opened');
    expect(completedSteps(last)).toEqual(['skin_incision']);
  });

  it('opens the whole current layer in one keyboard incision (no aim point)', () => {
    const { state, events } = resolveInteraction(initialProcedureState(), {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 0 },
    });
    expect(state.openedWallLayers).toBe(1);
    expect(completedSteps(events)).toEqual(['skin_incision']);
  });

  it('warns when the skin is cut with scissors instead of a scalpel', () => {
    const { state, events } = resolveInteraction(initialProcedureState(), {
      tool: 'scissors',
      target: { kind: 'wall', layerIndex: 0 },
    });
    expect(errorCodes(events)).toEqual(['wrong_instrument']);
    expect(state.wallCutProgress[0]).toBe(0);
  });

  it('warns when a skin stroke drifts off the McBurney guide line', () => {
    const offLine = resolveInteraction(initialProcedureState(), {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 0 },
      uv: { x: 0.3, y: 0.3 },
    });
    expect(errorCodes(offLine.events)).toEqual(['off_target_incision']);

    const onLine = resolveInteraction(initialProcedureState(), {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 0 },
      uv: { x: 0.5, y: 0.5 },
    });
    expect(errorCodes(onLine.events)).toEqual([]);
  });

  it('ignores cuts on a deeper layer while a layer above it is still closed', () => {
    const { state, events } = resolveInteraction(initialProcedureState(), {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 2 },
      uv: { x: 0.5, y: 0.5 },
    });
    expect(events).toEqual([]);
    expect(state.wallCutProgress[2]).toBe(0);
  });

  it('ignores further wall cuts once every layer is open', () => {
    const { state, events } = resolveInteraction(openAbdomen, {
      tool: 'scalpel',
      target: { kind: 'wall', layerIndex: 5 },
    });
    expect(events).toEqual([]);
    expect(state.openedWallLayers).toBe(5);
  });

  it('opens the peritoneum safely with forceps once it is the top layer', () => {
    const atPeritoneum = {
      ...initialProcedureState(),
      openedWallLayers: 4,
      wallCutProgress: [1, 1, 1, 1, 0],
    };
    const { state, events } = resolveInteraction(atPeritoneum, {
      tool: 'forceps',
      target: { kind: 'wall', layerIndex: 4 },
    });
    expect(state.openedWallLayers).toBe(5);
    expect(completedSteps(events)).toEqual(['open_wall_layers']);
  });

  it('refuses to retract until every layer including the peritoneum is open', () => {
    const twoOpen = {
      ...initialProcedureState(),
      openedWallLayers: 2,
      wallCutProgress: [1, 1, 0, 0, 0],
    };
    const { state, events } = resolveInteraction(twoOpen, {
      tool: 'retractor',
      target: { kind: 'wound' },
    });
    expect(types(events)).toEqual(['hint']);
    expect(state.openedWallLayers).toBe(2);
    expect(state.retracted).toBe(false);
  });

  it('retracts an open wound and completes the retraction step', () => {
    const { state, events } = resolveInteraction(openAbdomen, {
      tool: 'retractor',
      target: { kind: 'wound' },
    });
    expect(state.retracted).toBe(true);
    expect(completedSteps(events)).toEqual(['retract_wound']);
  });

  it('closes the wound only after the appendix is removed', () => {
    const early = resolveInteraction(openAbdomen, {
      tool: 'needle_holder',
      target: { kind: 'wound' },
    });
    expect(types(early.events)).toEqual(['hint']);

    const done = resolveInteraction(
      { ...openAbdomen, appendixExcised: true },
      { tool: 'needle_holder', target: { kind: 'wound' } },
    );
    expect(done.state.woundClosed).toBe(true);
    expect(types(done.events)).toContain('all_bleeds_stopped');
    expect(completedSteps(done.events)).toEqual(['close_layers']);
  });

  it('applies gauze pressure on any target', () => {
    const { events } = resolveInteraction(openAbdomen, {
      tool: 'gauze',
      target: { kind: 'organ', organ: 'cecum' },
    });
    expect(types(events)).toEqual(['gauze_applied']);
  });
});

describe('procedureRules — assist', () => {
  it('performs the mesoappendix step correctly (clamp, then divide) with no error', () => {
    const { state, events } = assistStep(openAbdomen, 'clamp_divide_mesoappendix');
    expect(errorCodes(events)).toEqual([]);
    expect(state).toMatchObject({ mesoappendixClamped: true, mesoappendixDivided: true });
    expect(completedSteps(events)).toEqual(['clamp_divide_mesoappendix']);
    expect(events).toContainEqual({ type: 'step_assisted', stepId: 'clamp_divide_mesoappendix' });
  });

  it('opens every remaining wall layer for the wall step', () => {
    const skinOpen = { ...initialProcedureState(), openedWallLayers: 1, wallCutProgress: [1, 0, 0, 0, 0] };
    const { state, events } = assistStep(skinOpen, 'open_wall_layers');
    expect(state.openedWallLayers).toBe(5);
    expect(events.filter((e) => e.type === 'wall_layer_opened')).toHaveLength(4);
  });

  it('ligates then excises the appendix base with no stump error', () => {
    const { state, events } = assistStep(
      { ...openAbdomen, appendixDelivered: true },
      'ligate_excise_base',
    );
    expect(errorCodes(events)).toEqual([]);
    expect(state).toMatchObject({ baseLigated: true, appendixExcised: true });
  });
});

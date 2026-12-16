import { beforeEach, describe, expect, it } from 'vitest';
import { PROCEDURE_STEPS } from '@/features/simulator/procedureConfig';
import { useSimulatorStore } from './simulatorStore';

describe('useSimulatorStore', () => {
  beforeEach(() => {
    useSimulatorStore.getState().resetSession();
  });

  it('starts cleanly, tracks ordered step progression, and evaluates debrief', () => {
    const store = useSimulatorStore.getState();
    store.setBriefingOptions({ caseSeverity: 'uncomplicated', antibioticGiven: true });
    store.startSession();
    expect(useSimulatorStore.getState().phase).toBe('active');

    for (const step of PROCEDURE_STEPS) {
      useSimulatorStore.getState().completeStep(step.id);
    }
    const debrief = useSimulatorStore.getState().finishSession();
    expect(useSimulatorStore.getState().phase).toBe('debrief');
    expect(debrief.scenarioOutcome).toBe('uncomplicated_completion');
    expect(debrief.overallScore).toBeGreaterThanOrEqual(90);
  });

  /** Opens all 5 wall layers with deliberate (keyboard) scalpel incisions. */
  function openAbdomenWithScalpel() {
    for (let layer = 0; layer < 5; layer += 1) {
      useSimulatorStore.getState().dispatchInteraction({
        tool: 'scalpel',
        target: { kind: 'wall', layerIndex: layer },
      });
    }
  }

  it('records the error and active bleed when the unligated artery is cut', () => {
    useSimulatorStore.getState().startSession();
    openAbdomenWithScalpel();

    const events = useSimulatorStore.getState().dispatchInteraction({
      tool: 'scalpel',
      target: { kind: 'organ', organ: 'appendicular_artery' },
    });

    const s = useSimulatorStore.getState();
    expect(events.map((e) => e.type)).toContain('bleed_started');
    expect(s.procedure.arteryBleeding).toBe(true);
    expect(s.errors.map((e) => e.code)).toEqual(['unligated_artery_cut']);
    expect(s.completedStepIds).toEqual(['skin_incision', 'open_wall_layers']);
  });

  it('shows a hint, not an action, when a deep structure is touched through a closed wall', () => {
    useSimulatorStore.getState().startSession();
    useSimulatorStore.getState().dispatchInteraction({
      tool: 'clamp',
      target: { kind: 'organ', organ: 'appendicular_artery' },
    });
    const s = useSimulatorStore.getState();
    expect(s.procedure.arteryClamped).toBe(false);
    expect(s.eventLog[0]).toMatchObject({ kind: 'hint' });
  });

  it('withholds all credit when the assist button performed every step', () => {
    useSimulatorStore.getState().startSession();
    for (let i = 0; i < PROCEDURE_STEPS.length; i += 1) {
      useSimulatorStore.getState().assistCurrentStep();
    }
    const s = useSimulatorStore.getState();
    expect(s.completedStepIds).toHaveLength(8);
    expect(s.assistedStepIds).toHaveLength(8);

    const debrief = s.finishSession();
    expect(debrief.assistedSteps).toBe(8);
    expect(debrief.overallScore).toBe(0);
  });

  it('records skipped antibiotic warning when unchecked in briefing', () => {
    useSimulatorStore.getState().setBriefingOptions({ antibioticGiven: false });
    useSimulatorStore.getState().startSession();
    expect(useSimulatorStore.getState().errors.some((e) => e.code === 'skipped_antibiotic')).toBe(
      true,
    );
  });
});

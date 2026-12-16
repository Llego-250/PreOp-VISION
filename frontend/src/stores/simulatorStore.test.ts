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

  it('records skipped antibiotic warning when unchecked in briefing', () => {
    useSimulatorStore.getState().setBriefingOptions({ antibioticGiven: false });
    useSimulatorStore.getState().startSession();
    expect(useSimulatorStore.getState().errors.some((e) => e.code === 'skipped_antibiotic')).toBe(
      true,
    );
  });
});

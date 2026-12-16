import { describe, expect, it } from 'vitest';
import { evaluateRun, MotionTracker } from './scoringEngine';

describe('scoringEngine', () => {
  it('gives a high formative score and uncomplicated_completion on a clean 8-step run', () => {
    const res = evaluateRun({
      completedSteps: 8,
      stepsInOrder: true,
      antibioticGiven: true,
      durationSeconds: 165,
      bloodLossMl: 45,
      peakAtlsClass: 1,
      finalStatus: 'stable',
      activeBleedCount: 0,
      errors: [],
      motion: {
        pathLengthM: 2.1,
        movementCount: 30,
        idleSeconds: 10,
        smoothnessScore: 88,
        toolSwitches: 8,
      },
    });
    expect(res.overallScore).toBeGreaterThanOrEqual(95);
    expect(res.scenarioOutcome).toBe('uncomplicated_completion');
    expect(res.complicationFlags).toHaveLength(0);
  });

  it('flags critical_event and lowers safety/outcome on uncontrolled arterial bleed', () => {
    const res = evaluateRun({
      completedSteps: 6,
      stepsInOrder: false,
      antibioticGiven: false,
      durationSeconds: 320,
      bloodLossMl: 1650,
      peakAtlsClass: 3,
      finalStatus: 'shock',
      activeBleedCount: 1,
      errors: [
        {
          id: 'err-1',
          code: 'unligated_artery_cut',
          severity: 'critical',
          timestampSec: 95,
          title: 'Appendicular artery divided before ligation',
          whyItMatters: 'Causes brisk haemorrhage until clamped and ligated.',
          penaltyPoints: 30,
        },
      ],
      motion: {
        pathLengthM: 5.5,
        movementCount: 90,
        idleSeconds: 45,
        smoothnessScore: 60,
        toolSwitches: 18,
      },
    });
    expect(res.scenarioOutcome).toBe('critical_event');
    expect(res.subscores.safety).toBeLessThanOrEqual(45);
    expect(res.complicationFlags.length).toBeGreaterThanOrEqual(2);
  });

  describe('assisted steps (step done by the assist button)', () => {
    const cleanRun = {
      completedSteps: 8,
      stepsInOrder: true,
      antibioticGiven: true,
      durationSeconds: 165,
      bloodLossMl: 45,
      peakAtlsClass: 1 as const,
      finalStatus: 'stable' as const,
      activeBleedCount: 0,
      errors: [],
      motion: {
        pathLengthM: 2.1,
        movementCount: 30,
        idleSeconds: 10,
        smoothnessScore: 88,
        toolSwitches: 8,
      },
    };

    it('removes one eighth of the score for each of 8 steps the assist button performed', () => {
      // Unassisted: 100*.35 + 100*.25 + 100*.15 + 88*.10 + 100*.15 = 98.8 → ×6/8 = 74.1
      const res = evaluateRun({ ...cleanRun, assistedSteps: 2 });
      expect(res.overallScore).toBe(74);
      expect(res.assistedSteps).toBe(2);
    });

    it('scores zero when every step was performed by the assist button', () => {
      const res = evaluateRun({ ...cleanRun, assistedSteps: 8 });
      expect(res.overallScore).toBe(0);
    });
  });

  it('does not award dexterity or path credit when no hand/pointer movement was measured', () => {
    // Keyboard-only run: dexterity excluded, efficiency = time only, weights renormalised.
    const res = evaluateRun({
      completedSteps: 8,
      stepsInOrder: true,
      antibioticGiven: true,
      durationSeconds: 165,
      bloodLossMl: 65 + 500, // 500 mL over benchmark → outcome 100 - 30 - 0 = 70
      peakAtlsClass: 2, // −18 → outcome 52
      finalStatus: 'compensating',
      activeBleedCount: 0,
      errors: [],
      motion: {
        pathLengthM: 0,
        movementCount: 0,
        idleSeconds: 165,
        smoothnessScore: null,
        toolSwitches: 8,
      },
    });
    expect(res.subscores.dexterity).toBeNull();
    expect(res.subscores.outcome).toBe(52);
    // (35 + 25 + 15 + 52*.15) / .9 = (75 + 7.8) / .9 = 92.0
    expect(res.overallScore).toBe(92);
  });

  it('reports no smoothness when the tracked tool never moved', () => {
    const tracker = new MotionTracker();
    tracker.sample(0, 0, 0, 0.1);
    tracker.sample(0, 0, 0, 0.1);
    expect(tracker.snapshot().smoothnessScore).toBeNull();
  });

  it('tracks path length and movement segments in MotionTracker', () => {
    const tracker = new MotionTracker();
    tracker.sample(0, 0, 0, 0.1);
    tracker.sample(0.05, 0, 0, 0.1);
    tracker.sample(0.1, 0, 0, 0.1);
    tracker.sample(0.1, 0, 0, 0.2); // idle
    tracker.recordToolSwitch();
    const m = tracker.snapshot();
    expect(m.pathLengthM).toBeCloseTo(0.1, 2);
    expect(m.movementCount).toBe(1);
    expect(m.idleSeconds).toBeCloseTo(0.2, 1);
    expect(m.toolSwitches).toBe(1);
  });
});

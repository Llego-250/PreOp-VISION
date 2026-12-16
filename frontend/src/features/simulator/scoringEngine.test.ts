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

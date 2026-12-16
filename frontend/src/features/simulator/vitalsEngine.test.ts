import { describe, expect, it } from 'vitest';
import { AtlsVitalsEngine, computeAtlsTargets } from './vitalsEngine';

describe('AtlsVitalsEngine', () => {
  it('maps blood loss percentage cleanly across ATLS Classes I-IV', () => {
    expect(computeAtlsTargets(5).atlsClass).toBe(1);
    expect(computeAtlsTargets(5).status).toBe('stable');

    expect(computeAtlsTargets(22).atlsClass).toBe(2);
    expect(computeAtlsTargets(22).status).toBe('compensating');

    expect(computeAtlsTargets(34).atlsClass).toBe(3);
    expect(computeAtlsTargets(34).status).toBe('shock');

    expect(computeAtlsTargets(44).atlsClass).toBe(4);
    expect(computeAtlsTargets(44).status).toBe('critical');
    // SpO2 stays near normal through Class III (teaches SpO2 is not an early bleed marker)
    expect(computeAtlsTargets(32).spo2).toBeGreaterThanOrEqual(96);
  });

  it('raises HR and lowers SBP under unligated arterial haemorrhage and stops when clamped', () => {
    const engine = new AtlsVitalsEngine();
    engine.addBleed('appendicular_artery', 'Unligated appendicular artery', 600);
    // Simulate 100 seconds (1,000 mL lost -> 20% = ATLS Class II)
    for (let i = 0; i < 100; i += 1) {
      engine.step(1);
    }
    const mid = engine.snapshot();
    expect(mid.bloodLossMl).toBeGreaterThanOrEqual(980);
    expect(mid.atlsClass).toBe(2);
    expect(mid.hr).toBeGreaterThan(95);

    // Clamp stops further loss
    engine.stopBleed('appendicular_artery');
    const lossAtClamp = engine.snapshot().bloodLossMl;
    engine.step(5);
    expect(engine.snapshot().bloodLossMl).toBe(lossAtClamp);
    expect(engine.snapshot().totalBleedRateMlPerMin).toBe(0);
  });

  it('halves active bleed rate when gauze pressure is applied', () => {
    const engine = new AtlsVitalsEngine();
    engine.addBleed('meso', 'Mesoappendix ooze', 60);
    expect(engine.snapshot().totalBleedRateMlPerMin).toBe(60);
    engine.applyGauzePressure();
    expect(engine.snapshot().totalBleedRateMlPerMin).toBe(30);
  });
});

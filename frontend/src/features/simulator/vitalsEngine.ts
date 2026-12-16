import type { PatientStatus } from './procedureConfig';

export interface ActiveBleed {
  id: string;
  label: string;
  rateMlPerMin: number;
  gauzeDamped: boolean;
}

export interface VitalsSnapshot {
  hr: number;
  sbp: number;
  dbp: number;
  map: number;
  spo2: number;
  bloodLossMl: number;
  bloodLossPct: number;
  atlsClass: 1 | 2 | 3 | 4;
  peakAtlsClass: 1 | 2 | 3 | 4;
  status: PatientStatus;
  totalBleedRateMlPerMin: number;
  activeBleeds: ActiveBleed[];
}

export interface VitalsSparkPoint {
  tSec: number;
  hr: number;
  sbp: number;
  eblMl: number;
}

export const REFERENCE_BLOOD_VOLUME_ML = 5000;

interface AtlsTargets {
  atlsClass: 1 | 2 | 3 | 4;
  status: PatientStatus;
  hr: number;
  sbp: number;
  dbp: number;
  spo2: number;
}

/**
 * Computes ATLS haemorrhage target vitals from cumulative simulated blood loss percentage.
 * SpO2 remains near-normal (96-99%) until Class IV shock, reflecting clinical & Pulse Engine data.
 */
export function computeAtlsTargets(lossPct: number): AtlsTargets {
  const clamped = Math.max(0, Math.min(60, lossPct));
  if (clamped < 15) {
    const f = clamped / 15;
    return {
      atlsClass: 1,
      status: 'stable',
      hr: 76 + f * 18,
      sbp: 120 - f * 2,
      dbp: 78 + f * 2,
      spo2: 99,
    };
  }
  if (clamped < 30) {
    const f = (clamped - 15) / 15;
    return {
      atlsClass: 2,
      status: 'compensating',
      hr: 100 + f * 20,
      sbp: 118 - f * 10,
      dbp: 80 + f * 6,
      spo2: 98.5 - f * 0.5,
    };
  }
  if (clamped < 40) {
    const f = (clamped - 30) / 10;
    return {
      atlsClass: 3,
      status: 'shock',
      hr: 120 + f * 20,
      sbp: 104 - f * 22,
      dbp: 74 - f * 16,
      spo2: 98 - f * 1.2,
    };
  }
  const f = Math.min(1, (clamped - 40) / 15);
  return {
    atlsClass: 4,
    status: 'critical',
    hr: 142 + f * 18,
    sbp: 80 - f * 18,
    dbp: 54 - f * 14,
    spo2: 96.5 - f * 3.5,
  };
}

/**
 * Deterministic browser-side ATLS haemorrhage physiology engine.
 * Runs in O(1) per tick with first-order lag so vitals changes are smooth, readable, and unit-testable.
 */
export class AtlsVitalsEngine {
  private hr = 76;
  private sbp = 120;
  private dbp = 78;
  private spo2 = 99;
  private bloodLossMl = 0;
  private peakAtlsClass: 1 | 2 | 3 | 4 = 1;
  private elapsedSec = 0;
  private readonly bleeds = new Map<string, ActiveBleed>();
  private readonly history: VitalsSparkPoint[] = [{ tSec: 0, hr: 76, sbp: 120, eblMl: 0 }];
  private lastHistorySec = 0;

  /** Time constant (s) for physiological baroreceptor lag. */
  private readonly lagTauSec = 18;

  reset(): void {
    this.hr = 76;
    this.sbp = 120;
    this.dbp = 78;
    this.spo2 = 99;
    this.bloodLossMl = 0;
    this.peakAtlsClass = 1;
    this.elapsedSec = 0;
    this.bleeds.clear();
    this.history.length = 0;
    this.history.push({ tSec: 0, hr: 76, sbp: 120, eblMl: 0 });
    this.lastHistorySec = 0;
  }

  addBleed(id: string, label: string, rateMlPerMin: number): void {
    if (rateMlPerMin <= 0) return;
    this.bleeds.set(id, { id, label, rateMlPerMin, gauzeDamped: false });
  }

  stopBleed(id: string): boolean {
    return this.bleeds.delete(id);
  }

  stopAllBleeds(): void {
    this.bleeds.clear();
  }

  applyGauzePressure(): number {
    let damped = 0;
    for (const bleed of this.bleeds.values()) {
      if (!bleed.gauzeDamped) {
        bleed.gauzeDamped = true;
        damped += 1;
      }
    }
    return damped;
  }

  addInstantBloodLoss(ml: number): void {
    if (ml > 0) this.bloodLossMl = Math.min(REFERENCE_BLOOD_VOLUME_ML * 0.65, this.bloodLossMl + ml);
  }

  /** Advance physiological simulation by dtSec (seconds). */
  step(dtSec: number): VitalsSnapshot {
    const dt = Math.max(0, Math.min(dtSec, 5));
    this.elapsedSec += dt;

    let totalRate = 0;
    for (const b of this.bleeds.values()) {
      totalRate += b.gauzeDamped ? b.rateMlPerMin * 0.5 : b.rateMlPerMin;
    }

    // Scale active haemorrhage smoothly: mL/min -> mL/sec
    this.bloodLossMl = Math.min(
      REFERENCE_BLOOD_VOLUME_ML * 0.65,
      this.bloodLossMl + (totalRate / 60) * dt,
    );

    const lossPct = (this.bloodLossMl / REFERENCE_BLOOD_VOLUME_ML) * 100;
    const targets = computeAtlsTargets(lossPct);
    if (targets.atlsClass > this.peakAtlsClass) {
      this.peakAtlsClass = targets.atlsClass;
    }

    // First-order exponential lag toward target physiological curve
    const alpha = 1 - Math.exp(-dt / this.lagTauSec);
    this.hr += (targets.hr - this.hr) * alpha;
    this.sbp += (targets.sbp - this.sbp) * alpha;
    this.dbp += (targets.dbp - this.dbp) * alpha;
    this.spo2 += (targets.spo2 - this.spo2) * alpha;

    if (this.elapsedSec - this.lastHistorySec >= 2.0) {
      this.lastHistorySec = this.elapsedSec;
      this.history.push({
        tSec: Math.round(this.elapsedSec),
        hr: Math.round(this.hr),
        sbp: Math.round(this.sbp),
        eblMl: Math.round(this.bloodLossMl),
      });
      if (this.history.length > 90) this.history.shift();
    }

    return this.snapshot();
  }

  getHistory(): VitalsSparkPoint[] {
    return [...this.history];
  }

  snapshot(): VitalsSnapshot {
    const lossPct = (this.bloodLossMl / REFERENCE_BLOOD_VOLUME_ML) * 100;
    const targets = computeAtlsTargets(lossPct);
    const activeBleeds = [...this.bleeds.values()].map((b) => ({ ...b }));
    const totalRate = activeBleeds.reduce(
      (sum, b) => sum + (b.gauzeDamped ? b.rateMlPerMin * 0.5 : b.rateMlPerMin),
      0,
    );
    const sbp = Math.round(this.sbp);
    const dbp = Math.round(this.dbp);
    return {
      hr: Math.round(this.hr),
      sbp,
      dbp,
      map: Math.round((sbp + 2 * dbp) / 3),
      spo2: Math.round(this.spo2),
      bloodLossMl: Math.round(this.bloodLossMl),
      bloodLossPct: +lossPct.toFixed(1),
      atlsClass: targets.atlsClass,
      peakAtlsClass: this.peakAtlsClass,
      status: targets.status,
      totalBleedRateMlPerMin: Math.round(totalRate),
      activeBleeds,
    };
  }
}

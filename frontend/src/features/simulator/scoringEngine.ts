import {
  DEFAULT_REFERENCE_BENCHMARK,
  PROCEDURE_STEPS,
  type PatientStatus,
  type ScenarioOutcome,
} from './procedureConfig';

export type ErrorCode =
  | 'unligated_artery_cut'
  | 'unclamped_mesoappendix_cut'
  | 'cecal_injury'
  | 'ileal_injury'
  | 'missed_stump_ligation'
  | 'wrong_instrument'
  | 'off_target_incision'
  | 'skipped_antibiotic';

export type ErrorSeverity = 'warning' | 'critical';

export interface SimErrorEvent {
  id: string;
  code: ErrorCode;
  severity: ErrorSeverity;
  timestampSec: number;
  title: string;
  whyItMatters: string;
  penaltyPoints: number;
}

export interface MotionMetrics {
  pathLengthM: number;
  movementCount: number;
  idleSeconds: number;
  /** 0–100, or null when the tracked tool never moved (keyboard-only or fully assisted run). */
  smoothnessScore: number | null;
  toolSwitches: number;
}

export interface HeidelbergSubscores {
  safety: number;
  procedure: number;
  efficiency: number;
  /** null = not measured (no hand/pointer movement was tracked). */
  dexterity: number | null;
  outcome: number;
}

export interface DebriefEvaluation {
  overallScore: number;
  subscores: HeidelbergSubscores;
  scenarioOutcome: ScenarioOutcome;
  outcomeSummary: string;
  complicationFlags: string[];
  /** Steps the assist button performed for the trainee; each removes 1/totalSteps of the score. */
  assistedSteps: number;
}

export interface ReferenceBenchmark {
  source: string;
  overallScore: number;
  durationSeconds: number;
  pathLengthM: number;
  movementCount: number;
  maxBloodLossMl: number;
  criticalErrors: number;
}

/**
 * Lightweight ICSAD-inspired motion tracker (path length, movement count, idle time, smoothness).
 * Formative only — consumer webcam/mouse inputs are not validated clinical motion trackers.
 */
export class MotionTracker {
  private lastX = 0;
  private lastY = 0;
  private lastZ = 0;
  private hasLast = false;
  private lastSpeed = 0;
  private moving = false;
  private pathLengthM = 0;
  private movementCount = 0;
  private idleSeconds = 0;
  private jerkSum = 0;
  private jerkSamples = 0;
  private toolSwitches = 0;

  reset(): void {
    this.hasLast = false;
    this.lastSpeed = 0;
    this.moving = false;
    this.pathLengthM = 0;
    this.movementCount = 0;
    this.idleSeconds = 0;
    this.jerkSum = 0;
    this.jerkSamples = 0;
    this.toolSwitches = 0;
  }

  recordToolSwitch(): void {
    this.toolSwitches += 1;
  }

  sample(x: number, y: number, z: number, dtSec: number): void {
    if (dtSec <= 0.001) return;
    if (!this.hasLast) {
      this.lastX = x;
      this.lastY = y;
      this.lastZ = z;
      this.hasLast = true;
      return;
    }
    const dist = Math.hypot(x - this.lastX, y - this.lastY, z - this.lastZ);
    this.lastX = x;
    this.lastY = y;
    this.lastZ = z;

    if (dist > 0.0004 && dist < 0.25) {
      this.pathLengthM += dist;
    }

    const speed = dist / dtSec;
    const isMovingNow = speed > 0.015;
    if (isMovingNow && !this.moving) {
      this.movementCount += 1;
    }
    if (!isMovingNow) {
      this.idleSeconds += Math.min(dtSec, 0.5);
    }
    this.moving = isMovingNow;

    const accelMag = Math.abs(speed - this.lastSpeed) / dtSec;
    this.lastSpeed = speed;
    if (isMovingNow) {
      this.jerkSum += Math.min(accelMag, 20);
      this.jerkSamples += 1;
    }
  }

  snapshot(): MotionMetrics {
    const smoothness =
      this.jerkSamples > 0
        ? Math.round(Math.max(35, Math.min(100, 100 - (this.jerkSum / this.jerkSamples) * 4.5)))
        : null;
    return {
      pathLengthM: +this.pathLengthM.toFixed(2),
      movementCount: this.movementCount,
      idleSeconds: +this.idleSeconds.toFixed(1),
      smoothnessScore: smoothness,
      toolSwitches: this.toolSwitches,
    };
  }
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/**
 * Computes a formative 0-100 score modelled on the Heidelberg VR Score's 5 domains:
 * Safety (35%), Procedure (25%), Efficiency (15%), Dexterity (10%), Outcome (15%).
 * Outputs a categorical ScenarioOutcome — NEVER a patient survival probability.
 */
export function evaluateRun(params: {
  completedSteps: number;
  totalSteps?: number;
  stepsInOrder: boolean;
  antibioticGiven: boolean;
  durationSeconds: number;
  bloodLossMl: number;
  peakAtlsClass: 1 | 2 | 3 | 4;
  finalStatus: PatientStatus;
  activeBleedCount: number;
  errors: SimErrorEvent[];
  motion: MotionMetrics;
  benchmark?: ReferenceBenchmark;
  /** Steps completed by the assist button rather than by the trainee. */
  assistedSteps?: number;
}): DebriefEvaluation {
  const totalSteps = params.totalSteps ?? PROCEDURE_STEPS.length;
  const bench = params.benchmark ?? DEFAULT_REFERENCE_BENCHMARK;
  const assistedSteps = Math.min(totalSteps, Math.max(0, params.assistedSteps ?? 0));
  // Motion domains are only scored when the tool actually moved (keyboard/assist runs have no path).
  const motionMeasured = params.motion.movementCount > 0 && params.motion.smoothnessScore !== null;

  // 1. Safety (35%): start at 100, subtract explicit error penalties
  const totalPenalty = params.errors.reduce((sum, e) => sum + e.penaltyPoints, 0);
  const safety = clamp100(100 - totalPenalty - (params.activeBleedCount > 0 ? 25 : 0));

  // 2. Procedure (25%): checklist completion + canonical order + pre-op antibiotic
  const completionPct = (params.completedSteps / Math.max(1, totalSteps)) * 85;
  const orderBonus = params.stepsInOrder ? 10 : 0;
  const abxBonus = params.antibioticGiven ? 5 : 0;
  const procedure = clamp100(completionPct + orderBonus + abxBonus);

  // 3. Efficiency (15%): duration and path length relative to reference benchmark
  const timeRatio = params.durationSeconds / Math.max(30, bench.durationSeconds);
  const timeScore = timeRatio <= 1.25 ? 100 : Math.max(30, 100 - (timeRatio - 1.25) * 45);
  const pathRatio = params.motion.pathLengthM / Math.max(0.5, bench.pathLengthM);
  const pathScore = pathRatio <= 1.5 ? 100 : Math.max(40, 100 - (pathRatio - 1.5) * 25);
  const efficiency = clamp100(motionMeasured ? timeScore * 0.65 + pathScore * 0.35 : timeScore);

  // 4. Dexterity (10%): formative path smoothness — not measured without movement
  const dexterity = motionMeasured ? clamp100(params.motion.smoothnessScore ?? 0) : null;

  // 5. Outcome (15%): simulated blood loss and haemodynamic stability
  const lossPenalty = Math.max(0, (params.bloodLossMl - bench.maxBloodLossMl) * 0.06);
  const classPenalty = (params.peakAtlsClass - 1) * 18;
  const outcome = clamp100(100 - lossPenalty - classPenalty - (params.activeBleedCount > 0 ? 30 : 0));

  const weighted =
    safety * 0.35 + procedure * 0.25 + efficiency * 0.15 + outcome * 0.15 + (dexterity ?? 0) * 0.1;
  const rawScore = dexterity === null ? weighted / 0.9 : weighted;
  // Credit only for steps the trainee performed: each assisted step removes 1/totalSteps.
  const overallScore = clamp100(rawScore * (1 - assistedSteps / Math.max(1, totalSteps)));

  // Categorical Scenario Outcome + complication flags (never a %)
  const complicationFlags: string[] = [];
  if (params.errors.some((e) => e.code === 'missed_stump_ligation')) {
    complicationFlags.push('Stump leak risk: appendix base was not ligated before division (WSES 4.11).');
  }
  if (params.errors.some((e) => e.code === 'cecal_injury' || e.code === 'ileal_injury')) {
    complicationFlags.push('Bowel wall injury / contamination risk: cecal or ileal contact requires inspection & repair.');
  }
  if (!params.antibioticGiven) {
    complicationFlags.push('Elevated SSI / abscess risk: pre-operative prophylactic antibiotic step was skipped (WSES 7.1).');
  }
  if (params.activeBleedCount > 0) {
    complicationFlags.push('Uncontrolled active haemorrhage present at end of scenario.');
  } else if (params.peakAtlsClass >= 3) {
    complicationFlags.push(
      `Significant intraoperative haemorrhage (ATLS Class ${params.peakAtlsClass}, ${params.bloodLossMl} mL simulated): in real surgery this would require resuscitation and possible transfusion.`,
    );
  }

  let scenarioOutcome: ScenarioOutcome = 'uncomplicated_completion';
  let outcomeSummary = 'Simulated patient remained haemodynamically STABLE with all critical safety steps completed.';

  if (params.activeBleedCount > 0 || params.peakAtlsClass >= 3 || params.finalStatus === 'critical') {
    scenarioOutcome = 'critical_event';
    outcomeSummary =
      params.activeBleedCount > 0
        ? `CRITICAL EVENT in scenario: active bleeding remained uncontrolled at procedure end (${params.bloodLossMl} mL simulated EBL).`
        : `CRITICAL EVENT in scenario: simulated haemorrhagic shock (ATLS Class ${params.peakAtlsClass}, ${params.bloodLossMl} mL EBL) occurred before bleeding was controlled.`;
  } else if (
    complicationFlags.length > 0 ||
    params.errors.some((e) => e.severity === 'critical') ||
    params.completedSteps < totalSteps
  ) {
    scenarioOutcome = 'complication_flag';
    outcomeSummary =
      params.completedSteps < totalSteps
        ? `Scenario ended early (${params.completedSteps}/${totalSteps} steps completed); review flagged errors below.`
        : 'Scenario completed with one or more flagged complication risks — review clinical notes below.';
  }

  return {
    overallScore,
    subscores: { safety, procedure, efficiency, dexterity, outcome },
    scenarioOutcome,
    outcomeSummary,
    complicationFlags,
    assistedSteps,
  };
}

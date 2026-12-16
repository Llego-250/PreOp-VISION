/**
 * SimulatorStore — serializable Zustand state for the Open Appendectomy simulator (ADR 0001).
 * NEVER stores Three.js Object3D / Mesh / Material / CanvasTexture instances.
 */
import { create } from 'zustand';
import {
  PROCEDURE_STEPS,
  type CaseSeverity,
  type InputMode,
  type InstrumentId,
} from '@/features/simulator/procedureConfig';
import {
  evaluateRun,
  type DebriefEvaluation,
  type ErrorCode,
  type ErrorSeverity,
  type MotionMetrics,
  type ReferenceBenchmark,
  type SimErrorEvent,
} from '@/features/simulator/scoringEngine';
import type { VitalsSnapshot, VitalsSparkPoint } from '@/features/simulator/vitalsEngine';

export type SimulatorPhase = 'briefing' | 'active' | 'debrief';

export interface EventLogEntry {
  id: string;
  timestampSec: number;
  kind: 'step' | 'warning' | 'error' | 'vitals';
  message: string;
}

export interface SimulatorState {
  phase: SimulatorPhase;
  caseSeverity: CaseSeverity;
  inputMode: InputMode;
  antibioticGiven: boolean;
  activeTool: InstrumentId;
  currentStepIndex: number;
  completedStepIds: string[];
  stepsInOrder: boolean;

  /** Progressive wall layers opened: 0 = skin intact .. 5 = peritoneum incised. */
  openedWallLayers: number;
  retractionAmount: number;
  appendixDelivered: boolean;
  mesoappendixClamped: boolean;
  mesoappendixDivided: boolean;
  arteryClamped: boolean;
  arteryLigated: boolean;
  arteryBleeding: boolean;
  baseLigated: boolean;
  appendixExcised: boolean;
  closureProgress: number;

  elapsedSec: number;
  vitals: VitalsSnapshot;
  sparkline: VitalsSparkPoint[];
  errors: SimErrorEvent[];
  eventLog: EventLogEntry[];
  motion: MotionMetrics;
  debrief: DebriefEvaluation | null;
  runSaved: boolean;

  // Actions
  setBriefingOptions: (patch: {
    caseSeverity?: CaseSeverity;
    inputMode?: InputMode;
    antibioticGiven?: boolean;
  }) => void;
  startSession: () => void;
  resetSession: () => void;
  selectTool: (tool: InstrumentId) => void;
  setWallLayerOpened: (layerCount: number) => void;
  setRetractionAmount: (amount: number) => void;
  setAnatomicalFlag: (
    flag:
      | 'appendixDelivered'
      | 'mesoappendixClamped'
      | 'mesoappendixDivided'
      | 'arteryClamped'
      | 'arteryLigated'
      | 'arteryBleeding'
      | 'baseLigated'
      | 'appendixExcised',
    value: boolean,
  ) => void;
  setClosureProgress: (pct: number) => void;
  completeStep: (stepId: string, message?: string) => void;
  recordError: (err: {
    code: ErrorCode;
    severity: ErrorSeverity;
    title: string;
    whyItMatters: string;
    penaltyPoints: number;
  }) => void;
  appendLog: (kind: EventLogEntry['kind'], message: string) => void;
  syncTelemetry: (
    elapsedSec: number,
    vitals: VitalsSnapshot,
    sparkline: VitalsSparkPoint[],
    motion: MotionMetrics,
  ) => void;
  finishSession: (benchmark?: ReferenceBenchmark) => DebriefEvaluation;
  markRunSaved: () => void;
}

const INITIAL_VITALS: VitalsSnapshot = {
  hr: 76,
  sbp: 120,
  dbp: 78,
  map: 92,
  spo2: 99,
  bloodLossMl: 0,
  bloodLossPct: 0,
  atlsClass: 1,
  peakAtlsClass: 1,
  status: 'stable',
  totalBleedRateMlPerMin: 0,
  activeBleeds: [],
};

const INITIAL_MOTION: MotionMetrics = {
  pathLengthM: 0,
  movementCount: 0,
  idleSeconds: 0,
  smoothnessScore: 100,
  toolSwitches: 0,
};

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${++seq}`;

function initialSessionData() {
  return {
    activeTool: 'scalpel' as InstrumentId,
    currentStepIndex: 0,
    completedStepIds: [] as string[],
    stepsInOrder: true,
    openedWallLayers: 0,
    retractionAmount: 0,
    appendixDelivered: false,
    mesoappendixClamped: false,
    mesoappendixDivided: false,
    arteryClamped: false,
    arteryLigated: false,
    arteryBleeding: false,
    baseLigated: false,
    appendixExcised: false,
    closureProgress: 0,
    elapsedSec: 0,
    vitals: { ...INITIAL_VITALS, activeBleeds: [] },
    sparkline: [{ tSec: 0, hr: 76, sbp: 120, eblMl: 0 }],
    errors: [] as SimErrorEvent[],
    eventLog: [] as EventLogEntry[],
    motion: { ...INITIAL_MOTION },
    debrief: null as DebriefEvaluation | null,
    runSaved: false,
  };
}

export const useSimulatorStore = create<SimulatorState>((set, get) => ({
  phase: 'briefing',
  caseSeverity: 'uncomplicated',
  inputMode: 'mouse',
  antibioticGiven: true,
  ...initialSessionData(),

  setBriefingOptions: (patch) => set(patch),

  startSession: () => {
    const { antibioticGiven, caseSeverity } = get();
    const base = initialSessionData();
    const startLogs: EventLogEntry[] = [
      {
        id: nextId('log'),
        timestampSec: 0,
        kind: 'step',
        message: `Scenario started (${caseSeverity} acute appendicitis). Educational simulation on generic reference anatomy.`,
      },
    ];
    const startErrors: SimErrorEvent[] = [];
    if (!antibioticGiven) {
      startErrors.push({
        id: nextId('err'),
        code: 'skipped_antibiotic',
        severity: 'warning',
        timestampSec: 0,
        title: 'Pre-operative prophylactic antibiotic skipped',
        whyItMatters:
          'WSES 2020 Statement 7.1 recommends a single broad-spectrum pre-operative dose 0–60 min before incision to reduce SSI and abscess.',
        penaltyPoints: 8,
      });
      startLogs.push({
        id: nextId('log'),
        timestampSec: 0,
        kind: 'warning',
        message: 'Pre-op prophylactic antibiotic omitted — SSI/abscess risk flag noted.',
      });
    }
    set({
      phase: 'active',
      ...base,
      errors: startErrors,
      eventLog: startLogs,
    });
  },

  resetSession: () =>
    set({
      phase: 'briefing',
      ...initialSessionData(),
    }),

  selectTool: (tool) => set({ activeTool: tool }),

  setWallLayerOpened: (layerCount) =>
    set((s) => ({ openedWallLayers: Math.max(s.openedWallLayers, Math.min(5, layerCount)) })),

  setRetractionAmount: (amount) =>
    set({ retractionAmount: Math.max(0, Math.min(1, amount)) }),

  setAnatomicalFlag: (flag, value) => set({ [flag]: value } as Partial<SimulatorState>),

  setClosureProgress: (pct) => set({ closureProgress: Math.max(0, Math.min(1, pct)) }),

  completeStep: (stepId, message) => {
    const s = get();
    if (s.completedStepIds.includes(stepId)) return;
    const stepIndex = PROCEDURE_STEPS.findIndex((st) => st.id === stepId);
    const inOrder = s.stepsInOrder && stepIndex === s.completedStepIds.length;
    const nextCompleted = [...s.completedStepIds, stepId];
    const nextIndex = Math.min(
      PROCEDURE_STEPS.length - 1,
      PROCEDURE_STEPS.findIndex((st) => !nextCompleted.includes(st.id)),
    );
    const step = PROCEDURE_STEPS[stepIndex];
    set({
      completedStepIds: nextCompleted,
      stepsInOrder: inOrder,
      currentStepIndex: nextIndex === -1 ? PROCEDURE_STEPS.length - 1 : nextIndex,
      eventLog: [
        {
          id: nextId('log'),
          timestampSec: Math.round(s.elapsedSec),
          kind: 'step' as const,
          message: message ?? `Completed step ${stepIndex + 1}: ${step?.title ?? stepId}.`,
        },
        ...s.eventLog,
      ].slice(0, 60),
    });
  },

  recordError: (err) => {
    const s = get();
    // Deduplicate rapid repeated triggers of the same code within 4 seconds
    const recentDup = s.errors.some(
      (existing) => existing.code === err.code && Math.abs(s.elapsedSec - existing.timestampSec) < 4,
    );
    if (recentDup) return;
    const event: SimErrorEvent = {
      id: nextId('err'),
      timestampSec: Math.round(s.elapsedSec),
      ...err,
    };
    set({
      errors: [event, ...s.errors],
      eventLog: [
        {
          id: nextId('log'),
          timestampSec: Math.round(s.elapsedSec),
          kind: (err.severity === 'critical' ? 'error' : 'warning') as EventLogEntry['kind'],
          message: `${err.title} — ${err.whyItMatters}`,
        },
        ...s.eventLog,
      ].slice(0, 60),
    });
  },

  appendLog: (kind, message) =>
    set((s) => ({
      eventLog: [
        {
          id: nextId('log'),
          timestampSec: Math.round(s.elapsedSec),
          kind,
          message,
        },
        ...s.eventLog,
      ].slice(0, 60),
    })),

  syncTelemetry: (elapsedSec, vitals, sparkline, motion) =>
    set({ elapsedSec, vitals, sparkline, motion }),

  finishSession: (benchmark) => {
    const s = get();
    const evaluation = evaluateRun({
      completedSteps: s.completedStepIds.length,
      totalSteps: PROCEDURE_STEPS.length,
      stepsInOrder: s.stepsInOrder,
      antibioticGiven: s.antibioticGiven,
      durationSeconds: Math.max(1, s.elapsedSec),
      bloodLossMl: s.vitals.bloodLossMl,
      peakAtlsClass: s.vitals.peakAtlsClass,
      finalStatus: s.vitals.status,
      activeBleedCount: s.vitals.activeBleeds.length,
      errors: s.errors,
      motion: s.motion,
      benchmark,
    });
    set({ phase: 'debrief', debrief: evaluation });
    return evaluation;
  },

  markRunSaved: () => set({ runSaved: true }),
}));

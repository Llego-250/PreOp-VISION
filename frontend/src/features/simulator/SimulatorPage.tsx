import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Canvas, useFrame, useLoader, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Camera, Check, Flag, MousePointer, Play, RotateCcw } from 'lucide-react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  useSaveSimulationRun,
  useSimulationBenchmarks,
  useSimulationRuns,
} from '@/api/queries';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Eyebrow,
  Notice,
  PageTitle,
  ProgressBar,
  RadioCard,
  Segmented,
} from '@/components/ui';
import { detectGpuProfile, type GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { supportsWebGL2 } from '@/features/viewer/webgl';
import { useSimulatorStore } from '@/stores/simulatorStore';
import {
  APPENDECTOMY_ANCHORS,
  CASE_SEVERITY_INFO,
  CONFIG_VERSION,
  DEFAULT_REFERENCE_BENCHMARK,
  EDUCATIONAL_DISCLAIMER,
  INSTRUMENTS,
  PROCEDURE_STEPS,
  type CaseSeverity,
  type InputMode,
  type InstrumentId,
} from './procedureConfig';
import type { TrackedHandFrame } from './handGesture';
import { SimulatorSceneAdapter } from './SimulatorSceneAdapter';
import { VitalsMonitorPanel } from './VitalsMonitorPanel';
import { DebriefModal } from './DebriefModal';
import { WebcamHandTracker } from './WebcamHandTracker';
import styles from './Simulator.module.css';

function configureMeshopt(loader: GLTFLoader) {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

/** R3F scene wrapper mounting the imperative SimulatorSceneAdapter + MIT WebXR hand rig (ADR 0001). */
function AppendectomyFieldScene({
  preset,
  caseSeverity,
  adapterRef,
}: {
  preset: GpuQualityPreset;
  caseSeverity: CaseSeverity;
  adapterRef: React.MutableRefObject<SimulatorSceneAdapter | null>;
}) {
  const gltf = useLoader(GLTFLoader, APPENDECTOMY_ANCHORS.assetUri, configureMeshopt);
  const handGltf = useLoader(GLTFLoader, '/models/hands/right.glb');
  const draggingRef = useRef(false);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [adapter] = useState(
    () => new SimulatorSceneAdapter(gltf.scene, preset, caseSeverity, handGltf.scene),
  );

  useEffect(() => {
    adapterRef.current = adapter;
    return () => {
      if (adapterRef.current === adapter) adapterRef.current = null;
      adapter.dispose();
    };
  }, [adapter, adapterRef]);

  useEffect(() => {
    adapter.applyCaseSeverity(caseSeverity);
  }, [adapter, caseSeverity]);

  useFrame((_, delta) => {
    adapter.stepFrame(delta);
  });

  const onPointerInteract = (e: ThreeEvent<PointerEvent>, isMove: boolean) => {
    if (isMove && !draggingRef.current) {
      adapter.setPointerTarget(e.point, false);
      return;
    }
    e.stopPropagation();
    const meshName = e.object?.name ?? '';
    if (meshName) {
      adapter.handleMeshInteraction(
        meshName,
        e.point,
        e.uv ? { x: e.uv.x, y: e.uv.y } : undefined,
      );
    }
  };

  return (
    <>
      <ambientLight intensity={0.62} />
      <hemisphereLight args={['#fff8f7', '#d8cfd1', 0.65]} />
      <directionalLight
        position={[0.18, 0.55, 0.22]}
        intensity={1.9}
        castShadow={preset.enableShadows}
        shadow-mapSize-width={preset.shadowMapSize}
        shadow-mapSize-height={preset.shadowMapSize}
      />
      <directionalLight position={[-0.3, 0.35, -0.25]} intensity={0.45} />

      <primitive
        object={adapter.root}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          if (e.button !== 0) return;
          draggingRef.current = true;
          if (controlsRef.current) controlsRef.current.enabled = false;
          onPointerInteract(e, false);
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => onPointerInteract(e, true)}
        onPointerUp={() => {
          draggingRef.current = false;
          if (controlsRef.current) controlsRef.current.enabled = true;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
          if (controlsRef.current) controlsRef.current.enabled = true;
        }}
      />

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={0.14}
        maxDistance={0.48}
        maxPolarAngle={Math.PI * 0.48}
        target={[0, 0.025, 0]}
      />
    </>
  );
}

/**
 * Open Appendectomy Educational Surgical Simulator (/simulator, SRS v2.1).
 * Uses PreOp Vision's 3-column neumorphic Explorer layout (.pv-container, StatusNotch, raised Cards).
 */
export function SimulatorPage() {
  const [gpuProfile] = useState(detectGpuProfile);
  const [webgl] = useState(supportsWebGL2);
  const adapterRef = useRef<SimulatorSceneAdapter | null>(null);
  const [webcamStatus, setWebcamStatus] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const phase = useSimulatorStore((s) => s.phase);
  const caseSeverity = useSimulatorStore((s) => s.caseSeverity);
  const inputMode = useSimulatorStore((s) => s.inputMode);
  const antibioticGiven = useSimulatorStore((s) => s.antibioticGiven);
  const activeTool = useSimulatorStore((s) => s.activeTool);
  const currentStepIndex = useSimulatorStore((s) => s.currentStepIndex);
  const completedStepIds = useSimulatorStore((s) => s.completedStepIds);
  const arteryBleeding = useSimulatorStore((s) => s.arteryBleeding);

  const benchmarksQuery = useSimulationBenchmarks('open-appendectomy');
  const runsQuery = useSimulationRuns('open-appendectomy');
  const saveRunMutation = useSaveSimulationRun('open-appendectomy');

  const activeBenchmark = benchmarksQuery.data?.benchmark ?? DEFAULT_REFERENCE_BENCHMARK;
  const activeStep = PROCEDURE_STEPS[currentStepIndex] ?? PROCEDURE_STEPS[0]!;
  const progressPct = Math.round((completedStepIds.length / PROCEDURE_STEPS.length) * 100);

  const handleSelectTool = useCallback((tool: InstrumentId) => {
    useSimulatorStore.getState().selectTool(tool);
    adapterRef.current?.setTool(tool);
  }, []);

  useEffect(() => {
    if (phase !== 'active') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const tool = INSTRUMENTS.find((i) => i.hotkey === e.key);
      if (tool) handleSelectTool(tool.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleSelectTool]);

  const handleHandFrame = useCallback((frame: TrackedHandFrame) => {
    adapterRef.current?.applyWebcamHandFrame(frame);
  }, []);

  const handleStart = () => {
    setSaveError(null);
    adapterRef.current?.resetAllVisuals();
    useSimulatorStore.getState().startSession();
    adapterRef.current?.setTool('scalpel');
  };

  const handleReset = () => {
    setSaveError(null);
    adapterRef.current?.resetAllVisuals();
    useSimulatorStore.getState().resetSession();
  };

  const handlePerformActiveStep = () => {
    const step = PROCEDURE_STEPS[useSimulatorStore.getState().currentStepIndex];
    if (!step) return;
    const recommended = step.recommendedTools[0];
    if (recommended) handleSelectTool(recommended);

    if (adapterRef.current) {
      adapterRef.current.performStepAction(step.id);
    } else {
      useSimulatorStore.getState().completeStep(step.id);
    }
  };

  const handleFinish = () => {
    useSimulatorStore.getState().finishSession(activeBenchmark);
  };

  const handleSaveRun = () => {
    const s = useSimulatorStore.getState();
    if (!s.debrief) return;
    setSaveError(null);
    saveRunMutation.mutate(
      {
        procedureId: 'open-appendectomy',
        configVersion: CONFIG_VERSION,
        caseSeverity: s.caseSeverity,
        inputMode: s.inputMode,
        durationSeconds: +Math.max(1, s.elapsedSec).toFixed(1),
        completedSteps: s.completedStepIds.length,
        totalSteps: PROCEDURE_STEPS.length,
        stepsInOrder: s.stepsInOrder,
        antibioticGiven: s.antibioticGiven,
        estimatedBloodLossMl: s.vitals.bloodLossMl,
        peakAtlsClass: s.vitals.peakAtlsClass,
        finalSimulatedStatus: s.vitals.status,
        scenarioOutcome: s.debrief.scenarioOutcome,
        overallScore: s.debrief.overallScore,
        subscores: s.debrief.subscores,
        motionMetrics: { ...s.motion },
        criticalErrors: s.errors.map((e) => ({ ...e })),
        vitalsSummary: {
          hr: s.vitals.hr,
          sbp: s.vitals.sbp,
          dbp: s.vitals.dbp,
          map: s.vitals.map,
          spo2: s.vitals.spo2,
        },
      },
      {
        onSuccess: () => useSimulatorStore.getState().markRunSaved(),
        onError: () => setSaveError('Could not save training run right now. Please try again.'),
      },
    );
  };

  return (
    <div className="pv-container">
      <div className={styles.workspace}>
        {/* Top Status Notch — mirrors Explorer's StatusNotch */}
        <div className={styles.notchArea}>
          <div className={styles.notch} aria-label="Simulator status">
            <span
              className={clsx(
                styles.notchDot,
                arteryBleeding
                  ? styles.dotAlert
                  : phase === 'active'
                    ? styles.dotActive
                    : styles.dotReady,
              )}
              aria-hidden="true"
            />
            <span className={styles.notchState}>
              {arteryBleeding
                ? 'Active haemorrhage'
                : phase === 'active'
                  ? `Step ${activeStep.index + 1} of ${PROCEDURE_STEPS.length}`
                  : 'Educational simulator'}
            </span>
            <span className={styles.notchName}>Open Appendectomy</span>
            <span className={styles.notchMeta}>
              {[
                CASE_SEVERITY_INFO[caseSeverity].badge,
                `GPU ${gpuProfile.tier.toUpperCase()} (DPR ${gpuProfile.preset.maxDpr})`,
                inputMode === 'webcam' ? (webcamStatus ?? 'Webcam worker') : 'Mouse mode',
              ].join(' · ')}
            </span>
            {phase === 'active' && (
              <span className={styles.notchActions}>
                <Button
                  size="sm"
                  variant="ghost"
                  iconLeft={inputMode === 'webcam' ? <MousePointer size={14} /> : <Camera size={14} />}
                  onClick={() =>
                    useSimulatorStore.getState().setBriefingOptions({
                      inputMode: inputMode === 'webcam' ? 'mouse' : 'webcam',
                    })
                  }
                >
                  {inputMode === 'webcam' ? 'Use Mouse' : 'Use Webcam Hand'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  iconLeft={<RotateCcw size={14} />}
                  onClick={handleReset}
                >
                  Restart
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  iconLeft={<Flag size={14} />}
                  onClick={handleFinish}
                >
                  Finish &amp; Debrief
                </Button>
              </span>
            )}
          </div>
        </div>

        {/* Left Panel: 8-Step Procedure Checklist */}
        <Card
          as="aside"
          variant="raised"
          padding="md"
          className={styles.stepsArea}
          aria-label="Procedure steps"
        >
          <div className={styles.panelHeaderRow}>
            <h2 className={styles.panelTitle}>
              Procedure Steps ({completedStepIds.length}/{PROCEDURE_STEPS.length})
            </h2>
            <Badge tone="brand">{progressPct}%</Badge>
          </div>
          <ProgressBar value={progressPct} label="Procedure steps completed" thin />

          <Card variant="inset" padding="sm" className={styles.activeStepCard}>
            <h3 className={styles.activeStepTitle}>
              Step {activeStep.index + 1}: {activeStep.title}
            </h3>
            <p className={styles.activeStepHint}>{activeStep.targetHint}</p>
            <p className={styles.clinicalTip}>{activeStep.clinicalTip}</p>
            <Button
              size="sm"
              variant="primary"
              onClick={handlePerformActiveStep}
              disabled={phase !== 'active' || completedStepIds.length >= PROCEDURE_STEPS.length}
            >
              {completedStepIds.length >= PROCEDURE_STEPS.length
                ? 'All 8 steps complete'
                : activeStep.actionLabel}
            </Button>
          </Card>

          <ol className={styles.stepList}>
            {PROCEDURE_STEPS.map((step) => {
              const done = completedStepIds.includes(step.id);
              const isCurrent = step.index === currentStepIndex && !done;
              return (
                <li
                  key={step.id}
                  className={clsx(
                    styles.stepItem,
                    done && styles.stepDone,
                    isCurrent && styles.stepActive,
                  )}
                >
                  <span className={styles.stepNum}>
                    {done ? <Check size={12} aria-hidden="true" /> : step.index + 1}
                  </span>
                  <span>{step.shortTitle}</span>
                </li>
              );
            })}
          </ol>
        </Card>

        {/* Center Stage: Sunken Neumorphic 3D Viewport + Soft-Neumorphic Instrument Tray */}
        <Card
          as="section"
          variant="raised"
          padding="none"
          className={styles.stageArea}
          aria-label="3D surgical field"
        >
          <div className={styles.stageFrame}>
            <div className={styles.stageCanvas}>
              {webgl ? (
                <Canvas
                  shadows={gpuProfile.preset.enableShadows}
                  dpr={[1, gpuProfile.preset.maxDpr]}
                  gl={{
                    alpha: true,
                    antialias: gpuProfile.preset.simulatorAntialias,
                    powerPreference: 'high-performance',
                  }}
                  camera={{ position: [0.02, 0.25, 0.16], fov: 38, near: 0.005, far: 10 }}
                >
                  <Suspense fallback={null}>
                    <AppendectomyFieldScene
                      preset={gpuProfile.preset}
                      caseSeverity={caseSeverity}
                      adapterRef={adapterRef}
                    />
                  </Suspense>
                </Canvas>
              ) : (
                <div className={styles.webglFallback}>
                  WebGL 2 is unavailable in this environment. You can still step through the
                  surgical checklist, vitals model, and debrief using the step controls.
                </div>
              )}
            </div>

            <div className={styles.stageOverlayTop}>
              <span className={styles.stagePill}>
                Active tool:{' '}
                <strong>{INSTRUMENTS.find((i) => i.id === activeTool)?.name}</strong>
              </span>
              {arteryBleeding && (
                <span className={clsx(styles.stagePill, styles.stageAlertPill)}>
                  Arterial bleed! Press 4 (Clamp) or 6 (Ligature)
                </span>
              )}
            </div>

            <span className={styles.stageHintBottom}>
              {inputMode === 'webcam'
                ? 'Move hand to aim · Pinch thumb + index finger to cut / operate · Keys 1–8 switch tools'
                : 'Drag on tissue to operate · Right-drag or scroll to adjust view · Keys 1–8 switch tools'}
            </span>

            {phase === 'active' && inputMode === 'webcam' && (
              <WebcamHandTracker
                preset={gpuProfile.preset}
                onHandFrame={handleHandFrame}
                onStatusChange={setWebcamStatus}
              />
            )}
          </div>

          <div className={styles.instrumentTray} role="toolbar" aria-label="Surgical instruments">
            {INSTRUMENTS.map((tool) => {
              const active = tool.id === activeTool;
              const recommended = activeStep.recommendedTools.includes(tool.id);
              return (
                <button
                  key={tool.id}
                  type="button"
                  title={tool.role}
                  aria-pressed={active}
                  onClick={() => handleSelectTool(tool.id)}
                  className={clsx(
                    styles.toolBtn,
                    active && styles.toolBtnActive,
                    recommended && styles.toolBtnRecommended,
                  )}
                >
                  <span className={styles.hotkey}>[{tool.hotkey}]</span>
                  <span>{tool.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Right Panel: Simulated Patient Bedside Vitals Monitor */}
        <VitalsMonitorPanel />
      </div>

      {/* Pre-Op Briefing Modal */}
      {phase === 'briefing' && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="briefing-title"
        >
          <div className={styles.modalCard}>
            <div>
              <Eyebrow>PreOp Vision · Surgical Training Module (SRS v2.1)</Eyebrow>
              <PageTitle
                as="h1"
                id="briefing-title"
                light="Open"
                strong="Appendectomy"
                lead="McBurney gridiron approach on remeshed BodyParts3D reference anatomy."
              />
            </div>

            <div className={styles.modalFieldGroup}>
              <span className={styles.fieldLabel}>
                1. Case severity (generic anatomy scenario)
              </span>
              <div className={styles.optionGrid}>
                {(['uncomplicated', 'gangrenous', 'perforated'] as CaseSeverity[]).map((sev) => {
                  const info = CASE_SEVERITY_INFO[sev];
                  return (
                    <RadioCard
                      key={sev}
                      name="case-severity"
                      value={sev}
                      checked={caseSeverity === sev}
                      title={info.label}
                      description={info.description}
                      onChange={() =>
                        useSimulatorStore.getState().setBriefingOptions({ caseSeverity: sev })
                      }
                    />
                  );
                })}
              </div>
            </div>

            <div className={styles.modalFieldGroup}>
              <span className={styles.fieldLabel}>2. Input control mode</span>
              <Segmented<InputMode>
                label="Input control mode"
                value={inputMode}
                onChange={(next) =>
                  useSimulatorStore.getState().setBriefingOptions({ inputMode: next })
                }
                options={[
                  {
                    value: 'mouse',
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <MousePointer size={14} aria-hidden="true" /> Mouse + Keyboard (Recommended)
                      </span>
                    ),
                  },
                  {
                    value: 'webcam',
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Camera size={14} aria-hidden="true" /> Webcam Web Worker (
                        {gpuProfile.preset.mediaPipeFps} Hz)
                      </span>
                    ),
                  },
                ]}
              />
            </div>

            <Card variant="inset" padding="sm">
              <Checkbox
                checked={antibioticGiven}
                onChange={(e) =>
                  useSimulatorStore
                    .getState()
                    .setBriefingOptions({ antibioticGiven: e.target.checked })
                }
                label={
                  <span>
                    <strong>Administer pre-operative prophylactic broad-spectrum antibiotic</strong>{' '}
                    (0–60 min before incision — WSES 2020 Statement 7.1)
                  </span>
                }
              />
            </Card>

            {runsQuery.data && runsQuery.data.results.length > 0 && (
              <Card variant="inset" padding="sm" className={styles.modalFieldGroup}>
                <span className={styles.fieldLabel}>
                  Your Recent Training Runs ({runsQuery.data.results.length})
                </span>
                <ul className={styles.historyList}>
                  {runsQuery.data.results.slice(0, 3).map((r) => (
                    <li key={r.id}>
                      <span>
                        {r.caseSeverity} · {r.completedSteps}/{r.totalSteps} steps ·{' '}
                        {r.estimatedBloodLossMl} mL EBL
                      </span>
                      <Badge tone="brand">{r.overallScore}/100</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Notice tone="shield" inset>
              {EDUCATIONAL_DISCLAIMER}
            </Notice>

            <div className={styles.modalActions}>
              <Button variant="primary" iconLeft={<Play size={16} />} onClick={handleStart}>
                Begin Simulated Procedure
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Op 3-Part Debrief Modal */}
      {phase === 'debrief' && (
        <DebriefModal
          benchmark={activeBenchmark}
          saving={saveRunMutation.isPending}
          saveError={saveError}
          onSaveRun={handleSaveRun}
          onRetry={handleReset}
        />
      )}
    </div>
  );
}

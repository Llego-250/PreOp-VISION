import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import clsx from 'clsx';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Crosshair,
  Eye,
  Flag,
  Lock,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  MousePointer,
  Move,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ACESFilmicToneMapping,
  MOUSE,
  PMREMGenerator,
  Spherical,
  TOUCH,
  Vector3,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  useDeleteSimulationRun,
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
  IconButton,
  Notice,
  PageTitle,
  ProgressBar,
  RadioCard,
  Segmented,
} from '@/components/ui';
import { detectGpuProfile, type GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { supportsWebGL2 } from '@/features/viewer/webgl';
import { useSimulatorStore, type SimulatorMode } from '@/stores/simulatorStore';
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
import { WALL_LAYER_COUNT, type SurgicalTarget } from './procedureRules';
import type { TrackedHandFrame } from './handGesture';
import { SimulatorSceneAdapter } from './SimulatorSceneAdapter';
import { useDisposable } from './useDisposable';
import { useSimulatorTestHooks } from './useSimulatorTestHooks';
import { VitalsMonitorPanel } from './VitalsMonitorPanel';
import { DebriefModal } from './DebriefModal';
import { SimulationOverview } from './SimulationOverview';
import { WebcamHandTracker } from './WebcamHandTracker';
import { CameraControlsPanel } from './CameraControlsPanel';
import {
  CAMERA_MODE_META,
  type CameraCommand,
  type CameraControlMode,
  type CameraStepAction,
  type CameraViewPreset,
} from './cameraControls';
import styles from './Simulator.module.css';

const CAMERA_PRESETS: Record<
  CameraViewPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  wound: { pos: [0.02, 0.25, 0.16], target: [0, 0.025, 0] },
  room: { pos: [1.14, 0.78, 1.32], target: [-0.08, 0.04, -0.22] },
  top: { pos: [0.005, 0.3, 0.03], target: [0, 0.025, 0] },
  sideLeft: { pos: [-0.24, 0.17, 0.08], target: [0, 0.025, 0] },
  sideRight: { pos: [0.24, 0.17, 0.08], target: [0, 0.025, 0] },
};

function configureMeshopt(loader: GLTFLoader) {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

/** Bakes a procedural RoomEnvironment PMREM cubemap once for crisp steel & wet-organ reflections. */
function mountOrEnvironment(gl: WebGLRenderer, scene: Scene): () => void {
  const pmrem = new PMREMGenerator(gl);
  const roomEnv = new RoomEnvironment();
  const target = pmrem.fromScene(roomEnv, 0.04);
  const prevEnv = scene.environment;
  const prevIntensity = scene.environmentIntensity;
  scene.environment = target.texture;
  scene.environmentIntensity = 0.72;
  roomEnv.dispose();
  pmrem.dispose();
  return () => {
    scene.environment = prevEnv;
    scene.environmentIntensity = prevIntensity;
    target.dispose();
  };
}

function OrStudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => mountOrEnvironment(gl, scene), [gl, scene]);
  return null;
}

/** R3F scene wrapper mounting the imperative SimulatorSceneAdapter (ADR 0001). */
function AppendectomyFieldScene({
  preset,
  caseSeverity,
  cameraControlMode,
  cameraCommand,
  adapterRef,
}: {
  preset: GpuQualityPreset;
  caseSeverity: CaseSeverity;
  cameraControlMode: CameraControlMode;
  cameraCommand: CameraCommand | null;
  adapterRef: React.MutableRefObject<SimulatorSceneAdapter | null>;
}) {
  const gltf = useLoader(GLTFLoader, APPENDECTOMY_ANCHORS.assetUri, configureMeshopt);
  const { camera } = useThree();
  const draggingRef = useRef(false);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const cameraControlModeRef = useRef<CameraControlMode>(cameraControlMode);
  const camTransitionRef = useRef<{ pos: Vector3; target: Vector3; active: boolean }>({
    pos: new Vector3(...CAMERA_PRESETS.wound.pos),
    target: new Vector3(...CAMERA_PRESETS.wound.target),
    active: false,
  });
  // The severity at creation only seeds the adapter; later changes go through applyCaseSeverity.
  const initialSeverityRef = useRef(caseSeverity);
  const createAdapter = useCallback(
    () => new SimulatorSceneAdapter(gltf.scene, preset, initialSeverityRef.current),
    [gltf.scene, preset],
  );
  const adapter = useDisposable(createAdapter);
  useSimulatorTestHooks(adapter);

  useEffect(() => {
    if (!adapter) return;
    adapterRef.current = adapter;
    return () => {
      if (adapterRef.current === adapter) adapterRef.current = null;
    };
  }, [adapter, adapterRef]);

  useEffect(() => {
    adapter?.applyCaseSeverity(caseSeverity);
  }, [adapter, caseSeverity]);

  useEffect(() => {
    cameraControlModeRef.current = cameraControlMode;
    draggingRef.current = false;
    const controls = controlsRef.current;
    if (!controls) return;
    const locked = cameraControlMode === 'fix';
    controls.enabled = !locked;
    controls.enableRotate = !locked;
    controls.enablePan = !locked;
    controls.enableZoom = !locked;
    controls.enableDamping = !locked;
    controls.mouseButtons =
      cameraControlMode === 'move'
        ? { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }
        : { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
    controls.touches =
      cameraControlMode === 'move'
        ? { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE }
        : { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
  }, [cameraControlMode]);

  useEffect(() => {
    if (!cameraCommand) return;
    const tr = camTransitionRef.current;
    if (cameraCommand.kind === 'preset') {
      const goal = CAMERA_PRESETS[cameraCommand.preset];
      tr.pos.set(...goal.pos);
      tr.target.set(...goal.target);
      tr.active = true;
      return;
    }

    const controls = controlsRef.current;
    const baseTarget = tr.active
      ? tr.target.clone()
      : controls
        ? controls.target.clone()
        : new Vector3(...CAMERA_PRESETS.wound.target);
    const basePos = tr.active ? tr.pos.clone() : camera.position.clone();
    const offset = basePos.sub(baseTarget);
    const spherical = new Spherical().setFromVector3(offset);
    const YAW_STEP = Math.PI / 6; // 30 deg
    const PITCH_STEP = Math.PI / 12; // 15 deg

    switch (cameraCommand.action) {
      case 'rotateLeft':
        spherical.theta -= YAW_STEP;
        break;
      case 'rotateRight':
        spherical.theta += YAW_STEP;
        break;
      case 'tiltUp':
        spherical.phi = Math.max(0.12, spherical.phi - PITCH_STEP);
        break;
      case 'tiltDown':
        spherical.phi = Math.min(Math.PI * 0.47, spherical.phi + PITCH_STEP);
        break;
      case 'zoomIn':
        spherical.radius = Math.max(0.13, spherical.radius * 0.8);
        break;
      case 'zoomOut':
        spherical.radius = Math.min(2.35, spherical.radius * 1.25);
        break;
    }

    spherical.makeSafe();
    offset.setFromSpherical(spherical);
    tr.target.copy(baseTarget);
    tr.pos.copy(baseTarget).add(offset);
    tr.active = true;
  }, [cameraCommand, camera]);

  useFrame((_, delta) => {
    adapter?.stepFrame(delta);

    const tr = camTransitionRef.current;
    if (tr.active && controlsRef.current) {
      const alpha = Math.min(1, delta * 6.5);
      camera.position.lerp(tr.pos, alpha);
      controlsRef.current.target.lerp(tr.target, alpha);
      camera.lookAt(controlsRef.current.target);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(tr.pos) < 0.004 &&
        controlsRef.current.target.distanceTo(tr.target) < 0.004
      ) {
        camera.position.copy(tr.pos);
        controlsRef.current.target.copy(tr.target);
        camera.lookAt(controlsRef.current.target);
        controlsRef.current.update();
        tr.active = false;
      }
    }
  });

  useEffect(() => {
    const releaseDrag = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      if (controlsRef.current) {
        controlsRef.current.enabled = cameraControlModeRef.current !== 'fix';
      }
    };
    window.addEventListener('pointerup', releaseDrag);
    return () => window.removeEventListener('pointerup', releaseDrag);
  }, []);

  const cameraLocked = cameraControlMode === 'fix';

  return (
    <>
      <color attach="background" args={['#dfe5e8']} />
      <OrStudioEnvironment />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#f4f9ff', '#c9bfc2', 0.55]} />
      <directionalLight
        position={[0.14, 0.78, 0.12]}
        intensity={2.2}
        color="#fffcf7"
        castShadow={preset.enableShadows}
        shadow-mapSize-width={preset.shadowMapSize}
        shadow-mapSize-height={preset.shadowMapSize}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-0.45, 0.72, -0.35]} intensity={0.7} color="#e6f2ff" />

      {adapter && (
        <primitive
          object={adapter.root}
          onPointerDown={(e: ThreeEvent<PointerEvent>) => {
            if (e.button !== 0) return;
            if (
              cameraControlModeRef.current === 'move' ||
              cameraControlModeRef.current === 'rotate'
            ) {
              return;
            }
            e.stopPropagation();
            draggingRef.current = true;
            if (controlsRef.current) controlsRef.current.enabled = false;
            adapter.handlePointerRay(e.ray, 'press');
          }}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            if (
              cameraControlModeRef.current === 'move' ||
              cameraControlModeRef.current === 'rotate'
            ) {
              return;
            }
            e.stopPropagation();
            adapter.handlePointerRay(e.ray, draggingRef.current ? 'drag' : 'hover');
          }}
          onPointerUp={() => {
            draggingRef.current = false;
            if (controlsRef.current) {
              controlsRef.current.enabled = cameraControlModeRef.current !== 'fix';
            }
          }}
          onPointerLeave={() => {
            draggingRef.current = false;
            if (controlsRef.current) {
              controlsRef.current.enabled = cameraControlModeRef.current !== 'fix';
            }
          }}
        />
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!cameraLocked}
        enableRotate={!cameraLocked}
        enablePan={!cameraLocked}
        enableZoom={!cameraLocked}
        enableDamping={!cameraLocked}
        dampingFactor={0.08}
        minDistance={0.13}
        maxDistance={2.35}
        maxPolarAngle={Math.PI * 0.485}
        target={[0, 0.025, 0]}
        onStart={() => {
          camTransitionRef.current.active = false;
        }}
      />
    </>
  );
}

/**
 * Open Appendectomy Educational Surgical Simulator (/simulator, SRS v2.1).
 * Uses PreOp Vision's 3-column neumorphic Explorer layout (.pv-container, StatusNotch, raised Cards).
 */
export function SimulatorPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [gpuProfile] = useState(detectGpuProfile);
  const [webgl] = useState(supportsWebGL2);
  const adapterRef = useRef<SimulatorSceneAdapter | null>(null);
  const stageCardRef = useRef<HTMLDivElement>(null);
  const controlsTriggerRef = useRef<HTMLButtonElement>(null);
  const cameraCmdSeqRef = useRef(0);
  const [webcamStatus, setWebcamStatus] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [expandedRoom, setExpandedRoom] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cameraView, setCameraView] = useState<CameraViewPreset | null>('wound');
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [cameraControlMode, setCameraControlMode] = useState<CameraControlMode>('operate');
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('view') === 'overview') {
      useSimulatorStore.getState().openOverview();
    }
  }, [searchParams]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(document.fullscreenElement === stageCardRef.current);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!controlsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setControlsOpen(false);
        controlsTriggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controlsOpen]);

  const switchCameraView = useCallback((preset: CameraViewPreset) => {
    cameraCmdSeqRef.current += 1;
    setCameraView(preset);
    setCameraCommand({ id: cameraCmdSeqRef.current, kind: 'preset', preset });
  }, []);

  const stepCamera = useCallback((action: CameraStepAction) => {
    cameraCmdSeqRef.current += 1;
    setCameraView(null);
    setCameraCommand({ id: cameraCmdSeqRef.current, kind: 'step', action });
  }, []);

  const resetCameraView = useCallback(() => {
    switchCameraView('wound');
  }, [switchCameraView]);

  const toggleExpandRoom = useCallback(() => {
    setExpandedRoom((prev) => {
      const next = !prev;
      const nextPreset: CameraViewPreset = next ? 'room' : 'wound';
      cameraCmdSeqRef.current += 1;
      setCameraView(nextPreset);
      setCameraCommand({ id: cameraCmdSeqRef.current, kind: 'preset', preset: nextPreset });
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void stageCardRef.current?.requestFullscreen?.();
    }
  }, []);

  const phase = useSimulatorStore((s) => s.phase);
  const mode = useSimulatorStore((s) => s.mode);

  useEffect(() => {
    if (phase === 'overview') {
      window.scrollTo?.({ top: 0, behavior: 'auto' });
    }
  }, [phase]);
  const caseSeverity = useSimulatorStore((s) => s.caseSeverity);
  const inputMode = useSimulatorStore((s) => s.inputMode);
  const antibioticGiven = useSimulatorStore((s) => s.antibioticGiven);
  const activeTool = useSimulatorStore((s) => s.activeTool);
  const currentStepIndex = useSimulatorStore((s) => s.currentStepIndex);
  const completedStepIds = useSimulatorStore((s) => s.completedStepIds);
  const openedWallLayers = useSimulatorStore((s) => s.procedure.openedWallLayers);
  const arteryBleeding = useSimulatorStore((s) => s.procedure.arteryBleeding);

  const benchmarksQuery = useSimulationBenchmarks('open-appendectomy');
  const runsQuery = useSimulationRuns('open-appendectomy');
  const saveRunMutation = useSaveSimulationRun('open-appendectomy');
  const deleteRunMutation = useDeleteSimulationRun('open-appendectomy');

  const activeBenchmark = benchmarksQuery.data?.benchmark ?? DEFAULT_REFERENCE_BENCHMARK;
  const activeStep = PROCEDURE_STEPS[currentStepIndex] ?? PROCEDURE_STEPS[0]!;
  const nextStep = PROCEDURE_STEPS[activeStep.index + 1] ?? null;
  const allStepsComplete = completedStepIds.length >= PROCEDURE_STEPS.length;
  const progressPct = Math.round((completedStepIds.length / PROCEDURE_STEPS.length) * 100);

  const recommendedTargetKey = allStepsComplete
    ? null
    : activeStep.id === 'skin_incision' || activeStep.id === 'open_wall_layers'
      ? 'wall'
      : activeStep.id === 'retract_wound' || activeStep.id === 'close_layers'
        ? 'wound'
        : activeStep.id === 'deliver_appendix' || activeStep.id === 'ligate_excise_base'
          ? 'appendix'
          : activeStep.id === 'clamp_divide_mesoappendix'
            ? 'mesoappendix'
            : activeStep.id === 'ligate_artery'
              ? 'appendicular_artery'
              : null;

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
    setControlsOpen(false);
    setCameraControlMode('operate');
    switchCameraView('wound');
    if (searchParams.has('view')) {
      const next = new URLSearchParams(searchParams);
      next.delete('view');
      setSearchParams(next, { replace: true });
    }
    adapterRef.current?.resetAllVisuals();
    useSimulatorStore.getState().startSession();
    adapterRef.current?.setTool('scalpel');
  };

  const handleReset = () => {
    setSaveError(null);
    setControlsOpen(false);
    setCameraControlMode('operate');
    switchCameraView('wound');
    if (searchParams.has('view')) {
      const next = new URLSearchParams(searchParams);
      next.delete('view');
      setSearchParams(next, { replace: true });
    }
    adapterRef.current?.resetAllVisuals();
    useSimulatorStore.getState().resetSession();
  };

  const handleOpenOverview = useCallback(() => {
    setSaveError(null);
    setControlsOpen(false);
    setExpandedRoom(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    }
    useSimulatorStore.getState().openOverview();
    const next = new URLSearchParams(searchParams);
    next.set('view', 'overview');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const handlePerformActiveStep = () => {
    const step = PROCEDURE_STEPS[useSimulatorStore.getState().currentStepIndex];
    if (!step) return;
    const recommended = step.recommendedTools[0];
    if (recommended) handleSelectTool(recommended);

    if (adapterRef.current) {
      adapterRef.current.performStepAction();
    } else {
      useSimulatorStore.getState().assistCurrentStep();
    }
  };

  const handleOperateTarget = (target: SurgicalTarget) => {
    if (adapterRef.current) {
      adapterRef.current.applyTargetInteraction(target);
    } else {
      const store = useSimulatorStore.getState();
      store.dispatchInteraction({ tool: store.activeTool, target });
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
        assistedSteps: s.debrief.assistedSteps,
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

  if (phase === 'overview') {
    return (
      <div className="pv-container">
        <SimulationOverview
          runs={runsQuery.data?.results ?? []}
          isLoading={runsQuery.isLoading}
          isError={runsQuery.isError}
          onRetryLoad={() => void runsQuery.refetch()}
          benchmark={activeBenchmark}
          deletingId={deleteRunMutation.isPending ? (deleteRunMutation.variables ?? null) : null}
          onDeleteRun={(runId) => deleteRunMutation.mutate(runId)}
          onNewSimulation={handleReset}
        />
      </div>
    );
  }

  return (
    <div className="pv-container">
      <div className={clsx(styles.workspace, expandedRoom && styles.workspaceExpanded)}>
        {/* Top Status Notch — mirrors Explorer's StatusNotch */}
        <div className={styles.notchArea}>
          <div className={styles.notch} aria-label="Simulator status">
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<ArrowLeft size={14} />}
              onClick={handleOpenOverview}
              aria-label="Back to simulation overview"
            >
              Back
            </Button>
            <span className={styles.notchDivider} aria-hidden="true" />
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
                  iconLeft={
                    inputMode === 'webcam' ? <MousePointer size={14} /> : <Camera size={14} />
                  }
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
                : mode === 'guided'
                  ? `Show me: ${activeStep.actionLabel}`
                  : `Assist: ${activeStep.actionLabel} (no credit)`}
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

        {/* Center Stage: Sunken Neumorphic 3D Operating Room + Soft-Neumorphic Instrument Tray */}
        <div
          ref={stageCardRef}
          className={styles.stageArea}
          role="region"
          aria-label="3D surgical field"
        >
          <div className={clsx(styles.stageFrame, expandedRoom && styles.stageFrameExpanded)}>
            <div
              className={clsx(
                styles.stageCanvas,
                (cameraControlMode === 'move' || cameraControlMode === 'rotate') &&
                  styles.stageCanvasNav,
              )}
            >
              {webgl ? (
                <Canvas
                  shadows={gpuProfile.preset.enableShadows}
                  dpr={[1, gpuProfile.preset.maxDpr]}
                  gl={{
                    alpha: false,
                    antialias: gpuProfile.preset.simulatorAntialias,
                    powerPreference: 'high-performance',
                    toneMapping: ACESFilmicToneMapping,
                    toneMappingExposure: 1.04,
                  }}
                  camera={{ position: [0.02, 0.25, 0.16], fov: 40, near: 0.005, far: 15 }}
                >
                  <Suspense fallback={null}>
                    <AppendectomyFieldScene
                      preset={gpuProfile.preset}
                      caseSeverity={caseSeverity}
                      cameraControlMode={cameraControlMode}
                      cameraCommand={cameraCommand}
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

            <div className={styles.stageOverlayTopLeft}>
              <span className={styles.stagePill}>
                Active tool: <strong>{INSTRUMENTS.find((i) => i.id === activeTool)?.name}</strong>
              </span>
              {cameraControlMode !== 'operate' && (
                <button
                  type="button"
                  className={clsx(
                    styles.stagePill,
                    styles.stageModePill,
                    cameraControlMode === 'fix' && styles.stageModePillFixed,
                  )}
                  onClick={() => setControlsOpen(true)}
                  title="Open camera controls to switch or unlock view mode"
                >
                  {cameraControlMode === 'fix' ? (
                    <Lock size={12} aria-hidden="true" />
                  ) : cameraControlMode === 'move' ? (
                    <Move size={12} aria-hidden="true" />
                  ) : (
                    <RotateCw size={12} aria-hidden="true" />
                  )}
                  <span>{CAMERA_MODE_META[cameraControlMode].pillText}</span>
                </button>
              )}
              {(expandedRoom || isFullscreen) && phase === 'active' && (
                <span className={styles.stagePill}>
                  Step {activeStep.index + 1}/{PROCEDURE_STEPS.length}:{' '}
                  <strong>{activeStep.shortTitle}</strong>
                </span>
              )}
              {arteryBleeding && (
                <span className={clsx(styles.stagePill, styles.stageAlertPill)}>
                  Arterial bleed! Press 4 (Clamp) or 6 (Ligature)
                </span>
              )}
            </div>

            <div
              className={styles.stageToolbar}
              role="toolbar"
              aria-label="Operating room view controls"
            >
              <button
                ref={controlsTriggerRef}
                type="button"
                className={clsx(
                  styles.stageViewBtn,
                  (controlsOpen || cameraControlMode !== 'operate') && styles.stageViewBtnActive,
                )}
                aria-expanded={controlsOpen}
                aria-controls="sim-camera-controls"
                onClick={() => setControlsOpen((open) => !open)}
                title="Open camera controls (Fix/Stable, Move, Rotate, Side rotation)"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Controls</span>
                {cameraControlMode !== 'operate' && (
                  <span className={styles.stageViewModeTag}>
                    {CAMERA_MODE_META[cameraControlMode].shortBadge}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={clsx(
                  styles.stageViewBtn,
                  cameraView === 'room' && styles.stageViewBtnActive,
                )}
                aria-pressed={cameraView === 'room'}
                onClick={() => switchCameraView(cameraView === 'room' ? 'wound' : 'room')}
                title={
                  cameraView === 'room'
                    ? 'Focus close-up on the McBurney surgical wound'
                    : 'Zoom out to inspect the full Operating Room'
                }
              >
                {cameraView === 'room' ? (
                  <>
                    <Crosshair size={14} aria-hidden="true" /> Wound View
                  </>
                ) : (
                  <>
                    <Eye size={14} aria-hidden="true" /> Full OR
                  </>
                )}
              </button>
              <button
                type="button"
                className={clsx(styles.stageViewBtn, expandedRoom && styles.stageViewBtnActive)}
                aria-pressed={expandedRoom}
                onClick={toggleExpandRoom}
                title={expandedRoom ? 'Return to 3-column workspace' : 'Expand Operating Room'}
              >
                {expandedRoom ? (
                  <>
                    <Minimize2 size={14} aria-hidden="true" /> Collapse Room
                  </>
                ) : (
                  <>
                    <Maximize2 size={14} aria-hidden="true" /> Expand Room
                  </>
                )}
              </button>
              <IconButton
                size="sm"
                label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen operating room'}
                icon={isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
                onClick={toggleFullscreen}
              />
            </div>

            {controlsOpen && (
              <CameraControlsPanel
                cameraMode={cameraControlMode}
                activePreset={cameraView}
                onModeChange={setCameraControlMode}
                onStepAction={stepCamera}
                onPresetSelect={switchCameraView}
                onResetView={resetCameraView}
                onClose={() => {
                  setControlsOpen(false);
                  controlsTriggerRef.current?.focus();
                }}
              />
            )}

            <span className={styles.stageHintBottom}>
              {inputMode === 'webcam'
                ? cameraControlMode === 'fix'
                  ? 'Camera fixed (stable) · Move hand to aim · Pinch thumb + index to operate · Keys 1–8 switch tools'
                  : 'Move hand to aim · Pinch thumb + index to operate · Scroll to zoom out to full OR · Keys 1–8 switch tools'
                : CAMERA_MODE_META[cameraControlMode].hint}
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

          <div className={styles.operationBar}>
            <div className={styles.targetGroup} role="group" aria-label="Operate on a structure">
              <span className={styles.targetLabel}>Operate on:</span>
              <button
                type="button"
                className={clsx(
                  styles.targetBtn,
                  recommendedTargetKey === 'wall' && styles.targetBtnRecommended,
                )}
                disabled={phase !== 'active'}
                onClick={() =>
                  handleOperateTarget({
                    kind: 'wall',
                    layerIndex: Math.min(openedWallLayers, WALL_LAYER_COUNT - 1),
                  })
                }
              >
                {openedWallLayers < WALL_LAYER_COUNT
                  ? `Abdominal wall (layer ${openedWallLayers + 1}/${WALL_LAYER_COUNT})`
                  : 'Abdominal wall (open)'}
              </button>
              <button
                type="button"
                className={clsx(
                  styles.targetBtn,
                  recommendedTargetKey === 'wound' && styles.targetBtnRecommended,
                )}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'wound' })}
              >
                Wound edges
              </button>
              <button
                type="button"
                className={clsx(
                  styles.targetBtn,
                  recommendedTargetKey === 'appendix' && styles.targetBtnRecommended,
                )}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'organ', organ: 'appendix' })}
              >
                Appendix
              </button>
              <button
                type="button"
                className={clsx(
                  styles.targetBtn,
                  recommendedTargetKey === 'mesoappendix' && styles.targetBtnRecommended,
                )}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'organ', organ: 'mesoappendix' })}
              >
                Mesoappendix
              </button>
              <button
                type="button"
                className={clsx(
                  styles.targetBtn,
                  recommendedTargetKey === 'appendicular_artery' && styles.targetBtnRecommended,
                )}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'organ', organ: 'appendicular_artery' })}
              >
                Appendicular artery
              </button>
              <button
                type="button"
                className={styles.targetBtn}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'organ', organ: 'cecum' })}
              >
                Cecum
              </button>
              <button
                type="button"
                className={styles.targetBtn}
                disabled={phase !== 'active'}
                onClick={() => handleOperateTarget({ kind: 'organ', organ: 'terminal_ileum' })}
              >
                Terminal ileum
              </button>
            </div>

            {(expandedRoom || isFullscreen) && phase === 'active' && (
              <div className={styles.nextStepFlow} aria-label="Expanded step flow">
                <div className={styles.nextStepMeta}>
                  <span className={styles.nextStepCurrent}>
                    {allStepsComplete
                      ? 'All 8/8 steps complete'
                      : `Step ${activeStep.index + 1}/${PROCEDURE_STEPS.length}: ${activeStep.title}`}
                  </span>
                  {!allStepsComplete && nextStep && (
                    <span className={styles.nextStepUpNext}>
                      Up next: {nextStep.index + 1}. {nextStep.shortTitle}
                    </span>
                  )}
                </div>

                {allStepsComplete ? (
                  <button type="button" className={styles.nextStepBtn} onClick={handleFinish}>
                    <Flag size={13} aria-hidden="true" />
                    <span>Finish &amp; Debrief</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.nextStepBtn}
                    onClick={handlePerformActiveStep}
                    title={
                      mode === 'guided'
                        ? `Show me: ${activeStep.actionLabel}`
                        : `${activeStep.actionLabel} (step assist — no credit in assessed mode)`
                    }
                  >
                    <span>Next step: {activeStep.shortTitle}</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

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
              <span className={styles.fieldLabel}>1. Session mode</span>
              <div className={styles.modeGrid}>
                {(
                  [
                    {
                      value: 'assessed' as SimulatorMode,
                      title: 'Assessed run',
                      description:
                        'Scored formative run (0–100). Perform steps directly; using Assist earns no credit.',
                    },
                    {
                      value: 'guided' as SimulatorMode,
                      title: 'Guided demo',
                      description:
                        'Practice freely with step demonstrations. Not scored or saved to history.',
                    },
                  ] as const
                ).map((opt) => (
                  <RadioCard
                    key={opt.value}
                    name="simulator-mode"
                    value={opt.value}
                    checked={mode === opt.value}
                    title={opt.title}
                    description={opt.description}
                    onChange={() =>
                      useSimulatorStore.getState().setBriefingOptions({ mode: opt.value })
                    }
                  />
                ))}
              </div>
            </div>

            <div className={styles.modalFieldGroup}>
              <span className={styles.fieldLabel}>2. Case severity (generic anatomy scenario)</span>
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
              <span className={styles.fieldLabel}>3. Input control mode</span>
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
                <div className={styles.historyHeaderRow}>
                  <span className={styles.fieldLabel}>
                    Your Recent Training Runs ({runsQuery.data.results.length})
                  </span>
                  <Button size="sm" variant="ghost" onClick={handleOpenOverview}>
                    View all
                  </Button>
                </div>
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

            <div className={styles.modalActionsSplit}>
              <Button
                variant="ghost"
                iconLeft={<ArrowLeft size={16} />}
                onClick={handleOpenOverview}
              >
                All Simulations
              </Button>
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
          onBackToOverview={handleOpenOverview}
        />
      )}
    </div>
  );
}

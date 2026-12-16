import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Color, InstancedMesh, Mesh, MeshPhysicalMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  detectGpuProfile,
  GPU_PRESETS,
  type GpuQualityPreset,
  type GpuTier,
} from '@/features/viewer/gpuProfile';
import { ROPE_PARTICLE_COUNT, SpikeFieldController } from './SpikeFieldController';
import type { VisionWorkerIn, VisionWorkerOut } from './visionWorker';

interface TelemetrySnapshot {
  fps: number;
  p95Ms: number;
  minFps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  effectiveDpr: number;
  jsHeapMb: number | null;
  cutPct: number;
}

interface BenchmarkResult {
  preset: GpuTier;
  renderer: string;
  workerMode: WorkerMode;
  durationSec: number;
  samples: number;
  avgFps: number;
  minFps: number;
  p95FrameMs: number;
  drawCalls: number;
  triangles: number;
  effectiveDpr: number;
  workerHz: number;
  workerComputeMs: number;
  jsHeapMb: number | null;
}

type WorkerMode = 'off' | '15hz' | '30hz' | 'webcam';

function configureMeshopt(loader: GLTFLoader) {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

/** Real voxel-remeshed BodyParts3D 4.0 appendix-region GLB (6 watertight organs, 20.5k tris). */
function AppendixOrgans({ clearcoat }: { clearcoat: boolean }) {
  const gltf = useLoader(GLTFLoader, '/models/appendix-region-spike.glb', configureMeshopt);

  const scene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if ((child as Mesh).isMesh) {
        const mesh = child as Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const baseColor =
          srcMat && 'color' in srcMat && srcMat.color instanceof Color
            ? srcMat.color.clone()
            : new Color('#c26866');
        mesh.material = new MeshPhysicalMaterial({
          color: baseColor,
          roughness: 0.38,
          metalness: 0,
          clearcoat: clearcoat ? 0.8 : 0,
          clearcoatRoughness: 0.1,
          sheen: clearcoat ? 0.25 : 0,
          sheenColor: new Color('#ffccd0'),
        });
      }
    });
    return clone;
  }, [gltf.scene, clearcoat]);

  useEffect(() => {
    return () => {
      scene.traverse((child) => {
        if ((child as Mesh).isMesh) {
          const mat = (child as Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    };
  }, [scene]);

  return <primitive object={scene} position={[0, 0, -0.025]} />;
}

/**
 * Curved McBurney abdominal-wall skin + fat test slab with UV mask cutting,
 * morph-target wound parting, instanced blood droplets, and live 30-particle XPBD rope.
 */
function SurgicalFieldSpike({
  preset,
  autoCutRef,
  resetTick,
  onTelemetry,
  onBenchmarkFrame,
}: {
  preset: GpuQualityPreset;
  autoCutRef: React.RefObject<boolean>;
  resetTick: number;
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onBenchmarkFrame: (frameMs: number, calls: number, tris: number, dpr: number) => void;
}) {
  const { gl } = useThree();
  const skinMeshRef = useRef<Mesh>(null);
  const dropletsRef = useRef<InstancedMesh>(null);
  const ropeBeadsRef = useRef<InstancedMesh>(null);
  const draggingRef = useRef(false);

  const [controller] = useState<SpikeFieldController>(() => new SpikeFieldController(preset));
  const controllerRef = useRef<SpikeFieldController>(controller);

  useEffect(() => {
    controllerRef.current = controller;
    return () => {
      controller.dispose();
    };
  }, [controller]);

  useEffect(() => {
    controllerRef.current.reset(skinMeshRef.current);
  }, [resetTick]);

  const telemetryState = useRef({
    lastNow: 0,
    lastEmit: 0,
    samplesMs: [] as number[],
  });

  useFrame((_, delta) => {
    const now = performance.now();
    const st = telemetryState.current;
    if (st.lastNow === 0) {
      st.lastNow = now;
      st.lastEmit = now;
    }
    const frameMs = Math.max(0.5, now - st.lastNow);
    st.lastNow = now;
    st.samplesMs.push(frameMs);
    if (st.samplesMs.length > 120) st.samplesMs.shift();

    const ctrl = controllerRef.current;
    ctrl.stepFrame(
      delta,
      autoCutRef.current,
      skinMeshRef.current,
      ropeBeadsRef.current,
      dropletsRef.current,
    );

    onBenchmarkFrame(frameMs, gl.info.render.calls, gl.info.render.triangles, gl.getPixelRatio());

    if (now - st.lastEmit >= 400 && st.samplesMs.length > 0) {
      st.lastEmit = now;
      const sorted = [...st.samplesMs].sort((a, b) => a - b);
      const avgMs = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? avgMs;
      const maxMs = sorted[sorted.length - 1] ?? avgMs;
      const perfMem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      onTelemetry({
        fps: Math.round(1000 / avgMs),
        p95Ms: +p95Ms.toFixed(1),
        minFps: Math.round(1000 / maxMs),
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        effectiveDpr: +gl.getPixelRatio().toFixed(2),
        jsHeapMb: perfMem ? +(perfMem.usedJSHeapSize / 1048576).toFixed(1) : null,
        cutPct: ctrl.getCutPercent(),
      });
    }
  });

  const handlePointer = (event: ThreeEvent<PointerEvent>) => {
    if (!draggingRef.current) return;
    event.stopPropagation();
    if (event.uv) {
      controllerRef.current.stampCutAtUv(event.uv.x, event.uv.y, event.point);
    }
  };

  return (
    <>
      <ambientLight intensity={0.48} />
      <hemisphereLight args={['#fff5f2', '#3d4c5c', 0.55]} />
      <directionalLight
        position={[0.35, 0.5, 0.55]}
        intensity={1.9}
        castShadow={preset.enableShadows}
        shadow-mapSize-width={preset.shadowMapSize}
        shadow-mapSize-height={preset.shadowMapSize}
      />

      <Suspense fallback={null}>
        <AppendixOrgans clearcoat={preset.enableClearcoat} />
      </Suspense>

      <instancedMesh
        ref={ropeBeadsRef}
        args={[controller.ropeSphereGeo, controller.ropeMat, ROPE_PARTICLE_COUNT]}
        castShadow={preset.enableShadows}
      />

      <mesh
        geometry={controller.fatGeo}
        material={controller.fatMat}
        position={[0, 0, 0.024]}
        receiveShadow
      />

      <mesh
        ref={skinMeshRef}
        geometry={controller.skinGeo}
        material={controller.skinMat}
        position={[0, 0, 0.025]}
        receiveShadow
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          if (e.uv) controllerRef.current.stampCutAtUv(e.uv.x, e.uv.y, e.point);
        }}
        onPointerMove={handlePointer}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
        }}
      />

      <instancedMesh
        ref={dropletsRef}
        args={[controller.dropletGeo, controller.dropletMat, controller.maxBloodDroplets]}
      />

      <OrbitControls makeDefault enableDamping dampingFactor={0.08} target={[0, 0, 0]} />
    </>
  );
}

/**
 * Dev-only Phase 0 GPU & MediaPipe Web Worker Spike (/dev/gpu-spike).
 * Measures real FPS, frame pacing, draw calls, triangles, and worker cadence on Intel UHD 620.
 */
export function GpuSpikePage() {
  const [detected] = useState(detectGpuProfile);
  const [tier, setTier] = useState<GpuTier>(detected.tier);
  const preset = GPU_PRESETS[tier];

  const [workerMode, setWorkerMode] = useState<WorkerMode>('15hz');
  const [workerTelemetry, setWorkerTelemetry] = useState<{ hz: number; ms: number }>({
    hz: 0,
    ms: 0,
  });
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [resetTick, setResetTick] = useState(0);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkResult | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    fps: 0,
    p95Ms: 0,
    minFps: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    effectiveDpr: preset.maxDpr,
    jsHeapMb: null,
    cutPct: 0,
  });

  const autoCutRef = useRef(false);
  const workerTelRef = useRef({ hz: 0, ms: 0 });
  const benchSamplesRef = useRef<{
    active: boolean;
    frames: number[];
    calls: number;
    tris: number;
    dpr: number;
  }>({ active: false, frames: [], calls: 0, tris: 0, dpr: 1 });

  useEffect(() => {
    if (workerMode === 'off') {
      workerTelRef.current = { hz: 0, ms: 0 };
      return;
    }

    const worker = new Worker(new URL('./visionWorker.ts', import.meta.url), { type: 'module' });
    let cancelled = false;
    let stream: MediaStream | null = null;
    let pumpId: ReturnType<typeof setInterval> | null = null;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;

    worker.onmessage = (e: MessageEvent<VisionWorkerOut>) => {
      if (cancelled || e.data.type !== 'telemetry') return;
      workerTelRef.current = { hz: e.data.actualHz, ms: e.data.computeMs };
      setWorkerTelemetry({ hz: e.data.actualHz, ms: e.data.computeMs });
    };

    const fps = workerMode === '30hz' ? 30 : workerMode === '15hz' ? 15 : preset.mediaPipeFps;
    const w = workerMode === '30hz' ? 640 : preset.mediaPipeWidth;
    const h = workerMode === '30hz' ? 480 : preset.mediaPipeHeight;

    if (workerMode === 'webcam') {
      const startMsg: VisionWorkerIn = { type: 'start', fps, width: w, height: h, mode: 'webcam' };
      worker.postMessage(startMsg);
      navigator.mediaDevices
        ?.getUserMedia({
          video: { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: fps } },
        })
        .then(async (s) => {
          if (cancelled) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          setWebcamError(null);
          stream = s;
          video.srcObject = s;
          await video.play();
          pumpId = setInterval(() => {
            if (video.readyState < 2) return;
            void createImageBitmap(video).then((bitmap) => {
              if (cancelled) {
                bitmap.close();
                return;
              }
              worker.postMessage({ type: 'frame', bitmap, timestamp: performance.now() }, [bitmap]);
            });
          }, Math.round(1000 / fps));
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setWebcamError(err instanceof Error ? err.message : 'Webcam unavailable');
          }
        });
    } else {
      const startMsg: VisionWorkerIn = {
        type: 'start',
        fps,
        width: w,
        height: h,
        mode: 'synthetic',
      };
      worker.postMessage(startMsg);
    }

    return () => {
      cancelled = true;
      if (pumpId !== null) clearInterval(pumpId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      worker.postMessage({ type: 'stop' } satisfies VisionWorkerIn);
      worker.terminate();
    };
  }, [workerMode, preset.mediaPipeFps, preset.mediaPipeWidth, preset.mediaPipeHeight]);

  const onBenchmarkFrame = useCallback(
    (frameMs: number, calls: number, tris: number, dpr: number) => {
      const b = benchSamplesRef.current;
      if (!b.active) return;
      b.frames.push(frameMs);
      b.calls = calls;
      b.tris = tris;
      b.dpr = dpr;
    },
    [],
  );

  const runStressBenchmark = useCallback(() => {
    setBenchmarkResult(null);
    setResetTick((n) => n + 1);
    setBenchmarkRunning(true);
    autoCutRef.current = true;
    benchSamplesRef.current = { active: true, frames: [], calls: 0, tris: 0, dpr: 1 };

    window.setTimeout(() => {
      autoCutRef.current = false;
      const b = benchSamplesRef.current;
      b.active = false;
      setBenchmarkRunning(false);

      const frames = b.frames.length > 5 ? b.frames.slice(5) : b.frames;
      if (frames.length === 0) return;
      const sorted = [...frames].sort((a, bVal) => a - bVal);
      const avgMs = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
      const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? avgMs;
      const maxMs = sorted[sorted.length - 1] ?? avgMs;
      const perfMem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;

      setBenchmarkResult({
        preset: tier,
        renderer: detected.renderer,
        workerMode,
        durationSec: 4,
        samples: frames.length,
        avgFps: +(1000 / avgMs).toFixed(1),
        minFps: +(1000 / maxMs).toFixed(1),
        p95FrameMs: +p95Ms.toFixed(1),
        drawCalls: b.calls,
        triangles: b.tris,
        effectiveDpr: +b.dpr.toFixed(2),
        workerHz: workerMode === 'off' ? 0 : workerTelRef.current.hz,
        workerComputeMs: workerMode === 'off' ? 0 : workerTelRef.current.ms,
        jsHeapMb: perfMem ? +(perfMem.usedJSHeapSize / 1048576).toFixed(1) : null,
      });
    }, 4000);
  }, [tier, detected.renderer, workerMode]);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '340px 1fr',
        height: '100vh',
        background: '#0f172a',
        color: '#e2e8f0',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <aside
        style={{
          padding: '16px',
          borderRight: '1px solid #1e293b',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          fontSize: '13px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '16px', margin: 0 }}>Phase 0 GPU &amp; Cut Spike</h1>
          <p style={{ margin: '4px 0 0', color: '#94a3b8', fontSize: '12px' }}>
            Real remeshed BP3D appendix (6 organs, meshopt) + UV cut mask + dissolve + morph +
            30-node XPBD rope + blood droplets + Web Worker vision load.
          </p>
        </div>

        <div style={{ background: '#1e293b', padding: '10px', borderRadius: '8px' }}>
          <div style={{ color: '#94a3b8', fontSize: '11px' }}>DETECTED GPU</div>
          <div
            data-testid="gpu-renderer"
            style={{ fontWeight: 600, marginTop: '2px', wordBreak: 'break-word' }}
          >
            {detected.renderer}
          </div>
          <div style={{ color: '#38bdf8', fontSize: '12px', marginTop: '4px' }}>
            Auto tier: <strong>{detected.tier.toUpperCase()}</strong> ({detected.preset.label})
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label htmlFor="tier-select" style={{ fontSize: '12px', color: '#94a3b8' }}>
            Quality Preset
          </label>
          <select
            id="tier-select"
            data-testid="tier-select"
            value={tier}
            onChange={(e) => setTier(e.target.value as GpuTier)}
            style={{
              padding: '6px 8px',
              borderRadius: '6px',
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
            }}
          >
            <option value="low">Low (UHD 620 — DPR 1.0, 512 mask, MSAA off)</option>
            <option value="balanced">Balanced (Iris Xe — DPR 1.35, 1024 mask, MSAA on)</option>
            <option value="high">High (Discrete — DPR 1.75, 2048 shadow, MSAA on)</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label htmlFor="worker-select" style={{ fontSize: '12px', color: '#94a3b8' }}>
            Vision Web Worker Load
          </label>
          <select
            id="worker-select"
            data-testid="worker-select"
            value={workerMode}
            onChange={(e) => setWorkerMode(e.target.value as WorkerMode)}
            style={{
              padding: '6px 8px',
              borderRadius: '6px',
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
            }}
          >
            <option value="off">Off (Mouse Mode)</option>
            <option value="15hz">Synthetic 15 Hz @ 320×240 (UHD 620 preset)</option>
            <option value="30hz">Synthetic 30 Hz @ 640×480 (Stress)</option>
            <option value="webcam">Real Webcam → Web Worker</option>
          </select>
          {webcamError && <span style={{ color: '#f87171', fontSize: '11px' }}>{webcamError}</span>}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            data-testid="run-benchmark-btn"
            disabled={benchmarkRunning}
            onClick={runStressBenchmark}
            style={{
              flex: 1,
              padding: '8px 10px',
              borderRadius: '6px',
              border: 'none',
              background: benchmarkRunning ? '#475569' : '#0284c7',
              color: '#fff',
              fontWeight: 600,
              cursor: benchmarkRunning ? 'wait' : 'pointer',
            }}
          >
            {benchmarkRunning ? 'Benchmarking (4s)…' : 'Run 4s Stress Benchmark'}
          </button>
          <button
            type="button"
            onClick={() => setResetTick((n) => n + 1)}
            style={{
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid #475569',
              background: 'transparent',
              color: '#e2e8f0',
              cursor: 'pointer',
            }}
          >
            Reset Cut
          </button>
        </div>

        <div
          data-testid="live-telemetry"
          style={{
            background: '#1e293b',
            padding: '10px',
            borderRadius: '8px',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '6px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div>
            FPS: <strong>{telemetry.fps}</strong>
          </div>
          <div>
            P95: <strong>{telemetry.p95Ms} ms</strong>
          </div>
          <div>
            Draw calls: <strong>{telemetry.drawCalls}</strong>
          </div>
          <div>
            Triangles: <strong>{telemetry.triangles.toLocaleString()}</strong>
          </div>
          <div>
            DPR: <strong>{telemetry.effectiveDpr}</strong>
          </div>
          <div>
            Cut open: <strong>{telemetry.cutPct}%</strong>
          </div>
          <div>
            Worker Hz: <strong>{workerMode === 'off' ? 0 : workerTelemetry.hz}</strong>
          </div>
          <div>
            Worker ms: <strong>{workerMode === 'off' ? 0 : workerTelemetry.ms}</strong>
          </div>
          <div>
            Geoms/Tex:{' '}
            <strong>
              {telemetry.geometries}/{telemetry.textures}
            </strong>
          </div>
          <div>
            Heap: <strong>{telemetry.jsHeapMb ?? 'n/a'} MB</strong>
          </div>
        </div>

        {benchmarkResult && (
          <div>
            <div style={{ fontSize: '11px', color: '#4ade80', marginBottom: '4px' }}>
              BENCHMARK RESULT (4s ACTIVE CUT + XPBD + BLOOD)
            </div>
            <pre
              data-testid="benchmark-json"
              style={{
                margin: 0,
                padding: '8px',
                borderRadius: '6px',
                background: '#020617',
                color: '#86efac',
                fontSize: '11px',
                overflowX: 'auto',
              }}
            >
              {JSON.stringify(benchmarkResult, null, 2)}
            </pre>
          </div>
        )}
      </aside>

      <main style={{ position: 'relative' }}>
        <Canvas
          key={`${preset.tier}-${preset.simulatorAntialias}`}
          shadows={preset.enableShadows}
          dpr={[1, preset.maxDpr]}
          gl={{
            antialias: preset.simulatorAntialias,
            powerPreference: 'high-performance',
          }}
          camera={{ position: [0, 0.02, 0.22], fov: 38, near: 0.005, far: 10 }}
        >
          <color attach="background" args={['#111827']} />
          <SurgicalFieldSpike
            key={preset.tier}
            preset={preset}
            autoCutRef={autoCutRef}
            resetTick={resetTick}
            onTelemetry={setTelemetry}
            onBenchmarkFrame={onBenchmarkFrame}
          />
        </Canvas>
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            padding: '6px 10px',
            borderRadius: '6px',
            background: 'rgba(15, 23, 42, 0.8)',
            fontSize: '12px',
            color: '#cbd5e1',
            pointerEvents: 'none',
          }}
        >
          Drag across the dashed McBurney line to incise skin &amp; reveal yellow fat + remeshed
          BodyParts3D appendix
        </div>
      </main>
    </div>
  );
}

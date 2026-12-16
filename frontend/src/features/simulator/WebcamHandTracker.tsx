import { useEffect, useRef, useState } from 'react';
import type { GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { HandGestureProcessor, type Landmark3D, type TrackedHandFrame } from './handGesture';
import { FrameGate, InferenceStats } from './handTracking/frameGate';
import type { FromWorker, HandResultMessage, ToWorker } from './handTracking/protocol';
import styles from './Simulator.module.css';

const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lms: readonly Landmark3D[],
  pinching: boolean,
) {
  ctx.clearRect(0, 0, w, h);
  if (lms.length < 21) return;

  // Mirror X to match the flipped selfie video element
  const pt = (i: number) => ({
    x: (1 - (lms[i]?.x ?? 0)) * w,
    y: (lms[i]?.y ?? 0) * h,
  });

  ctx.lineWidth = 2;
  ctx.strokeStyle = pinching ? '#f0646a' : '#6ee7b7';
  for (const [a, b] of HAND_CONNECTIONS) {
    const p1 = pt(a);
    const p2 = pt(b);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  for (let i = 0; i < 21; i += 1) {
    const p = pt(i);
    const isPinchTip = i === 4 || i === 8;
    ctx.fillStyle = isPinchTip ? (pinching ? '#c9302f' : '#ffffff') : '#f8fafc';
    ctx.beginPath();
    ctx.arc(p.x, p.y, isPinchTip ? 4.5 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Webcam hand tracker + Picture-in-Picture skeleton preview (SRS v2.1 SIM-004).
 * MediaPipe Hand Landmarker runs in a Web Worker (handTracking/handTracker.worker.ts) with
 * local WASM and model files, so inference never blocks the Three.js render loop. The page
 * keeps one camera frame in flight at a time, at most preset.mediaPipeFps per second.
 */
export function WebcamHandTracker({
  preset,
  onHandFrame,
  onStatusChange,
}: {
  preset: GpuQualityPreset;
  onHandFrame: (frame: TrackedHandFrame) => void;
  onStatusChange: (text: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const pipRef = useRef<HTMLDivElement>(null);
  const onHandFrameRef = useRef(onHandFrame);
  const onStatusRef = useRef(onStatusChange);

  const hasCameraApi =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof Worker !== 'undefined';
  const [hudState, setHudState] = useState<'loading' | 'searching' | 'open' | 'pinch' | 'error'>(
    hasCameraApi ? 'loading' : 'error',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(
    hasCameraApi ? null : 'Webcam API unavailable in this browser',
  );

  useEffect(() => {
    onHandFrameRef.current = onHandFrame;
    onStatusRef.current = onStatusChange;
  }, [onHandFrame, onStatusChange]);

  useEffect(() => {
    if (!hasCameraApi) {
      onStatusRef.current('Webcam unavailable');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let worker: Worker | null = null;
    const processor = new HandGestureProcessor();
    const gate = new FrameGate(preset.mediaPipeFps);
    const stats = new InferenceStats();
    const sentAt = new Map<number, number>();
    let lastHud: 'searching' | 'open' | 'pinch' = 'searching';
    let lastStatusUpdate = 0;

    const fail = (message: string) => {
      if (cancelled) return;
      cancelAnimationFrame(rafId);
      setHudState('error');
      setErrorMsg(message);
      onStatusRef.current('Hand tracker error — Mouse active');
    };

    const onResult = (msg: HandResultMessage) => {
      const now = performance.now();
      stats.record(msg.inferMs, now - (sentAt.get(msg.timestampMs) ?? now), now);
      sentAt.delete(msg.timestampMs);

      const frame = processor.process(
        msg.landmarks ?? undefined,
        msg.worldLandmarks ?? undefined,
        msg.handedness,
      );
      onHandFrameRef.current(frame);

      const canvas = overlayRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        drawHandSkeleton(ctx, canvas.width, canvas.height, frame.landmarks, frame.pinching);
      }

      const nextHud: 'searching' | 'open' | 'pinch' = !frame.detected
        ? 'searching'
        : frame.pinching
          ? 'pinch'
          : 'open';
      if (nextHud !== lastHud) {
        lastHud = nextHud;
        setHudState(nextHud);
      }

      const summary = stats.summary();
      if (summary && now - lastStatusUpdate > 750) {
        lastStatusUpdate = now;
        // Exposed for measurement (e2e/perf scripts) without extra React renders.
        const pip = pipRef.current;
        if (pip) {
          pip.dataset.inferMedianMs = String(summary.medianInferMs);
          pip.dataset.inferP95Ms = String(summary.p95InferMs);
          pip.dataset.roundTripMs = String(summary.medianRoundTripMs);
          pip.dataset.resultsHz = String(summary.resultsPerSecond);
        }
        const timing = `Hand worker ${summary.medianInferMs} ms · ${summary.resultsPerSecond} Hz`;
        onStatusRef.current(
          frame.detected
            ? `${timing} · ${frame.pinching ? 'PINCHING' : 'Open'}`
            : `${timing} · Show hand`,
        );
      }
    };

    const sendFrames = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(sendFrames);
      const video = videoRef.current;
      if (!video || !worker || !gate.shouldSend(now, video.currentTime, video.readyState)) return;
      gate.markSent(now, video.currentTime);
      sentAt.set(now, now);
      const target = worker;
      createImageBitmap(video).then(
        (bitmap) => {
          if (cancelled) {
            bitmap.close();
            return;
          }
          const message: ToWorker = { type: 'frame', frame: bitmap, timestampMs: now };
          target.postMessage(message, [bitmap]);
        },
        () => {
          sentAt.delete(now);
          gate.markAnswered();
        },
      );
    };

    const start = async () => {
      try {
        onStatusRef.current('Starting hand-tracking worker…');
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: preset.mediaPipeWidth },
            height: { ideal: preset.mediaPipeHeight },
            frameRate: { ideal: preset.mediaPipeFps },
            facingMode: 'user',
          },
        });
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = mediaStream;
        await video.play();
        if (cancelled) return;

        worker = new Worker(new URL('./handTracking/handTracker.worker.ts', import.meta.url), {
          type: 'module',
          name: 'hand-tracker',
        });
        worker.onerror = (event) => fail(event.message || 'Hand-tracking worker failed to load');
        worker.onmessage = (event: MessageEvent<FromWorker>) => {
          if (cancelled) return;
          const msg = event.data;
          switch (msg.type) {
            case 'ready':
              if (pipRef.current) pipRef.current.dataset.delegate = msg.delegate;
              setHudState('searching');
              onStatusRef.current(`Hand worker ready (${msg.delegate}, ${preset.mediaPipeFps} Hz)`);
              rafId = requestAnimationFrame(sendFrames);
              break;
            case 'result':
              gate.markAnswered();
              onResult(msg);
              break;
            case 'frame_skipped':
              sentAt.delete(msg.timestampMs);
              gate.markAnswered();
              break;
            case 'error':
              if (msg.fatal) fail(msg.message);
              else gate.markAnswered();
              break;
          }
        };
        // On low-tier iGPUs (Intel UHD 620), run MediaPipe on CPU SIMD so Three.js owns the GPU.
        const init: ToWorker = {
          type: 'init',
          wasmBasePath: `${window.location.origin}/mediapipe/wasm`,
          modelAssetPath: `${window.location.origin}/mediapipe/hand_landmarker.task`,
          preferredDelegate: preset.tier === 'low' ? 'CPU' : 'GPU',
        };
        worker.postMessage(init);
      } catch (err: unknown) {
        fail(err instanceof Error ? err.message : 'Could not initialize webcam hand tracking');
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (worker) {
        worker.postMessage({ type: 'close' } satisfies ToWorker);
        worker.terminate();
      }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      onHandFrameRef.current(processor.process(undefined, undefined));
    };
  }, [preset, hasCameraApi]);

  return (
    <div ref={pipRef} className={styles.webcamPip} aria-label="Webcam hand tracking preview">
      <video ref={videoRef} muted playsInline className={styles.webcamVideo} />
      <canvas ref={overlayRef} width={168} height={126} className={styles.webcamOverlay} />
      <div
        className={`${styles.webcamBadge} ${
          hudState === 'pinch'
            ? styles.webcamPinch
            : hudState === 'open'
              ? styles.webcamOpen
              : styles.webcamIdle
        }`}
      >
        {hudState === 'loading' && 'Starting hand tracking…'}
        {hudState === 'searching' && 'Show hand to camera'}
        {hudState === 'open' && 'OPEN · Move to aim'}
        {hudState === 'pinch' && 'PINCH · Operating'}
        {hudState === 'error' && (errorMsg ?? 'Webcam unavailable')}
      </div>
    </div>
  );
}

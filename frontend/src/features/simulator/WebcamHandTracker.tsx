import { useEffect, useRef, useState } from 'react';
import type { GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { HandGestureProcessor, type Landmark3D, type TrackedHandFrame } from './handGesture';
import styles from './Simulator.module.css';

const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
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
 * Real MediaPipe Hand Landmarker webcam tracker + Picture-in-Picture skeleton preview.
 * Loads local WASM (/mediapipe/wasm) and local model (/mediapipe/hand_landmarker.task)
 * with zero external CDN dependencies, throttled to preset.mediaPipeFps (15 Hz on UHD 620).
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
  const onHandFrameRef = useRef(onHandFrame);
  const onStatusRef = useRef(onStatusChange);

  const hasCameraApi =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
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
    let closeLandmarker: (() => void) | null = null;
    const processor = new HandGestureProcessor();

    const start = async () => {
      try {
        onStatusRef.current('Loading MediaPipe Hand Landmarker…');
        const [{ FilesetResolver, HandLandmarker }, mediaStream] = await Promise.all([
          import('@mediapipe/tasks-vision'),
          navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: preset.mediaPipeWidth },
              height: { ideal: preset.mediaPipeHeight },
              frameRate: { ideal: preset.mediaPipeFps },
              facingMode: 'user',
            },
          }),
        ]);

        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = mediaStream;
        await video.play();

        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        // On low-tier iGPUs (Intel UHD 620), run MediaPipe on CPU SIMD so Three.js owns 100% of the GPU
        const preferredDelegate = preset.tier === 'low' ? 'CPU' : 'GPU';
        let landmarker;
        try {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: preferredDelegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.45,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
        } catch {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.45,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
        }

        if (cancelled) {
          landmarker.close();
          return;
        }
        closeLandmarker = () => landmarker.close();
        setHudState('searching');
        onStatusRef.current(`MediaPipe active (${preset.mediaPipeFps} Hz)`);

        const minIntervalMs = Math.round(1000 / Math.max(1, preset.mediaPipeFps));
        let lastInferMs = 0;
        let lastVideoTime = -1;
        let lastHud: 'searching' | 'open' | 'pinch' = 'searching';
        let lastStatusUpdate = 0;

        const loop = (now: number) => {
          if (cancelled) return;
          rafId = requestAnimationFrame(loop);
          if (now - lastInferMs < minIntervalMs) return;
          if (!video || video.readyState < 2 || video.currentTime === lastVideoTime) return;

          lastInferMs = now;
          lastVideoTime = video.currentTime;

          const t0 = performance.now();
          const result = landmarker.detectForVideo(video, now);
          const inferMs = +(performance.now() - t0).toFixed(1);

          const rawHandedness =
            result.handednesses?.[0]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right';
          const frame = processor.process(
            result.landmarks?.[0],
            result.worldLandmarks?.[0],
            rawHandedness,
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
          if (now - lastStatusUpdate > 750) {
            lastStatusUpdate = now;
            onStatusRef.current(
              frame.detected
                ? `Hand tracked (${inferMs} ms) · ${frame.pinching ? 'PINCHING' : 'Open'}`
                : `MediaPipe (${inferMs} ms) · Show hand`,
            );
          }
        };

        rafId = requestAnimationFrame(loop);
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Could not initialize webcam hand tracking';
          setHudState('error');
          setErrorMsg(msg);
          onStatusRef.current('Hand tracker error — Mouse active');
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      closeLandmarker?.();
      if (stream) stream.getTracks().forEach((t) => t.stop());
      onHandFrameRef.current(processor.process(undefined, undefined));
    };
  }, [preset, hasCameraApi]);

  return (
    <div className={styles.webcamPip} aria-label="Webcam hand tracking preview">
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
        {hudState === 'loading' && 'Loading MediaPipe…'}
        {hudState === 'searching' && 'Show hand to camera'}
        {hudState === 'open' && 'OPEN · Move to aim'}
        {hudState === 'pinch' && 'PINCH · Operating'}
        {hudState === 'error' && (errorMsg ?? 'Webcam unavailable')}
      </div>
    </div>
  );
}

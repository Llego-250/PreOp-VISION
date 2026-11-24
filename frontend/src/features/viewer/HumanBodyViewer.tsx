import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Canvas } from '@react-three/fiber';
import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Maximize, Minimize, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { config } from '@/app/config';
import { Button, IconButton, ProgressBar, Spinner } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { usePrefersReducedMotion } from '@/lib/hooks';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { CameraRig } from './CameraRig';
import { Hotspots, type HotspotLabel } from './Hotspots';
import { ModelAsset } from './ModelAsset';
import type { ModelAssetAdapter } from './ModelAssetAdapter';
import { useDefaultModel } from './useModel';
import { supportsWebGL2 } from './webgl';
import styles from './Viewer.module.css';

class ModelErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // FR-028: report the failure; the anatomy selection in the store is untouched.
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type ToolbarPlacement = 'top-right' | 'left' | 'none';

export interface HumanBodyViewerProps {
  hotspots?: HotspotLabel[];
  selectedLabel?: HotspotLabel | null;
  toolbar?: ToolbarPlacement;
  showPanToggle?: boolean;
  showHint?: boolean;
  /** Extra overlay content positioned by the caller (e.g. a "Selected" card). */
  children?: ReactNode;
  className?: string;
  label?: string;
}

/**
 * HumanBodyViewer (SRS §9.2): Three.js scene, loader, raycasting, camera and highlighting.
 * Mounted once per workspace route so view changes never reload the model (FR-001).
 */
export function HumanBodyViewer({
  hotspots = [],
  selectedLabel = null,
  toolbar = 'top-right',
  showPanToggle = false,
  showHint = false,
  children,
  className,
  label,
}: HumanBodyViewerProps) {
  const { t } = useTranslation('explorer');
  const { t: tc } = useTranslation();
  const [webgl] = useState(supportsWebGL2);
  const model = useDefaultModel();
  const loadState = useAnatomyStore((s) => s.loadState);
  const progress = useAnatomyStore((s) => s.loadProgress);
  const interactionMode = useAnatomyStore((s) => s.interactionMode);
  const userReduceMotion = useSession((s) => s.user?.reduceMotion ?? false);
  const reduceMotion = usePrefersReducedMotion(userReduceMotion);
  const [attempt, setAttempt] = useState(0);
  const [adapter, setAdapter] = useState<ModelAssetAdapter | null>(null);
  const adapterRef = useRef<ModelAssetAdapter | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const onAdapter = useCallback((next: ModelAssetAdapter | null) => {
    adapterRef.current = next;
    setAdapter(next);
  }, []);
  const getAdapter = useCallback(() => adapterRef.current, []);

  // Publish model identity + capabilities to the store (single source for every panel).
  useEffect(() => {
    const store = useAnatomyStore.getState();
    if (!webgl) {
      store.setLoadState('unsupported');
    } else if (model.isError) {
      store.setLoadState('error');
    } else if (model.manifest && model.index) {
      const { modelId, modelVersion, displayName, defaultCamera } = model.manifest;
      if (store.model?.modelId !== modelId || store.model.modelVersion !== modelVersion) {
        store.setModel({ modelId, modelVersion, displayName }, model.index, defaultCamera);
      }
      if (store.loadState !== 'ready') store.setLoadState('loading', null);
    } else {
      store.setLoadState('fetching-manifest');
    }
    // Capabilities are still useful without WebGL (text-only gating); keep them when available.
    if (!webgl && model.manifest && model.index && !store.capabilities) {
      store.setModel(
        {
          modelId: model.manifest.modelId,
          modelVersion: model.manifest.modelVersion,
          displayName: model.manifest.displayName,
        },
        model.index,
        model.manifest.defaultCamera,
      );
    }
  }, [webgl, model.isError, model.manifest, model.index]);

  // Replacing the model frees the previous asset's parsed cache (GPU buffers are freed by the adapter).
  const assetUri = model.manifest?.assetUri;
  useEffect(
    () => () => {
      if (assetUri) useLoader.clear(GLTFLoader, assetUri);
    },
    [assetUri],
  );

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen?.();
  };

  const retry = () => {
    if (model.isError) void model.refetch();
    if (assetUri) useLoader.clear(GLTFLoader, assetUri);
    useAnatomyStore.getState().setLoadState('loading', null);
    setAttempt((n) => n + 1);
  };

  const send = useAnatomyStore.getState().sendCamera;
  const ready = loadState === 'ready';
  const tools = toolbar !== 'none' && webgl && (
    <div
      className={clsx(
        styles.toolbar,
        toolbar === 'left' ? styles.toolbarLeft : styles.toolbarTopRight,
      )}
      role="toolbar"
      aria-label={t('controls.label')}
    >
      {toolbar === 'left' && (
        <IconButton
          size="sm"
          label={t('viewer.reset')}
          icon={<RotateCcw size={16} />}
          disabled={!ready}
          onClick={() => send({ kind: 'reset' })}
        />
      )}
      {showPanToggle && (
        <IconButton
          size="sm"
          label={t('viewer.panMode')}
          icon={<Move size={16} />}
          pressed={interactionMode === 'pan'}
          disabled={!ready}
          onClick={() =>
            useAnatomyStore
              .getState()
              .setInteractionMode(interactionMode === 'pan' ? 'orbit' : 'pan')
          }
        />
      )}
      <IconButton
        size="sm"
        label={t('viewer.zoomIn')}
        icon={<ZoomIn size={16} />}
        disabled={!ready}
        onClick={() => send({ kind: 'zoom', direction: 1 })}
      />
      <IconButton
        size="sm"
        label={t('viewer.zoomOut')}
        icon={<ZoomOut size={16} />}
        disabled={!ready}
        onClick={() => send({ kind: 'zoom', direction: -1 })}
      />
      {toolbar !== 'left' && (
        <IconButton
          size="sm"
          label={t('viewer.reset')}
          icon={<RotateCcw size={16} />}
          disabled={!ready}
          onClick={() => send({ kind: 'reset' })}
        />
      )}
      <IconButton
        size="sm"
        label={fullscreen ? t('viewer.exitFullscreen') : t('viewer.fullscreen')}
        icon={fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
        onClick={toggleFullscreen}
      />
    </div>
  );

  return (
    <div ref={frameRef} className={clsx(styles.frame, className)}>
      <div className={styles.stage} role="img" aria-label={label ?? t('viewer.label')}>
        {webgl && model.manifest && model.index && (
          <Canvas
            key={attempt}
            frameloop="demand"
            dpr={[1, config.maxDpr]}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            camera={{
              fov: model.manifest.defaultCamera.fov ?? 35,
              near: model.manifest.defaultCamera.near ?? 0.01,
              far: model.manifest.defaultCamera.far ?? 50,
              position: model.manifest.defaultCamera.position,
            }}
          >
            <ambientLight intensity={0.55} />
            <hemisphereLight args={['#fff6f4', '#c9b4b6', 0.6]} />
            <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
            <directionalLight position={[-3, 2, -2]} intensity={0.45} />
            <ModelErrorBoundary onError={() => useAnatomyStore.getState().setLoadState('error')}>
              <Suspense fallback={null}>
                <ModelAsset
                  url={model.manifest.assetUri}
                  index={model.index}
                  onAdapter={onAdapter}
                />
              </Suspense>
            </ModelErrorBoundary>
            <CameraRig
              defaultCamera={model.manifest.defaultCamera}
              reduceMotion={reduceMotion}
              getAdapter={getAdapter}
            />
            <Hotspots adapter={adapter} labels={hotspots} selectedLabel={selectedLabel} />
          </Canvas>
        )}
      </div>

      {(loadState === 'loading' || loadState === 'fetching-manifest') && webgl && (
        <div className={styles.overlay} role="status">
          <p>{t('viewer.loading')}</p>
          {progress !== null ? (
            <div className={styles.progress}>
              <ProgressBar value={progress} label={t('viewer.progress')} />
              <span>{progress}%</span>
            </div>
          ) : (
            <Spinner label={t('viewer.loading')} />
          )}
        </div>
      )}
      {loadState === 'error' && (
        <div className={styles.overlay} role="alert">
          <p>{model.isError ? t('viewer.manifestError') : t('viewer.error')}</p>
          <Button size="sm" variant="primary" iconLeft={<RotateCcw size={14} />} onClick={retry}>
            {tc('actions.retry')}
          </Button>
        </div>
      )}
      {!webgl && (
        <div className={styles.overlay} role="status">
          <p>{t('viewer.unsupported')}</p>
        </div>
      )}

      {tools}
      {showHint && ready && <p className={styles.hint}>{t('viewer.hint')}</p>}
      {children}
    </div>
  );
}

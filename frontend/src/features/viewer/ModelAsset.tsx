import { useEffect, useRef, useState } from 'react';
import { useCursor } from '@react-three/drei';
import { useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { checkCapability, type CapabilityIndex } from './capabilities';
import { ModelAssetAdapter } from './ModelAssetAdapter';

/** Pointer travel (px) above which a click is an orbit drag, not a selection. */
const DRAG_TOLERANCE = 5;

function configureLoader(loader: GLTFLoader) {
  // Meshopt decoder is bundled (no CDN fetch). Add DRACOLoader when an approved asset needs it (ASSET-009).
  loader.setMeshoptDecoder(MeshoptDecoder);
}

function reportProgress(event: ProgressEvent) {
  if (event.lengthComputable && event.total > 0) {
    useAnatomyStore
      .getState()
      .setLoadState('loading', Math.round((event.loaded / event.total) * 100));
  }
}

/** Loads the GLB, owns the adapter for its lifetime, and turns clicks into selections. */
export function ModelAsset({
  url,
  index,
  onAdapter,
}: {
  url: string;
  index: CapabilityIndex;
  onAdapter: (adapter: ModelAssetAdapter | null) => void;
}) {
  const gltf = useLoader(GLTFLoader, url, configureLoader, reportProgress);
  const invalidate = useThree((s) => s.invalidate);
  const adapterRef = useRef<ModelAssetAdapter | null>(null);
  const [hovering, setHovering] = useState(false);
  useCursor(hovering);

  useEffect(() => {
    const adapter = new ModelAssetAdapter(gltf.scene, index);
    adapterRef.current = adapter;
    if (adapter.missingNodes.length)
      console.warn(
        `[viewer] manifest references ${adapter.missingNodes.length} missing scene node(s)`,
      );
    const apply = () => {
      adapter.apply(useAnatomyStore.getState());
      invalidate();
    };
    apply();
    // Re-apply only when a visual slice changes (camera commits don't touch materials).
    const unsubscribe = useAnatomyStore.subscribe((state, prev) => {
      if (
        state.selectedId !== prev.selectedId ||
        state.hiddenIds !== prev.hiddenIds ||
        state.visibleSet !== prev.visibleSet ||
        state.opacity !== prev.opacity ||
        state.emphasisIds !== prev.emphasisIds
      ) {
        apply();
      }
    });
    onAdapter(adapter);
    useAnatomyStore.getState().setLoadState('ready');
    return () => {
      unsubscribe();
      onAdapter(null);
      adapterRef.current = null;
      adapter.dispose();
    };
  }, [gltf, index, invalidate, onAdapter]);

  const selectableHit = (intersections: ThreeEvent<PointerEvent | MouseEvent>['intersections']) => {
    const adapter = adapterRef.current;
    if (!adapter) return null;
    const result = adapter.pick(intersections);
    // FR-023/024: only a manifest-mapped, selectable component may change the selection.
    if (result.kind !== 'hit') return null;
    return checkCapability(useAnatomyStore.getState().capabilities, result.anatomyId, 'select')
      .allowed
      ? result.anatomyId
      : null;
  };

  return (
    <primitive
      object={gltf.scene}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        if (event.delta > DRAG_TOLERANCE) return;
        const id = selectableHit(event.intersections);
        if (id) useAnatomyStore.getState().setSelected(id, 'viewer');
      }}
      onPointerMove={(event: ThreeEvent<PointerEvent>) => {
        setHovering(Boolean(selectableHit(event.intersections)));
      }}
      onPointerOut={() => setHovering(false)}
    />
  );
}

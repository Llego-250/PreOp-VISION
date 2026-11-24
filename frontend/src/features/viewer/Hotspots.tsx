import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import type { Vector3 } from 'three';
import { useAnatomyStore } from '@/stores/anatomyStore';
import type { ModelAssetAdapter } from './ModelAssetAdapter';
import styles from './Viewer.module.css';

export interface HotspotLabel {
  id: string;
  name: string;
  detail?: string;
}

/**
 * DOM labels anchored to structures. The selected structure gets a pin + label card;
 * authored hotspots (organ view) get small clickable pins. Positions update inside
 * drei's frame loop — no React re-render per frame.
 */
export function Hotspots({
  adapter,
  labels,
  selectedLabel,
}: {
  adapter: ModelAssetAdapter | null;
  labels: HotspotLabel[];
  selectedLabel: HotspotLabel | null;
}) {
  const selectedId = useAnatomyStore((s) => s.selectedId);
  const hiddenIds = useAnatomyStore((s) => s.hiddenIds);
  const visibleSet = useAnatomyStore((s) => s.visibleSet);
  const centers = useMemo(() => {
    const next: Record<string, Vector3> = {};
    if (!adapter) return next;
    const ids = new Set(labels.map((l) => l.id));
    if (selectedLabel) ids.add(selectedLabel.id);
    for (const id of ids) {
      if (!adapter.isVisible(id)) continue;
      const center = adapter.center(id);
      if (center) next[id] = center;
    }
    return next;
    // hiddenIds / visibleSet change mesh visibility inside the adapter, so they are real dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, labels, selectedLabel, hiddenIds, visibleSet]);

  return (
    <>
      {labels
        .filter((l) => l.id !== selectedId && centers[l.id])
        .map((l) => (
          <Html key={l.id} position={centers[l.id]} center zIndexRange={[20, 0]}>
            <button
              type="button"
              className={styles.pin}
              onClick={() => useAnatomyStore.getState().setSelected(l.id, 'viewer')}
            >
              <span className={styles.pinDot} aria-hidden="true" />
              <span className={styles.pinLabel}>{l.name}</span>
            </button>
          </Html>
        ))}
      {selectedLabel && centers[selectedLabel.id] && (
        <Html position={centers[selectedLabel.id]} center zIndexRange={[30, 0]}>
          <div className={styles.selectedPin}>
            <span className={styles.pinDot} aria-hidden="true" />
            <span className={styles.selectedCard}>
              <strong>{selectedLabel.name}</strong>
              {selectedLabel.detail && <span>{selectedLabel.detail}</span>}
            </span>
          </div>
        </Html>
      )}
    </>
  );
}

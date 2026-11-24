import { Eye, EyeOff, Info, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { StudyLayer } from '@/api/schemas';
import { Button, IconButton, Slider, Tooltip } from '@/components/ui';
import { checkGroupCapability } from '@/features/viewer/capabilities';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useDenialText } from '../body/ViewerControlBar';
import styles from '../Explorer.module.css';

const LAYER_COLOR: Record<string, string> = {
  surface: 'var(--pv-layer-surface)',
  couinaud: 'var(--pv-layer-couinaud)',
  artery: 'var(--pv-layer-artery)',
  portal: 'var(--pv-layer-portal)',
  hepvein: 'var(--pv-layer-hepvein)',
  biliary: 'var(--pv-layer-biliary)',
  nerve: 'var(--pv-layer-nerve)',
};

/** Layer list for the 3D organ viewer: visibility + opacity per declared visibility group (FR-029/032). */
export function LayersPanel({
  layers,
  onOpenGuide,
  disabledReason,
}: {
  layers: StudyLayer[];
  onOpenGuide: () => void;
  disabledReason: string | null;
}) {
  const { t } = useTranslation('explorer');
  const { t: tc } = useTranslation();
  const denial = useDenialText();
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const hiddenIds = useAnatomyStore((s) => s.hiddenIds);
  const opacity = useAnatomyStore((s) => s.opacity);
  const model = useAnatomyStore((s) => s.model);

  const showAll = () => {
    const store = useAnatomyStore.getState();
    for (const layer of layers) {
      if (!layer.groupName) continue;
      store.setGroupHidden(layer.groupName, false);
      store.setOpacity(capabilities?.groups[layer.groupName] ?? [], 1);
    }
  };

  return (
    <div className={styles.panelStack}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>
          <Layers size={16} aria-hidden="true" /> {t('organ.layers')}
        </h2>
        <Button size="sm" onClick={showAll} disabled={Boolean(disabledReason)}>
          {t('organ.showAll')}
        </Button>
      </div>
      <ul className={styles.layerList}>
        {layers.map((layer) => {
          const ids = layer.groupName ? (capabilities?.groups[layer.groupName] ?? []) : [];
          const hideCheck = checkGroupCapability(capabilities, layer.groupName, 'hide');
          const opacityCheck = checkGroupCapability(capabilities, layer.groupName, 'opacity');
          const notAddressable = !layer.groupName || ids.length === 0;
          const hideReason =
            disabledReason ??
            (notAddressable
              ? tc('capability.notAddressable', { version: model?.modelVersion ?? '' })
              : denial(hideCheck));
          const opacityReason =
            disabledReason ?? (notAddressable ? hideReason : denial(opacityCheck));
          const hidden = ids.length > 0 && ids.every((id) => hiddenIds.includes(id));
          const value = Math.round(
            (ids.length ? Math.min(...ids.map((id) => opacity[id] ?? 1)) : 1) * 100,
          );
          return (
            <li key={layer.label} className={styles.layer}>
              <div className={styles.layerHead}>
                <span
                  className={styles.layerDot}
                  style={{ background: LAYER_COLOR[layer.color] ?? layer.color }}
                  aria-hidden="true"
                />
                <span className={styles.layerName}>{layer.label}</span>
                <Tooltip content={hideReason} placement="bottom">
                  {(describedBy) => (
                    <IconButton
                      size="sm"
                      label={t('organ.layerVisibility', { name: layer.label })}
                      icon={hidden || notAddressable ? <EyeOff size={15} /> : <Eye size={15} />}
                      pressed={!hidden && !notAddressable}
                      disabled={Boolean(hideReason)}
                      aria-describedby={describedBy}
                      onClick={() =>
                        layer.groupName &&
                        useAnatomyStore.getState().setGroupHidden(layer.groupName, !hidden)
                      }
                    />
                  )}
                </Tooltip>
              </div>
              {notAddressable ? (
                <p className={styles.layerNote}>
                  <Info size={12} aria-hidden="true" />{' '}
                  {tc('capability.notAddressable', { version: model?.modelVersion ?? '' })}
                </p>
              ) : (
                <div className={styles.layerOpacity}>
                  <span aria-hidden="true">{t('controls.opacity')}</span>
                  <Slider
                    label={t('organ.layerOpacity', { name: layer.label })}
                    min={10}
                    max={100}
                    step={10}
                    value={value}
                    valueText={`${value}%`}
                    disabled={Boolean(opacityReason) || hidden}
                    onChange={(e) =>
                      useAnatomyStore.getState().setOpacity(ids, Number(e.target.value) / 100)
                    }
                  />
                  <span className={styles.opacityValue}>{value}%</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Button variant="primary" block onClick={onOpenGuide}>
        {t('organ.openGuide')}
      </Button>
    </div>
  );
}

import { Eye, EyeOff, Focus, Move, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStructure } from '@/api/queries';
import { Button, IconButton, Slider, Tooltip } from '@/components/ui';
import { checkCapability, type CapabilityCheck } from '@/features/viewer/capabilities';
import { isComponentVisible, useAnatomyStore } from '@/stores/anatomyStore';
import styles from '../Explorer.module.css';

/** Turn a capability denial into user-facing text (manifest-authored reason first — FR-034). */
export function useDenialText() {
  const { t } = useTranslation();
  return (check: CapabilityCheck): string | null => {
    if (check.allowed) return null;
    return check.message ?? t(`capability.${check.reason}`, { expected: '', loaded: '' });
  };
}

/**
 * Bottom viewer controls (SRS §4.2): pan, visibility, isolate/restore and opacity.
 * Every control is capability-gated from the manifest and explains itself when disabled.
 */
export function ViewerControlBar() {
  const { t } = useTranslation('explorer');
  const denial = useDenialText();
  const selectedId = useAnatomyStore((s) => s.selectedId);
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const hiddenIds = useAnatomyStore((s) => s.hiddenIds);
  const isolatedGroup = useAnatomyStore((s) => s.isolatedGroup);
  const opacity = useAnatomyStore((s) => s.opacity);
  const mode = useAnatomyStore((s) => s.interactionMode);
  const ready = useAnatomyStore((s) => s.loadState === 'ready');
  const structure = useStructure(selectedId);
  const name = structure.data?.name ?? '';

  const noSelection = t('controls.selectFirst');
  const hide = selectedId ? checkCapability(capabilities, selectedId, 'hide') : null;
  const iso = selectedId ? checkCapability(capabilities, selectedId, 'isolate') : null;
  const op = selectedId ? checkCapability(capabilities, selectedId, 'opacity') : null;
  const hidden = selectedId
    ? !isComponentVisible({ hiddenIds, visibleSet: null }, selectedId)
    : false;
  const value = selectedId ? Math.round((opacity[selectedId] ?? 1) * 100) : 100;

  const hideReason = !selectedId ? noSelection : hide && denial(hide);
  const isoReason = isolatedGroup ? null : !selectedId ? noSelection : iso && denial(iso);
  const opReason = !selectedId ? noSelection : op && denial(op);

  return (
    <div className={styles.controlBar} role="toolbar" aria-label={t('controls.label')}>
      <IconButton
        size="sm"
        label={t('viewer.panMode')}
        icon={<Move size={16} />}
        pressed={mode === 'pan'}
        disabled={!ready}
        onClick={() =>
          useAnatomyStore.getState().setInteractionMode(mode === 'pan' ? 'orbit' : 'pan')
        }
      />
      <Tooltip content={hideReason}>
        {(describedBy) => (
          <IconButton
            size="sm"
            label={
              selectedId
                ? hidden
                  ? t('controls.show', { name })
                  : t('controls.hide', { name })
                : t('controls.hideGeneric')
            }
            icon={hidden ? <EyeOff size={16} /> : <Eye size={16} />}
            pressed={hidden}
            disabled={Boolean(hideReason) || !ready}
            aria-describedby={describedBy}
            onClick={() => selectedId && useAnatomyStore.getState().toggleHidden(selectedId)}
          />
        )}
      </Tooltip>
      <Tooltip content={isoReason}>
        {(describedBy) => (
          <Button
            size="sm"
            iconLeft={<Focus size={15} />}
            aria-pressed={Boolean(isolatedGroup)}
            aria-describedby={describedBy}
            disabled={Boolean(isoReason) || !ready}
            onClick={() => {
              const store = useAnatomyStore.getState();
              if (store.isolatedGroup) store.exitIsolation();
              else if (store.isolateSelected() && selectedId)
                store.sendCamera({ kind: 'frame', ids: store.visibleSet ?? [selectedId] });
            }}
          >
            {isolatedGroup ? t('controls.exitIsolation') : t('controls.isolate')}
          </Button>
        )}
      </Tooltip>
      <Button
        size="sm"
        iconLeft={<RotateCcw size={15} />}
        disabled={!ready}
        onClick={() => {
          useAnatomyStore.getState().restoreFullBody();
          useAnatomyStore.getState().sendCamera({ kind: 'reset' });
        }}
      >
        {t('controls.restore')}
      </Button>
      <div className={styles.opacity}>
        <span className={styles.opacityLabel} aria-hidden="true">
          {t('controls.opacity')}
        </span>
        <Tooltip content={opReason}>
          {(describedBy) => (
            <Slider
              label={selectedId ? t('controls.opacityFor', { name }) : t('controls.opacity')}
              min={10}
              max={100}
              step={10}
              value={value}
              valueText={`${value}%`}
              disabled={Boolean(opReason) || !ready}
              aria-describedby={describedBy}
              onChange={(e) =>
                selectedId &&
                useAnatomyStore.getState().setOpacity([selectedId], Number(e.target.value) / 100)
              }
            />
          )}
        </Tooltip>
        <span className={styles.opacityValue}>{value}%</span>
      </div>
    </div>
  );
}

import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '@/components/ui';
import { isMapped } from '@/features/viewer/capabilities';
import { useAnatomyStore } from '@/stores/anatomyStore';
import styles from './Study.module.css';

/**
 * Linked structure chip (FR-038/039). Always selects the catalogue record; it
 * highlights in 3D only when the loaded manifest maps it and the content's model
 * version matches. Otherwise it is marked text-only with the reason.
 */
export function StructureChip({
  anatomyId,
  label,
  compatible = true,
  incompatibleReason,
}: {
  anatomyId: string;
  label: string;
  compatible?: boolean;
  incompatibleReason?: string;
}) {
  const { t } = useTranslation('study');
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const selected = useAnatomyStore((s) => s.selectedId === anatomyId);
  const mapped = isMapped(capabilities, anatomyId) && compatible;
  const reason = !compatible
    ? incompatibleReason
    : mapped
      ? null
      : t('guide.chipTextOnly', { name: label });
  return (
    <Tooltip content={reason}>
      {(describedBy) => (
        <button
          type="button"
          className={clsx(
            styles.chip,
            !mapped && styles.chipTextOnly,
            selected && styles.chipSelected,
          )}
          aria-pressed={selected}
          aria-label={mapped ? t('guide.chip3d', { name: label }) : undefined}
          aria-describedby={describedBy}
          data-mapped={mapped}
          onClick={() => useAnatomyStore.getState().setSelected(anatomyId, 'guide')}
        >
          {label}
        </button>
      )}
    </Tooltip>
  );
}

import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useStructure } from '@/api/queries';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useStudyStore } from '@/stores/studyStore';
import styles from './Explorer.module.css';

/**
 * TopNavigation status notch (FR-002/003/004): selected structure, module and viewer
 * state — ready, loading, error or study tour. Reads the same selected ID as every panel.
 */
export function StatusNotch({ actions }: { actions?: React.ReactNode }) {
  const { t } = useTranslation('explorer');
  const selectedId = useAnatomyStore((s) => s.selectedId);
  const loadState = useAnatomyStore((s) => s.loadState);
  const progress = useAnatomyStore((s) => s.loadProgress);
  const model = useAnatomyStore((s) => s.model);
  const viewLabel = useAnatomyStore((s) => s.viewLabel);
  const tour = useStudyStore((s) => s.tour);
  const structure = useStructure(selectedId);

  const state = tour
    ? { tone: 'tour', text: t('notch.tour', { step: tour.stepIndex + 1, total: tour.stepCount }) }
    : loadState === 'ready'
      ? { tone: 'ready', text: t('notch.ready') }
      : loadState === 'error'
        ? { tone: 'error', text: t('notch.error') }
        : loadState === 'unsupported'
          ? { tone: 'error', text: t('notch.unsupported') }
          : {
              tone: 'loading',
              text:
                progress !== null
                  ? t('notch.loadingPct', { percent: progress })
                  : t('notch.loading'),
            };

  return (
    <div className={styles.notch} role="status" aria-live="polite" aria-label={t('notch.label')}>
      <span className={clsx(styles.notchDot, styles[`dot-${state.tone}`])} aria-hidden="true" />
      <span className={styles.notchState}>{state.text}</span>
      <span className={styles.notchName}>
        {structure.data?.name ?? (selectedId ? '…' : t('notch.nothingSelected'))}
      </span>
      <span className={styles.notchMeta}>
        {[structure.data ? `${structure.data.systemName} system` : null, model?.displayName]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <span className={styles.notchView}>
        {loadState === 'ready' ? t(`notch.views.${viewLabel}`) : null}
      </span>
      {actions && <span className={styles.notchActions}>{actions}</span>}
    </div>
  );
}

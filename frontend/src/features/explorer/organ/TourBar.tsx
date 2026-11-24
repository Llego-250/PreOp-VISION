import { ChevronLeft, ChevronRight, Route } from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import type { TourStep } from '@/api/schemas';
import { Button } from '@/components/ui';
import { useStudyStore } from '@/stores/studyStore';
import styles from '../Explorer.module.css';

/** Dark guided-tour bar: step x of n, progress segments, previous / next / exit. No score, no timer. */
export function TourBar({
  step,
  stepIndex,
  total,
  disabled3d,
}: {
  step: TourStep;
  stepIndex: number;
  total: number;
  disabled3d: boolean;
}) {
  const { t } = useTranslation('explorer');
  const goToStep = useStudyStore((s) => s.goToStep);
  const exitTour = useStudyStore((s) => s.exitTour);
  const last = stepIndex === total - 1;
  return (
    <section className={styles.tourBar} aria-label={t('tour.label')}>
      <span className={styles.tourIcon} aria-hidden="true">
        <Route size={18} />
      </span>
      <div className={styles.tourText}>
        <p className={styles.tourStep} aria-live="polite">
          <strong>{t('tour.step', { step: stepIndex + 1, total })}</strong>
          <span>{step.title}</span>
        </p>
        <p className={styles.tourBody}>
          {disabled3d ? `${step.text} ${t('tour.disabled3d')}` : step.text}
        </p>
        <div className={styles.tourProgress} aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={clsx(styles.tourSeg, i <= stepIndex && styles.tourSegDone)} />
          ))}
        </div>
      </div>
      <div className={styles.tourActions}>
        <Button
          size="sm"
          variant="dark"
          iconLeft={<ChevronLeft size={15} />}
          disabled={stepIndex === 0}
          onClick={() => goToStep(stepIndex - 1)}
        >
          {t('tour.previous')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          iconRight={last ? undefined : <ChevronRight size={15} />}
          onClick={() => (last ? exitTour() : goToStep(stepIndex + 1))}
        >
          {last ? t('tour.finish') : t('tour.next')}
        </Button>
        <Button size="sm" variant="ghost" className={styles.tourExit} onClick={exitTour}>
          {t('tour.exit')}
        </Button>
      </div>
    </section>
  );
}

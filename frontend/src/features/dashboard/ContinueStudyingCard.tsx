import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useStudyProfile, useStudyProfiles, useStudyProgress } from '@/api/queries';
import { paths } from '@/app/paths';
import { OrganIcon } from '@/components/icons/OrganIcon';
import { ButtonLink, Card, ErrorState, ProgressBar, Skeleton } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { coveragePercent } from '@/lib/coverage';
import { OrganArt } from './OrganArt';
import styles from './Dashboard.module.css';

function greetingKey(hour: number) {
  if (hour < 12) return 'greeting.morning' as const;
  if (hour < 18) return 'greeting.afternoon' as const;
  return 'greeting.evening' as const;
}

/** Most recently opened profile that is not complete; otherwise the first unstarted one. */
function useContinueTarget() {
  const progress = useStudyProgress();
  const profiles = useStudyProfiles();
  const target = useMemo(() => {
    const list = progress.data?.results ?? [];
    const inProgress = list
      .filter((p) => p.percent < 100)
      .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))[0];
    if (inProgress) return { profileId: inProgress.profileId, progress: inProgress };
    const unstarted = profiles.data?.results.find((p) => !list.some((x) => x.profileId === p.id));
    return unstarted ? { profileId: unstarted.id, progress: undefined } : null;
  }, [progress.data, profiles.data]);
  return {
    target,
    isPending: progress.isPending || profiles.isPending,
    isError: progress.isError || profiles.isError,
    refetch: () => void Promise.all([progress.refetch(), profiles.refetch()]),
  };
}

export function ContinueStudyingCard() {
  const { t } = useTranslation('dashboard');
  const user = useSession((s) => s.user);
  const { target, isPending, isError, refetch } = useContinueTarget();
  const profile = useStudyProfile(target?.profileId ?? null);
  const progress = target?.progress;

  const greeting = t(greetingKey(new Date().getHours()), { name: user?.firstName ?? '' });

  if (isError || profile.isError) {
    return (
      <Card as="section" aria-label={greeting}>
        <ErrorState onRetry={() => (profile.isError ? void profile.refetch() : refetch())} />
      </Card>
    );
  }

  if (!isPending && !target) {
    return (
      <Card as="section" aria-labelledby="continue-title">
        <p className={styles.greeting}>{greeting}</p>
        <h1 id="continue-title" className={styles.continueTitle}>
          {t('continue.startTitle')}
        </h1>
        <p className={styles.continueText}>{t('continue.empty')}</p>
        <div className={styles.continueActions}>
          <ButtonLink to={paths.library()} variant="primary" iconRight={<ArrowRight size={16} />}>
            {t('continue.browse')}
          </ButtonLink>
        </div>
      </Card>
    );
  }

  const p = profile.data;
  if (isPending || !p) {
    return (
      <Card as="section" aria-busy="true" aria-label={greeting} className={styles.continue}>
        <div style={{ display: 'grid', gap: 12 }}>
          <Skeleton width={160} />
          <Skeleton width="70%" height={40} />
          <Skeleton width="50%" height={40} />
          <Skeleton width="80%" />
          <Skeleton width={320} height={8} />
        </div>
        <Skeleton height={180} />
      </Card>
    );
  }

  const sections = [...p.sections].sort((a, b) => a.order - b.order);
  const reviewedIds = new Set(progress?.reviewedSectionIds ?? []);
  const next = sections.find((s) => !reviewedIds.has(s.id));
  const reviewed = progress?.reviewed ?? 0;
  const total = progress?.total ?? sections.length;
  const percent = progress?.percent ?? coveragePercent(reviewed, total);
  const minutes = Math.max(1, Math.round(p.estimatedMinutes / Math.max(p.sectionCount, 1)));
  const organ = p.structureName.toLocaleLowerCase();
  const tourId = p.tourIds[0];

  return (
    <Card as="section" aria-labelledby="continue-title" className={styles.continue}>
      <div>
        <p className={styles.greeting}>{greeting}</p>
        <h1 id="continue-title" className={styles.continueTitle}>
          {progress ? t('continue.title') : t('continue.startTitle')}{' '}
          <strong>{t('continue.organ', { organ })}</strong>
        </h1>
        <p className={styles.continueText}>
          {next ? (
            <Trans
              t={t}
              i18nKey="continue.nextSection"
              values={{ section: next.title, minutes }}
              components={{ strong: <strong /> }}
            />
          ) : (
            t('continue.allReviewed')
          )}{' '}
          {progress &&
            progress.profileVersion < progress.latestProfileVersion &&
            t('continue.newerVersion', { version: p.contentVersion })}
        </p>
        <div className={styles.progressRow}>
          <div className={styles.progressMeta}>
            <span>{t('continue.reviewed', { reviewed, total })}</span>
            <strong>{percent}%</strong>
          </div>
          <ProgressBar
            value={percent}
            label={t('continue.progressLabel', { organ: p.structureName })}
          />
        </div>
        <div className={styles.continueActions}>
          <ButtonLink
            to={paths.explorer({
              view: 'guide',
              structure: p.structureId,
              profile: p.id,
              section: next?.id ?? sections[0]?.id,
            })}
            variant="primary"
            iconRight={<ArrowRight size={16} />}
          >
            {progress ? t('continue.resume') : t('continue.start')}
          </ButtonLink>
          {tourId && (
            <ButtonLink
              to={paths.explorer({
                view: 'organ',
                structure: p.structureId,
                profile: p.id,
                tour: tourId,
              })}
              iconLeft={<OrganIcon name="tour" size={16} />}
            >
              {t('continue.tour')}
            </ButtonLink>
          )}
        </div>
      </div>
      <div className={styles.organFrame}>
        <OrganArt
          structureId={p.structureId}
          systemId={p.systemId}
          alt={t('continue.imageAlt', { organ })}
        />
      </div>
    </Card>
  );
}

import { useMemo } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  useBookmarks,
  useRecommendations,
  useStudyProfiles,
  useStudyProgress,
  useStudyTime,
  useSystems,
} from '@/api/queries';
import { paths } from '@/app/paths';
import { OrganIcon, structureIcon } from '@/components/icons/OrganIcon';
import { ButtonLink, Card, CardHeader, ErrorState, ProgressBar, Skeleton } from '@/components/ui';
import { coverageBySystem } from '@/lib/coverage';
import { formatDuration, formatRelative } from '@/lib/format';
import { ContinueStudyingCard } from './ContinueStudyingCard';
import { WeeklyStudyCard } from './WeeklyStudyCard';
import styles from './Dashboard.module.css';

function StatTile({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number;
  sub: string;
  loading: boolean;
}) {
  return (
    <Card padding="md">
      <p className={styles.statLabel}>{label}</p>
      {loading ? (
        <Skeleton width="45%" height={36} className={styles.statValue} />
      ) : (
        <p className={styles.statValue}>{value}</p>
      )}
      <p className={styles.statSub}>{sub}</p>
    </Card>
  );
}

function StatTiles() {
  const { t } = useTranslation('dashboard');
  const progress = useStudyProgress();
  const profiles = useStudyProfiles();
  const bookmarks = useBookmarks();
  const time = useStudyTime();
  const list = progress.data?.results ?? [];
  const organsStudied = list.filter((p) => p.reviewed > 0).length;
  const sections = list.reduce((sum, p) => sum + p.reviewed, 0);
  return (
    <section aria-label={t('stats.label')} className={styles.stats}>
      <StatTile
        label={t('stats.organs')}
        value={organsStudied}
        sub={t('stats.organsSub', { total: profiles.data?.count ?? 0 })}
        loading={progress.isPending || profiles.isPending}
      />
      <StatTile
        label={t('stats.sections')}
        value={sections}
        sub={t('stats.sectionsSub')}
        loading={progress.isPending}
      />
      <StatTile
        label={t('stats.bookmarks')}
        value={bookmarks.data?.count ?? 0}
        sub={t('stats.bookmarksSub')}
        loading={bookmarks.isPending}
      />
      <StatTile
        label={t('stats.time')}
        value={formatDuration(time.data?.totalMinutes ?? 0)}
        sub={t('stats.timeSub')}
        loading={time.isPending}
      />
    </section>
  );
}

function RecentlyViewed() {
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation();
  const progress = useStudyProgress();
  const recent = useMemo(
    () =>
      [...(progress.data?.results ?? [])]
        .filter((p) => p.lastOpenedAt)
        .sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''))
        .slice(0, 5),
    [progress.data],
  );
  return (
    <Card as="section" aria-labelledby="recent-title">
      <CardHeader
        titleId="recent-title"
        title={t('recent.title')}
        action={
          <Link to={`${paths.bookmarks}?tab=history`} className={styles.linkAction}>
            {t('recent.viewHistory')}
          </Link>
        }
      />
      {progress.isPending && (
        <div className={styles.list}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={48} />
          ))}
        </div>
      )}
      {progress.isError && <ErrorState onRetry={() => void progress.refetch()} />}
      {progress.data && recent.length === 0 && <p className={styles.empty}>{t('recent.empty')}</p>}
      {recent.length > 0 && (
        <ul className={styles.list}>
          {recent.map((p) => (
            <li key={p.profileId} className={styles.recentItem}>
              <span className={styles.iconTile}>
                <OrganIcon name={structureIcon(p.structureId, undefined, p.systemId)} size={18} />
              </span>
              <div>
                <p className={styles.itemName}>{p.structureName}</p>
                <p className={styles.itemMeta}>
                  {t('recent.meta', {
                    system: p.systemName,
                    when: formatRelative(p.lastOpenedAt as string),
                  })}
                </p>
              </div>
              <div className={styles.itemProgress}>
                <span>{tc('units.sectionsOf', { reviewed: p.reviewed, total: p.total })}</span>
                <ProgressBar
                  value={p.percent}
                  thin
                  label={t('recent.progressLabel', { organ: p.structureName, percent: p.percent })}
                />
              </div>
              <ButtonLink
                to={paths.studyOverview(p.profileId)}
                size="sm"
                aria-label={t('recent.openLabel', { organ: p.structureName })}
              >
                {t('recent.open')}
              </ButtonLink>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function CoverageBySystem() {
  const { t } = useTranslation('dashboard');
  const progress = useStudyProgress();
  const profiles = useStudyProfiles();
  const systems = useSystems();
  const rows = useMemo(() => {
    const order = new Map((systems.data?.results ?? []).map((s) => [s.id, s.displayOrder]));
    return coverageBySystem(profiles.data?.results ?? [], progress.data?.results ?? []).sort(
      (a, b) => (order.get(a.systemId) ?? 99) - (order.get(b.systemId) ?? 99),
    );
  }, [profiles.data, progress.data, systems.data]);
  const loading = progress.isPending || profiles.isPending;
  return (
    <Card as="section" aria-labelledby="coverage-title" padding="md">
      <CardHeader titleId="coverage-title" title={t('coverage.title')} />
      {loading && <Skeleton height={120} />}
      {(progress.isError || profiles.isError) && (
        <ErrorState onRetry={() => void Promise.all([progress.refetch(), profiles.refetch()])} />
      )}
      {!loading && rows.length === 0 && <p className={styles.empty}>{t('coverage.empty')}</p>}
      {rows.map((row) => (
        <div key={row.systemId} className={styles.coverageRow}>
          <div className={styles.coverageMeta}>
            <span>{row.systemName}</span>
            <span>{row.percent}%</span>
          </div>
          <ProgressBar
            value={row.percent}
            thin
            label={t('coverage.rowLabel', { system: row.systemName })}
          />
        </div>
      ))}
    </Card>
  );
}

function Recommendations() {
  const { t } = useTranslation('dashboard');
  const recs = useRecommendations();
  const profiles = useStudyProfiles();
  const profileFor = (structureId: string) =>
    profiles.data?.results.find((p) => p.structureId === structureId)?.id;
  return (
    <Card as="section" aria-labelledby="rec-title" padding="md">
      <CardHeader titleId="rec-title" title={t('recommended.title')} />
      {recs.isPending && <Skeleton height={96} />}
      {recs.isError && <ErrorState onRetry={() => void recs.refetch()} />}
      {recs.data && recs.data.length === 0 && (
        <p className={styles.empty}>{t('recommended.empty')}</p>
      )}
      {recs.data && recs.data.length > 0 && (
        <ul className={styles.list}>
          {recs.data.map((r) => {
            const to =
              r.kind === 'profile'
                ? paths.studyOverview(r.targetId)
                : paths.explorer({
                    view: 'organ',
                    structure: r.structureId,
                    profile: profileFor(r.structureId),
                    tour: r.targetId,
                  });
            return (
              <li key={r.id}>
                <Link to={to} className={styles.recItem}>
                  <OrganIcon
                    name={r.kind === 'tour' ? 'tour' : structureIcon(r.structureId)}
                    size={18}
                  />
                  <span className={styles.recText}>
                    <span className={styles.itemName} style={{ display: 'block' }}>
                      {r.title}
                    </span>
                    <span className={styles.itemMeta}>{r.meta}</span>
                  </span>
                  <ChevronRight size={16} className={styles.recChevron} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Dashboard (08-screen-flow): continue studying, weekly time, coverage and recommendations. */
export function DashboardPage() {
  return (
    <div className={`pv-container ${styles.page}`}>
      <div className={styles.topRow}>
        <ContinueStudyingCard />
        <WeeklyStudyCard />
      </div>
      <StatTiles />
      <div className={styles.bottomRow}>
        <RecentlyViewed />
        <div className={styles.side}>
          <CoverageBySystem />
          <Recommendations />
        </div>
      </div>
    </div>
  );
}

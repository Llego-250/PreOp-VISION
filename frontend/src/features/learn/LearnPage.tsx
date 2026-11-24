import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowRight, Bookmark, BookOpen, Image as ImageIcon, Play, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  useLearningResources,
  useStudyProfiles,
  useStudyProgress,
  useTerms,
  useTours,
} from '@/api/queries';
import type { LearningResource } from '@/api/schemas';
import { paths } from '@/app/paths';
import { OrganIcon } from '@/components/icons/OrganIcon';
import {
  Badge,
  ButtonLink,
  Card,
  Chip,
  ErrorState,
  IconButton,
  PageTitle,
  ProgressBar,
  Skeleton,
  TextField,
} from '@/components/ui';
import { OrganArt } from '@/features/dashboard/OrganArt';
import { useBookmarkToggle } from '@/features/library/useBookmarkToggle';
import styles from './Learn.module.css';

const FILTERS = ['all', 'study_guide', 'guided_tour', 'diagram', 'terminology'] as const;
type Filter = (typeof FILTERS)[number];

function KindIcon({ kind }: { kind: LearningResource['kind'] }) {
  if (kind === 'study_guide') return <BookOpen size={18} />;
  if (kind === 'guided_tour') return <OrganIcon name="tour" size={18} />;
  return <ImageIcon size={18} />;
}

function ResourceCard({ resource }: { resource: LearningResource }) {
  const { t } = useTranslation('learn');
  const profiles = useStudyProfiles();
  const progress = useStudyProgress();
  const tours = useTours();
  const profileForStructure = profiles.data?.results.find(
    (p) => p.structureId === resource.structureId,
  );

  let action: { to: string; label: string };
  let progressBlock = null;
  if (resource.kind === 'study_guide' && resource.profileId) {
    const p = progress.data?.results.find((x) => x.profileId === resource.profileId);
    action = {
      to: paths.studyOverview(resource.profileId),
      label: p ? t('card.continue') : t('card.start'),
    };
    progressBlock = (
      <div>
        <p className={styles.progressLabel}>
          {p ? t('card.reviewed', { percent: p.percent }) : t('card.notStarted')}
        </p>
        <ProgressBar
          thin
          value={p?.percent ?? 0}
          label={t('card.progressLabel', { title: resource.title, percent: p?.percent ?? 0 })}
        />
      </div>
    );
  } else if (resource.kind === 'guided_tour' && resource.tourId) {
    const tour = tours.data?.results.find((x) => x.id === resource.tourId);
    action = {
      to: paths.explorer({
        view: 'organ',
        structure: tour?.structureId ?? resource.structureId,
        profile: tour?.profileId ?? profileForStructure?.id,
        tour: resource.tourId,
      }),
      label: t('card.startTour'),
    };
  } else {
    action = {
      to: paths.explorer({
        view: 'organ',
        structure: resource.structureId,
        profile: profileForStructure?.id,
        preset: resource.presetId ?? undefined,
      }),
      label: t('card.open'),
    };
  }

  return (
    <Card as="article" padding="md" className={styles.card} aria-labelledby={`res-${resource.id}`}>
      <div className={styles.cardTop}>
        <span className={styles.iconTile} aria-hidden="true">
          <KindIcon kind={resource.kind} />
        </span>
        <Badge>{t(`kind.${resource.kind}`)}</Badge>
      </div>
      <div>
        <h3 id={`res-${resource.id}`} className={styles.cardTitle}>
          {resource.title}
        </h3>
        <p className={styles.cardMeta}>{resource.meta}</p>
      </div>
      {progressBlock}
      <div className={styles.cardAction}>
        <ButtonLink
          to={action.to}
          block
          iconRight={<ArrowRight size={16} />}
          aria-label={`${action.label}: ${resource.title}`}
        >
          {action.label}
        </ButtonLink>
      </div>
    </Card>
  );
}

function FeaturedTour({ tourId }: { tourId: string }) {
  const { t } = useTranslation('learn');
  const tours = useTours();
  const profiles = useStudyProfiles();
  const tour = tours.data?.results.find((x) => x.id === tourId);
  if (tours.isPending) return <Skeleton height={220} />;
  if (!tour) return null;
  const organ = (
    profiles.data?.results.find((p) => p.id === tour.profileId)?.structureName ?? tour.structureId
  ).toLocaleLowerCase();
  return (
    <Card as="section" variant="dark" className={styles.featured} aria-labelledby="featured-title">
      <div>
        <span className={styles.featuredEyebrow}>
          <OrganIcon name="tour" size={14} />
          {t('featured.eyebrow')}
        </span>
        <h2 id="featured-title" className={styles.featuredTitle}>
          {tour.headline}
        </h2>
        <p className={styles.featuredText}>{tour.description}</p>
        <div className={styles.featuredAction}>
          <ButtonLink
            to={paths.explorer({
              view: 'organ',
              structure: tour.structureId,
              profile: tour.profileId,
              tour: tour.id,
            })}
            variant="primary"
            iconLeft={<Play size={14} />}
          >
            {t('featured.start')}
          </ButtonLink>
        </div>
      </div>
      <div className={styles.featuredArt}>
        <OrganArt structureId={tour.structureId} alt={t('featured.imageAlt', { organ })} />
      </div>
    </Card>
  );
}

function Terminology({ structureId, organName }: { structureId: string; organName: string }) {
  const { t } = useTranslation('learn');
  const { t: tc } = useTranslation();
  const terms = useTerms(structureId);
  const bookmarks = useBookmarkToggle();
  const [query, setQuery] = useState('');
  const filtered = (terms.data ?? []).filter((term) => {
    const q = query.trim().toLowerCase();
    return !q || term.term.toLowerCase().includes(q) || term.definition.toLowerCase().includes(q);
  });
  return (
    <Card as="section" aria-labelledby="terms-title">
      <div className={styles.termsHead}>
        <h2 id="terms-title" className={styles.termsTitle}>
          {t('terms.title', { organ: organName })}
        </h2>
        <TextField
          className={styles.termSearch}
          label={t('terms.searchLabel')}
          hideLabel
          type="search"
          placeholder={t('terms.searchPlaceholder')}
          leadingIcon={<Search size={14} />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {terms.isPending && <Skeleton height={160} />}
      {terms.isError && <ErrorState onRetry={() => void terms.refetch()} />}
      {terms.data && filtered.length === 0 && (
        <p className={styles.empty}>{t('terms.empty', { query })}</p>
      )}
      {filtered.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t('terms.term')}</th>
              <th scope="col">{t('terms.definition')}</th>
              <th scope="col">
                <span className="visually-hidden">{t('terms.bookmark')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((term) => {
              const saved = bookmarks.isBookmarked(term.structureId);
              return (
                <tr key={term.term}>
                  <th scope="row">{term.term}</th>
                  <td>{term.definition}</td>
                  <td>
                    <IconButton
                      size="sm"
                      icon={<Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />}
                      label={
                        saved
                          ? tc('actions.removeBookmark', { name: term.term })
                          : tc('actions.bookmark', { name: term.term })
                      }
                      pressed={saved}
                      disabled={!bookmarks.ready || bookmarks.isPending(term.structureId)}
                      onClick={() => bookmarks.toggle(term.structureId)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** Learning resources: study guides, guided tours, diagrams and terminology, all linked to the 3D model. */
export function LearnPage() {
  const { t } = useTranslation('learn');
  const [params, setParams] = useSearchParams();
  const raw = params.get('filter');
  const filter: Filter = (FILTERS as readonly string[]).includes(raw ?? '')
    ? (raw as Filter)
    : 'all';
  const resources = useLearningResources();
  const profiles = useStudyProfiles();

  const list = useMemo(() => resources.data?.results ?? [], [resources.data]);
  const visible = useMemo(
    () => (filter === 'all' ? list : list.filter((r) => r.kind === filter)),
    [list, filter],
  );
  const featuredTourId = list.find((r) => r.kind === 'guided_tour' && r.tourId)?.tourId ?? null;
  const termsStructureId = list.find((r) => r.kind === 'study_guide')?.structureId ?? 'liver';
  const organName =
    profiles.data?.results.find((p) => p.structureId === termsStructureId)?.structureName ??
    termsStructureId;

  const setFilter = (value: Filter) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === 'all') next.delete('filter');
        else next.set('filter', value);
        return next;
      },
      { replace: true },
    );

  return (
    <div className={`pv-container ${styles.page}`}>
      <div className={styles.hero}>
        <div className={styles.heroText}>
          <PageTitle light={t('title.light')} strong={t('title.strong')} lead={t('lead')} />
          <div className={styles.filters} role="group" aria-label={t('filters.label')}>
            {FILTERS.map((f) => (
              <Chip
                key={f}
                size="sm"
                pill
                active={filter === f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {t(`filters.${f}`)}
              </Chip>
            ))}
          </div>
        </div>
        {featuredTourId && <FeaturedTour tourId={featuredTourId} />}
      </div>

      {filter !== 'terminology' && (
        <section aria-label={t('grid.label')}>
          {resources.isPending && (
            <div className={styles.grid}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height={200} />
              ))}
            </div>
          )}
          {resources.isError && <ErrorState onRetry={() => void resources.refetch()} />}
          {resources.data && visible.length === 0 && (
            <p className={styles.empty}>{t('grid.empty')}</p>
          )}
          {visible.length > 0 && (
            <ul className={styles.grid}>
              {visible.map((r) => (
                <li key={r.id}>
                  <ResourceCard resource={r} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(filter === 'all' || filter === 'terminology') && resources.data && (
        <Terminology structureId={termsStructureId} organName={organName} />
      )}
    </div>
  );
}

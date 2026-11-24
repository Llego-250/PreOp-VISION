import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Bookmark, BookOpen, Image as ImageIcon, Search, SlidersHorizontal } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import {
  useLearningResources,
  useStructureSearch,
  useStudyProfiles,
  useSystems,
  useTours,
} from '@/api/queries';
import type { AnatomyStructureSummary } from '@/api/schemas';
import { paths } from '@/app/paths';
import { OrganIcon, structureIcon, systemIcon } from '@/components/icons/OrganIcon';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  PageTitle,
  Skeleton,
} from '@/components/ui';
import { useIsTextOnly } from '@/features/viewer/useModel';
import { useDebouncedValue, useMediaQuery } from '@/lib/hooks';
import { matchReason } from '@/lib/searchMatch';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { pushRecentSearch, readRecentSearches } from './recentSearches';
import { useBookmarkToggle } from './useBookmarkToggle';
import styles from './Library.module.css';

const CONTENT_TYPES = ['structure', 'profile', 'tour', 'diagram'] as const;
type ContentType = (typeof CONTENT_TYPES)[number];

interface ResultRow {
  key: string;
  type: ContentType;
  title: string;
  meta: string;
  reason: string | null;
  score: number;
  systemId: string | null;
  region: string | null;
  structure?: AnatomyStructureSummary;
  structureId: string;
  action: ReactNode;
}

const includes = (haystack: string, needle: string) =>
  haystack.toLowerCase().includes(needle.toLowerCase());

/** Search & Library (FR-006/007/008): published structures, study profiles, tours and diagrams. */
export function LibraryPage() {
  const { t } = useTranslation('library');
  const { t: tc } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();

  const q = (params.get('q') ?? '').trim();
  const selectedSystems = params.getAll('system');
  const selectedRegions = params.getAll('region');
  const selectedTypes = params
    .getAll('type')
    .filter((v): v is ContentType => (CONTENT_TYPES as readonly string[]).includes(v));
  const sort = params.get('sort') === 'name' ? 'name' : 'relevance';

  // Draft input with a debounced live search; the Search button applies immediately.
  const [draft, setDraft] = useState(q);
  const debounced = useDebouncedValue(draft.trim(), 300);
  const [recent, setRecent] = useState<string[]>(() => readRecentSearches());

  const update = (mutate: (next: URLSearchParams) => void) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        mutate(next);
        return next;
      },
      { replace: true },
    );

  useEffect(() => {
    if (debounced !== q)
      update((next) => (debounced ? next.set('q', debounced) : next.delete('q')));
    // Only react to the debounced draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const applyQuery = (value: string) => {
    const v = value.trim();
    setDraft(v);
    update((next) => (v ? next.set('q', v) : next.delete('q')));
    setRecent(pushRecentSearch(v));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    applyQuery(draft);
  };

  const toggleParam = (name: string, value: string) =>
    update((next) => {
      const values = next.getAll(name);
      next.delete(name);
      const updated = values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value];
      updated.forEach((v) => next.append(name, v));
    });

  const clearFilters = () =>
    update((next) => ['system', 'region', 'type'].forEach((n) => next.delete(n)));

  const browsing = q.length >= 2 || selectedSystems.length > 0;
  const structures = useStructureSearch(
    { search: q.length >= 2 ? q : undefined, pageSize: 100 },
    browsing,
  );
  const systems = useSystems();
  const profiles = useStudyProfiles();
  const tours = useTours();
  const resources = useLearningResources();
  const isTextOnly = useIsTextOnly();
  const bookmarks = useBookmarkToggle();
  const setSelected = useAnatomyStore((s) => s.setSelected);

  const systemName = (id: string | null) =>
    systems.data?.results.find((s) => s.id === id)?.name ?? '';
  const profileForStructure = (structureId: string) =>
    profiles.data?.results.find((p) => p.structureId === structureId);

  const showIn3d = (id: string) => {
    setSelected(id, 'search');
    navigate(paths.explorer({ structure: id }));
  };

  // Regions offered = regions present in the structure results after the system filter.
  const systemFiltered = useMemo(
    () =>
      (structures.data?.results ?? []).filter(
        (s) => selectedSystems.length === 0 || selectedSystems.includes(s.systemId),
      ),
    [structures.data, selectedSystems],
  );
  const regionOptions = useMemo(
    () => [...new Set(systemFiltered.map((s) => s.bodyRegion).filter(Boolean))].sort(),
    [systemFiltered],
  );

  const rows = useMemo<ResultRow[]>(() => {
    if (!browsing) return [];
    const out: ResultRow[] = [];
    const wantType = (type: ContentType) =>
      selectedTypes.length === 0 || selectedTypes.includes(type);
    const inSystem = (id: string | null) =>
      selectedSystems.length === 0 || (id !== null && selectedSystems.includes(id));
    const inRegion = (region: string | null) =>
      selectedRegions.length === 0 || (region !== null && selectedRegions.includes(region));
    const titleMatches = (...texts: string[]) =>
      q.length < 2 || texts.some((text) => includes(text, q));
    const structureRegion = (structureId: string) =>
      structures.data?.results.find((s) => s.id === structureId)?.bodyRegion ?? null;

    if (wantType('structure')) {
      for (const s of systemFiltered) {
        if (!inRegion(s.bodyRegion)) continue;
        const reason = q.length >= 2 ? matchReason(s, q) : null;
        const score = !reason
          ? 0
          : reason.kind === 'name'
            ? s.name.toLowerCase().startsWith(q.toLowerCase())
              ? 4
              : 3
            : reason.kind === 'synonym'
              ? 2
              : 1;
        const profile = s.hasPublishedStudyProfile ? profileForStructure(s.id) : undefined;
        out.push({
          key: `structure:${s.id}`,
          type: 'structure',
          title: s.name,
          meta: t('row.structureMeta', { system: s.systemName, region: s.bodyRegion }),
          reason: !reason
            ? null
            : reason.kind === 'name'
              ? tc('search.matchName')
              : reason.kind === 'synonym'
                ? tc('search.matchSynonym', { synonym: reason.synonym })
                : tc('search.matchSystem'),
          score,
          systemId: s.systemId,
          region: s.bodyRegion,
          structure: s,
          structureId: s.id,
          action: profile ? (
            <ButtonLink to={paths.studyOverview(profile.id)} variant="primary" size="sm">
              {t('row.studyOrgan')}
            </ButtonLink>
          ) : (
            <Button size="sm" onClick={() => showIn3d(s.id)}>
              {t('row.showIn3d')}
            </Button>
          ),
        });
      }
    }

    if (wantType('profile')) {
      for (const p of profiles.data?.results ?? []) {
        if (
          !inSystem(p.systemId) ||
          !inRegion(structureRegion(p.structureId)) ||
          !titleMatches(p.title, p.structureName)
        )
          continue;
        out.push({
          key: `profile:${p.id}`,
          type: 'profile',
          title: p.title,
          meta: t('row.profileMeta', { count: p.sectionCount, minutes: p.estimatedMinutes }),
          reason: q.length >= 2 ? t('row.profileTitle') : null,
          score: 3,
          systemId: p.systemId,
          region: structureRegion(p.structureId),
          structureId: p.structureId,
          action: (
            <ButtonLink to={paths.studyOverview(p.id)} size="sm">
              {t('row.openProfile')}
            </ButtonLink>
          ),
        });
      }
    }

    if (wantType('tour')) {
      for (const tour of tours.data?.results ?? []) {
        const profile = profiles.data?.results.find((p) => p.id === tour.profileId);
        const sys = profile?.systemId ?? null;
        if (
          !inSystem(sys) ||
          !inRegion(structureRegion(tour.structureId)) ||
          !titleMatches(tour.title, tour.headline)
        )
          continue;
        out.push({
          key: `tour:${tour.id}`,
          type: 'tour',
          title: tour.title,
          meta: t('row.tourMeta', { count: tour.stepCount }),
          reason: q.length >= 2 ? t('row.tourTitle') : null,
          score: 3,
          systemId: sys,
          region: structureRegion(tour.structureId),
          structureId: tour.structureId,
          action: (
            <ButtonLink
              to={paths.explorer({
                view: 'organ',
                structure: tour.structureId,
                profile: tour.profileId,
                tour: tour.id,
              })}
              size="sm"
            >
              {t('row.startTour')}
            </ButtonLink>
          ),
        });
      }
    }

    if (wantType('diagram')) {
      for (const r of resources.data?.results ?? []) {
        if (r.kind !== 'diagram' || !r.presetId) continue;
        const profile = profileForStructure(r.structureId);
        const sys = profile?.systemId ?? null;
        if (!inSystem(sys) || !inRegion(structureRegion(r.structureId)) || !titleMatches(r.title))
          continue;
        out.push({
          key: `diagram:${r.id}`,
          type: 'diagram',
          title: r.title,
          meta: t('row.diagramMeta', { meta: r.meta }),
          reason: q.length >= 2 ? t('row.diagramTitle') : null,
          score: 3,
          systemId: sys,
          region: structureRegion(r.structureId),
          structureId: r.structureId,
          action: (
            <ButtonLink
              to={paths.explorer({
                view: 'organ',
                structure: r.structureId,
                profile: profile?.id,
                preset: r.presetId,
              })}
              size="sm"
            >
              {t('row.openDiagram')}
            </ButtonLink>
          ),
        });
      }
    }

    const indexed = out.map((row, index) => ({ row, index }));
    indexed.sort((a, b) =>
      sort === 'name'
        ? a.row.title.localeCompare(b.row.title)
        : b.row.score - a.row.score || a.index - b.index,
    );
    return indexed.map((x) => x.row);
    // showIn3d/profileForStructure are derived from the same queries listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    browsing,
    q,
    systemFiltered,
    selectedSystems,
    selectedRegions,
    selectedTypes,
    sort,
    profiles.data,
    tours.data,
    resources.data,
    structures.data,
    t,
    tc,
  ]);

  const scope = [...selectedSystems.map(systemName), ...selectedRegions]
    .filter(Boolean)
    .join(' · ');
  const loading = browsing && structures.isPending;

  const filterPanel = (
    <Card
      as="aside"
      padding="md"
      className={styles.filters}
      aria-labelledby="filters-title"
      id={filtersId}
    >
      <div className={styles.filtersHead}>
        <h2 id="filters-title" className={styles.filtersTitle}>
          {t('filters.title')}
        </h2>
        <Button
          size="sm"
          onClick={clearFilters}
          disabled={selectedSystems.length + selectedRegions.length + selectedTypes.length === 0}
        >
          {t('filters.clear')}
        </Button>
      </div>
      <fieldset className={styles.group}>
        <legend>{t('filters.system')}</legend>
        <div className={styles.options}>
          {systems.isPending && <Skeleton height={120} />}
          {(systems.data?.results ?? []).map((s) => (
            <Checkbox
              key={s.id}
              label={s.name}
              checked={selectedSystems.includes(s.id)}
              onChange={() => toggleParam('system', s.id)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>{t('filters.region')}</legend>
        <div className={styles.options}>
          {regionOptions.length === 0 && selectedRegions.length === 0 && (
            <p className={styles.rowMeta}>{t('filters.regionEmpty')}</p>
          )}
          {[...new Set([...regionOptions, ...selectedRegions])].map((r) => (
            <Checkbox
              key={r}
              label={r}
              checked={selectedRegions.includes(r)}
              onChange={() => toggleParam('region', r)}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend>{t('filters.type')}</legend>
        <div className={styles.options}>
          {CONTENT_TYPES.map((type) => (
            <Checkbox
              key={type}
              label={t(`filters.types.${type}`)}
              checked={selectedTypes.includes(type)}
              onChange={() => toggleParam('type', type)}
            />
          ))}
        </div>
      </fieldset>
      <p className={styles.note}>{t('filters.publishedOnly')}</p>
    </Card>
  );

  return (
    <div className={`pv-container ${styles.page}`}>
      <PageTitle light={t('title.light')} strong={t('title.strong')} />

      <Card
        as="form"
        role="search"
        padding="sm"
        className={styles.searchCard}
        onSubmit={onSubmit}
        aria-label={t('search.label')}
      >
        <div className={styles.searchField}>
          <span className={styles.searchIcon} aria-hidden="true">
            <Search size={18} />
          </span>
          <input
            className={styles.searchInput}
            type="search"
            aria-label={t('search.label')}
            placeholder={t('search.placeholder')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
        </div>
        <Button type="submit" variant="primary" size="lg">
          {t('search.submit')}
        </Button>
      </Card>

      {recent.length > 0 && (
        <div className={styles.recent} role="group" aria-label={t('recent.groupLabel')}>
          <span aria-hidden="true">{t('recent.label')}</span>
          {recent.map((r) => (
            <Chip
              key={r}
              size="sm"
              pill
              active={r.toLowerCase() === q.toLowerCase()}
              onClick={() => applyQuery(r)}
            >
              {r}
            </Chip>
          ))}
        </div>
      )}

      <div className={styles.layout}>
        {isWide || filtersOpen ? filterPanel : null}

        <section className={styles.main} aria-labelledby="results-title">
          <h2 id="results-title" className="visually-hidden">
            {t('results.label')}
          </h2>
          <div className={styles.resultsHead}>
            {!isWide && (
              <Button
                size="sm"
                className={styles.filterToggle}
                iconLeft={<SlidersHorizontal size={14} />}
                aria-expanded={filtersOpen}
                aria-controls={filtersId}
                onClick={() => setFiltersOpen((o) => !o)}
              >
                {t('filters.toggle')}
              </Button>
            )}
            <p role="status" aria-live="polite">
              {browsing && !loading && (
                <>
                  <Trans
                    t={t}
                    i18nKey={q.length >= 2 ? 'results.summaryQuery' : 'results.summaryBrowse'}
                    values={{ count: rows.length, query: q }}
                    components={{ strong: <strong /> }}
                  />
                  {scope && t('results.in', { scope })}
                </>
              )}
            </p>
            {browsing && (
              <select
                className={styles.sort}
                aria-label={t('results.sortLabel')}
                value={sort}
                onChange={(e) =>
                  update((next) =>
                    e.target.value === 'name' ? next.set('sort', 'name') : next.delete('sort'),
                  )
                }
              >
                <option value="relevance">{t('results.sort.relevance')}</option>
                <option value="name">{t('results.sort.name')}</option>
              </select>
            )}
          </div>

          {!browsing && (
            <Card padding="md">
              <p
                className={styles.rowMeta}
                style={{ fontSize: 'var(--pv-text-md)', color: 'var(--pv-ink-2)' }}
              >
                {t('results.prompt')}
              </p>
            </Card>
          )}
          {loading && (
            <div className={styles.results} aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={68} />
              ))}
            </div>
          )}
          {browsing && structures.isError && (
            <ErrorState onRetry={() => void structures.refetch()} />
          )}
          {browsing && !loading && !structures.isError && rows.length === 0 && (
            <Card padding="md">
              <EmptyState icon={<Search size={20} />} title={t('results.empty')}>
                {t('results.emptyHint')}
              </EmptyState>
            </Card>
          )}
          {rows.length > 0 && (
            <ul className={styles.results}>
              {rows.map((row) => (
                <li key={row.key}>
                  <Card padding="none" className={styles.row}>
                    <span className={styles.rowIcon} aria-hidden="true">
                      {row.type === 'structure' && row.structure && (
                        <OrganIcon
                          name={structureIcon(
                            row.structure.id,
                            row.structure.structureGroup,
                            row.structure.systemId,
                          )}
                          size={20}
                        />
                      )}
                      {row.type === 'profile' && <BookOpen size={20} />}
                      {row.type === 'tour' && <OrganIcon name="tour" size={20} />}
                      {row.type === 'diagram' && <ImageIcon size={20} />}
                    </span>
                    <div className={styles.rowText}>
                      <h3 className={styles.rowTitle}>{row.title}</h3>
                      <p className={styles.rowMeta}>{row.meta}</p>
                      {row.reason && <p className={styles.rowReason}>{row.reason}</p>}
                    </div>
                    <div className={styles.rowActions}>
                      {row.type === 'structure' && isTextOnly(row.structureId) && (
                        <Badge>{tc('search.textOnly')}</Badge>
                      )}
                      {row.type === 'structure' && (
                        <IconButton
                          size="sm"
                          icon={
                            <Bookmark
                              size={16}
                              fill={
                                bookmarks.isBookmarked(row.structureId) ? 'currentColor' : 'none'
                              }
                            />
                          }
                          label={
                            bookmarks.isBookmarked(row.structureId)
                              ? tc('actions.removeBookmark', { name: row.title })
                              : tc('actions.bookmark', { name: row.title })
                          }
                          pressed={bookmarks.isBookmarked(row.structureId)}
                          disabled={!bookmarks.ready || bookmarks.isPending(row.structureId)}
                          onClick={() => bookmarks.toggle(row.structureId)}
                        />
                      )}
                      {row.action}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          <h2 className={styles.browseTitle}>{t('browse.title')}</h2>
          {systems.isError && <ErrorState onRetry={() => void systems.refetch()} />}
          <div className={styles.systems}>
            {systems.isPending && [0, 1, 2].map((i) => <Skeleton key={i} height={130} />)}
            {(systems.data?.results ?? []).map((s) => {
              const active = selectedSystems.length === 1 && selectedSystems[0] === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={styles.systemCard}
                  aria-pressed={active}
                  aria-label={t('browse.filterLabel', { system: s.name })}
                  onClick={() =>
                    update((next) => {
                      next.delete('system');
                      if (!active) next.append('system', s.id);
                    })
                  }
                >
                  <span className={styles.rowIcon} aria-hidden="true">
                    <OrganIcon name={systemIcon(s.id)} size={20} />
                  </span>
                  <span className={styles.systemName}>{s.name}</span>
                  <span className={styles.systemCount}>
                    {t('browse.count', { count: s.publishedStructureCount })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

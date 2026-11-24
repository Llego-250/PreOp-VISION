import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { Bookmark as BookmarkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useBookmarks, useNotes, useToggleBookmark } from '@/api/queries';
import type { StudyNote } from '@/api/schemas';
import {
  Card,
  Chip,
  EmptyState,
  ErrorState,
  PageTitle,
  Skeleton,
  segmentedClasses,
} from '@/components/ui';
import { useDefaultModel } from '@/features/viewer/useModel';
import { isMapped } from '@/features/viewer/capabilities';
import { ActivityPanel } from './ActivityPanel';
import { BookmarkCard } from './BookmarkCard';
import { NotesPanel } from './NotesPanel';
import { useOpenStructure } from './navigation';
import styles from './Bookmarks.module.css';

const TABS = ['bookmarks', 'notes', 'history'] as const;
type Tab = (typeof TABS)[number];
const parseTab = (value: string | null): Tab =>
  TABS.includes(value as Tab) ? (value as Tab) : 'bookmarks';

type Filter = { kind: 'all' } | { kind: 'system'; systemId: string } | { kind: 'notes' };

/** Bookmarks & history (SRS §3.1 bookmarks, notes; 08-screen-flow /bookmarks). */
export function BookmarksPage() {
  const { t } = useTranslation('bookmarks');
  const [params, setParams] = useSearchParams();
  const tab = parseTab(params.get('tab'));
  const [filter, setFilter] = useState<Filter>({ kind: 'all' });
  const [status, setStatus] = useState('');
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({
    bookmarks: null,
    notes: null,
    history: null,
  });

  const bookmarks = useBookmarks();
  const notes = useNotes();
  const toggle = useToggleBookmark();
  const openStructure = useOpenStructure();
  const { index, manifest } = useDefaultModel();

  const noteByStructure = useMemo(() => {
    const map = new Map<string, StudyNote>();
    for (const note of notes.data?.results ?? []) {
      const current = map.get(note.structureId);
      if (!current || note.updatedAt > current.updatedAt) map.set(note.structureId, note);
    }
    return map;
  }, [notes.data]);

  const list = useMemo(() => bookmarks.data?.results ?? [], [bookmarks.data]);
  const systems = useMemo(() => {
    const seen = new Map<string, string>();
    for (const b of list)
      if (b.systemId && !seen.has(b.systemId)) seen.set(b.systemId, b.systemName);
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [list]);

  const visible = list.filter((b) => {
    if (filter.kind === 'system') return b.systemId === filter.systemId;
    if (filter.kind === 'notes') return noteByStructure.has(b.structureId);
    return true;
  });

  const selectTab = (next: Tab, focus = false) => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'bookmarks') out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );
    if (focus) tabRefs.current[next]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.indexOf(tab);
    const map: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowLeft: i - 1,
      Home: 0,
      End: TABS.length - 1,
    };
    if (!(event.key in map)) return;
    event.preventDefault();
    const nextTab = TABS[(map[event.key]! + TABS.length) % TABS.length]!;
    selectTab(nextTab, true);
  };

  const tabLabel: Record<Tab, string> = {
    bookmarks: t('tabs.bookmarks', { count: list.length }),
    notes: t('tabs.notes', { count: notes.data?.count ?? 0 }),
    history: t('tabs.history'),
  };

  const filterChip = (key: string, label: string, active: boolean, next: Filter) => (
    <Chip
      key={key}
      pill
      size="sm"
      active={active}
      aria-pressed={active}
      onClick={() => setFilter(next)}
    >
      {label}
    </Chip>
  );

  const modelVersion = manifest?.modelVersion ?? null;

  const bookmarksPanel = (
    <div className={styles.main}>
      <div className={styles.filters} role="group" aria-label={t('filters.label')}>
        {filterChip('all', t('filters.all'), filter.kind === 'all', { kind: 'all' })}
        {systems.map((s) =>
          filterChip(s.id, s.name, filter.kind === 'system' && filter.systemId === s.id, {
            kind: 'system',
            systemId: s.id,
          }),
        )}
        {filterChip('notes', t('filters.withNotes'), filter.kind === 'notes', { kind: 'notes' })}
      </div>

      {bookmarks.isPending && (
        <ul className={styles.grid} aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Card as="li" key={i} padding="md" className={styles.skeletonCard}>
              <Skeleton width={40} height={40} />
              <Skeleton width="70%" />
              <Skeleton width="50%" height={10} />
              <Skeleton height={44} />
            </Card>
          ))}
        </ul>
      )}
      {bookmarks.isError && (
        <ErrorState title={t('errors.load')} onRetry={() => void bookmarks.refetch()} />
      )}
      {bookmarks.isSuccess && list.length === 0 && (
        <EmptyState icon={<BookmarkIcon size={20} />} title={t('empty.bookmarksTitle')}>
          {t('empty.bookmarksBody')}
        </EmptyState>
      )}
      {bookmarks.isSuccess && list.length > 0 && visible.length === 0 && (
        <EmptyState title={t('empty.filteredTitle')}>{t('empty.filteredBody')}</EmptyState>
      )}
      {visible.length > 0 && (
        <ul className={styles.grid}>
          {visible.map((b) => (
            <BookmarkCard
              key={b.id}
              bookmark={b}
              note={noteByStructure.get(b.structureId)}
              textOnlyVersion={
                index && modelVersion && !isMapped(index, b.structureId) ? modelVersion : null
              }
              removing={toggle.isPending && toggle.variables?.structureId === b.structureId}
              onOpen={() => openStructure(b.structureId)}
              onRemove={() =>
                toggle.mutate(
                  { structureId: b.structureId, bookmark: b },
                  {
                    onSuccess: () => setStatus(t('removed')),
                    onError: () => setStatus(t('errors.action')),
                  },
                )
              }
            />
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className={`pv-container ${styles.page}`}>
      <div className={styles.header}>
        <PageTitle light={t('title.light')} strong={t('title.strong')} lead={t('lead')} />
        <div
          role="tablist"
          aria-label={t('tabs.label')}
          className={`${segmentedClasses.group} ${styles.tabs}`}
        >
          {TABS.map((key) => (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[key] = el;
              }}
              type="button"
              role="tab"
              id={`bm-tab-${key}`}
              aria-controls={tab === key ? `bm-panel-${key}` : undefined}
              aria-selected={tab === key}
              tabIndex={tab === key ? 0 : -1}
              className={segmentedClasses.item}
              onClick={() => selectTab(key)}
              onKeyDown={onTabKeyDown}
            >
              {tabLabel[key]}
            </button>
          ))}
        </div>
      </div>

      <div className={`${styles.layout} ${tab === 'history' ? styles.layoutFull : ''}`}>
        <div
          role="tabpanel"
          id={`bm-panel-${tab}`}
          aria-labelledby={`bm-tab-${tab}`}
          tabIndex={0}
          className={styles.main}
        >
          {tab === 'bookmarks' && bookmarksPanel}
          {tab === 'notes' && <NotesPanel onStatus={setStatus} />}
          {tab === 'history' && (
            <ActivityPanel headingId="bm-history-heading" onStatus={setStatus} />
          )}
        </div>
        {tab !== 'history' && (
          <aside>
            <ActivityPanel
              headingId="bm-recent-heading"
              limit={6}
              onViewAll={() => selectTab('history')}
              onStatus={setStatus}
            />
          </aside>
        )}
      </div>

      <p role="status" aria-live="polite" className="visually-hidden">
        {status}
      </p>
    </div>
  );
}

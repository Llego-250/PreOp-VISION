import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronRight, Filter, Info } from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { useAnatomyTree, useStudyProfiles, useStudyProgress } from '@/api/queries';
import { Button, ErrorState, Skeleton } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { coveragePercent } from '@/lib/coverage';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useExplorerUi } from '../explorerUi';
import { ancestorsOf, flattenTree } from './treeModel';
import styles from '../Explorer.module.css';

/**
 * Right anatomy panel (SRS §4.2): complete-body mode, searchable structure tree,
 * capability indicators and study-coverage badges. ARIA tree with roving focus.
 */
export function AnatomyModulePanel() {
  const { t } = useTranslation('explorer');
  const tree = useAnatomyTree();
  const capabilities = useAnatomyStore((s) => s.capabilities);
  const selectedId = useAnatomyStore((s) => s.selectedId);
  const setSelected = useAnatomyStore((s) => s.setSelected);
  const activeSystemId = useExplorerUi((s) => s.activeSystemId);
  const showCoverage = useSession((s) => s.user?.showCoverageInTree ?? true);
  const profiles = useStudyProfiles();
  const progress = useStudyProgress();
  const [filter, setFilter] = useState('');
  /** User expand/collapse choices override the automatic expansion. */
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [focusId, setFocusId] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Expand the active module and the selected structure's ancestors unless the user collapsed them.
  const expanded = useMemo(() => {
    const auto = new Set<string>();
    if (activeSystemId) auto.add(`system:${activeSystemId}`);
    if (tree.data && selectedId) ancestorsOf(tree.data, selectedId)?.forEach((id) => auto.add(id));
    for (const [id, open] of Object.entries(overrides)) {
      if (open) auto.add(id);
      else auto.delete(id);
    }
    return auto;
  }, [tree.data, activeSystemId, selectedId, overrides]);

  const rows = useMemo(
    () => (tree.data ? flattenTree(tree.data, expanded, filter, capabilities) : []),
    [tree.data, expanded, filter, capabilities],
  );

  const coverageFor = useMemo(() => {
    const byStructure = new Map<string, number>();
    for (const p of profiles.data?.results ?? []) {
      const prog = progress.data?.results.find((x) => x.profileId === p.id);
      byStructure.set(p.structureId, coveragePercent(prog?.reviewed ?? 0, p.sectionCount));
    }
    return byStructure;
  }, [profiles.data, progress.data]);

  const toggle = (id: string) => setOverrides((prev) => ({ ...prev, [id]: !expanded.has(id) }));

  const activate = (rowId: string) => {
    const row = rows.find((r) => r.id === rowId);
    if (!row) return;
    if (row.isSystem) toggle(row.id);
    else setSelected(row.id, 'tree');
  };

  const currentFocus =
    focusId && rows.some((r) => r.id === focusId)
      ? focusId
      : (rows.find((r) => r.id === selectedId)?.id ?? rows[0]?.id ?? null);

  const moveFocus = (id: string | undefined) => {
    if (!id) return;
    setFocusId(id);
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus(),
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const i = rows.findIndex((r) => r.id === currentFocus);
    const row = rows[i];
    if (!row) return;
    const keys: Record<string, () => void> = {
      ArrowDown: () => moveFocus(rows[i + 1]?.id),
      ArrowUp: () => moveFocus(rows[i - 1]?.id),
      Home: () => moveFocus(rows[0]?.id),
      End: () => moveFocus(rows[rows.length - 1]?.id),
      ArrowRight: () =>
        row.hasChildren && !row.expanded
          ? toggle(row.id)
          : row.expanded
            ? moveFocus(rows[i + 1]?.id)
            : undefined,
      ArrowLeft: () =>
        row.expanded && row.hasChildren ? toggle(row.id) : moveFocus(row.parentId ?? undefined),
      Enter: () => activate(row.id),
      ' ': () => activate(row.id),
    };
    const handler = keys[event.key];
    if (handler) {
      event.preventDefault();
      handler();
    }
  };

  return (
    <div className={styles.panelStack}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{t('tree.title')}</h2>
        <Button
          size="sm"
          variant="secondary"
          className={styles.fullBodyBtn}
          onClick={() => {
            useAnatomyStore.getState().restoreFullBody();
            useAnatomyStore.getState().sendCamera({ kind: 'reset' });
          }}
        >
          {t('tree.fullBody')}
        </Button>
      </div>
      <div className={styles.filter}>
        <Filter size={14} aria-hidden="true" />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('tree.filter')}
          aria-label={t('tree.filter')}
        />
      </div>

      {tree.isLoading && (
        <div aria-busy="true" className={styles.panelStack}>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={22} />
          ))}
        </div>
      )}
      {tree.isError && <ErrorState onRetry={() => void tree.refetch()} />}
      {tree.data && rows.length === 0 && (
        <p className={styles.panelEmpty}>{t('tree.noMatches', { query: filter })}</p>
      )}

      {rows.length > 0 && (
        <ul
          role="tree"
          aria-label={t('tree.label')}
          className={styles.tree}
          ref={listRef}
          onKeyDown={onKeyDown}
        >
          {rows.map((row) => {
            const coverage = showCoverage ? coverageFor.get(row.id) : undefined;
            const selected = row.id === selectedId;
            return (
              // Keyboard interaction is handled by the tree container (ARIA tree roving focus).
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={row.id}
                role="treeitem"
                data-id={row.id}
                aria-level={row.level}
                aria-expanded={row.hasChildren ? row.expanded : undefined}
                aria-selected={row.isSystem ? undefined : selected}
                tabIndex={row.id === currentFocus ? 0 : -1}
                className={clsx(
                  styles.treeRow,
                  row.isSystem && styles.treeSystem,
                  selected && styles.treeSelected,
                )}
                style={{ paddingLeft: `${(row.level - 1) * 14 + 6}px` }}
                onClick={() => {
                  setFocusId(row.id);
                  activate(row.id);
                }}
                onFocus={() => setFocusId(row.id)}
              >
                {/* Pointer shortcut only; ArrowLeft/ArrowRight expand and collapse from the keyboard. */}
                {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
                <span
                  className={clsx(styles.treeChevron, row.expanded && styles.treeChevronOpen)}
                  aria-hidden="true"
                  onClick={(e) => {
                    if (!row.hasChildren || row.isSystem) return;
                    e.stopPropagation();
                    toggle(row.id);
                  }}
                >
                  {row.hasChildren && <ChevronRight size={14} />}
                </span>
                <span className={styles.treeName}>{row.name}</span>
                {row.textOnly && <span className={styles.treeBadge}>{t('tree.textOnly')}</span>}
                {coverage !== undefined && (
                  <span
                    className={styles.treeCoverage}
                    aria-label={t('tree.coverage', { percent: coverage })}
                  >
                    {coverage}%
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.treeNote}>
        <Info size={14} aria-hidden="true" /> {t('tree.textOnlyNote')}
      </p>
    </div>
  );
}
